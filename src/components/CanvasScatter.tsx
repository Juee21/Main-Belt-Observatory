import React, { useEffect, useRef, useState } from 'react';
import type { SparseGrid2D } from '../types';
import { KIRKWOOD_GAPS } from '../utils/data';

export interface ScatterPoint {
  x: number;
  y: number;
  color: string;
  size?: number;
  id: string;
  label: string;
  sublabel?: string;
}

export interface OverlayMarker {
  x: number;
  y: number;
  r: number;
  label: string;
  color: string;
}

interface CanvasScatterProps {
  points: ScatterPoint[];
  densityGrid?: SparseGrid2D | null;
  densityMode?: 'count' | 'lce' | 'rms' | 'none';
  xLabel: string;
  yLabel: string;
  defaultXRange: [number, number];
  defaultYRange: [number, number];
  showKirkwood?: boolean;
  overlays?: OverlayMarker[];
  probeTarget?: { x: number; y: number } | null;
  selectedId?: string | null;
  onSelectPoint?: (pt: ScatterPoint) => void;
  hudNote?: string;
  resetSignal?: number;
  floatingOverlay?: React.ReactNode;
}

interface ViewBox {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

function niceTicks(min: number, max: number, targetCount = 6): number[] {
  const span = max - min;
  if (span <= 0 || !Number.isFinite(span)) return [];
  const rawStep = span / targetCount;
  const pow10 = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / pow10;
  let step = pow10;
  if (norm >= 5) step = 5 * pow10;
  else if (norm >= 2) step = 2 * pow10;
  const start = Math.ceil(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 1e-6; v += step) {
    ticks.push(Number(v.toFixed(6)));
  }
  return ticks;
}

export const CanvasScatter: React.FC<CanvasScatterProps> = ({
  points,
  densityGrid = null,
  densityMode = 'none',
  xLabel,
  yLabel,
  defaultXRange,
  defaultYRange,
  showKirkwood = false,
  overlays = [],
  probeTarget = null,
  selectedId = null,
  onSelectPoint,
  hudNote,
  resetSignal = 0,
  floatingOverlay = null,
}) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [size, setSize] = useState({ w: 800, h: 520 });
  const [view, setView] = useState<ViewBox>({
    xMin: defaultXRange[0],
    xMax: defaultXRange[1],
    yMin: defaultYRange[0],
    yMax: defaultYRange[1],
  });
  const [hoverInfo, setHoverInfo] = useState<{
    pt: ScatterPoint;
    px: number;
    py: number;
  } | null>(null);

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    startView: ViewBox;
  } | null>(null);

  // Reset view when default ranges change or parent triggers Reset View
  useEffect(() => {
    setView({
      xMin: defaultXRange[0],
      xMax: defaultXRange[1],
      yMin: defaultYRange[0],
      yMax: defaultYRange[1],
    });
  }, [defaultXRange[0], defaultXRange[1], defaultYRange[0], defaultYRange[1], resetSignal]);

  // Resize observer on the canvas viewport (above the thin footer strip)
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 20 && height > 20) {
          setSize({ w: Math.floor(width), h: Math.floor(height) });
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const PAD = { top: 16, right: 18, bottom: 38, left: 54 };

  // Main render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size.w * dpr;
    canvas.height = size.h * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Pure pitch-black plot background (#040405)
    ctx.fillStyle = '#040405';
    ctx.fillRect(0, 0, size.w, size.h);

    const plotW = Math.max(10, size.w - PAD.left - PAD.right);
    const plotH = Math.max(10, size.h - PAD.top - PAD.bottom);

    const toPxX = (x: number) => PAD.left + ((x - view.xMin) / (view.xMax - view.xMin)) * plotW;
    const toPxY = (y: number) => PAD.top + (1 - (y - view.yMin) / (view.yMax - view.yMin)) * plotH;

    // 1. Crisp Hairline Gridlines
    const xTicks = niceTicks(view.xMin, view.xMax, 7);
    const yTicks = niceTicks(view.yMin, view.yMax, 6);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const xt of xTicks) {
      const px = Math.round(toPxX(xt)) + 0.5;
      ctx.moveTo(px, PAD.top);
      ctx.lineTo(px, PAD.top + plotH);
    }
    for (const yt of yTicks) {
      const py = Math.round(toPxY(yt)) + 0.5;
      ctx.moveTo(PAD.left, py);
      ctx.lineTo(PAD.left + plotW, py);
    }
    ctx.stroke();

    // Clip to plot region
    ctx.save();
    ctx.beginPath();
    ctx.rect(PAD.left, PAD.top, plotW, plotH);
    ctx.clip();

    // 2. Full-Catalog 2D Density Grid (Monochrome graphite/charcoal for count; semantic amber/crimson for LCE/RMS)
    if (densityGrid && densityMode !== 'none') {
      const [gx0, gx1] = densityGrid.xRange;
      const [gy0, gy1] = densityGrid.yRange;
      const dx = (gx1 - gx0) / densityGrid.nx;
      const dy = (gy1 - gy0) / densityGrid.ny;

      for (const b of densityGrid.bins) {
        const bx = b[0];
        const by = b[1];
        const cnt = b[2];
        const x0 = gx0 + bx * dx;
        const x1 = x0 + dx;
        const y0 = gy0 + by * dy;
        const y1 = y0 + dy;

        if (x1 < view.xMin || x0 > view.xMax || y1 < view.yMin || y0 > view.yMax) continue;

        const px0 = toPxX(x0);
        const px1 = toPxX(x1);
        const py1 = toPxY(y0);
        const py0 = toPxY(y1);
        const bw = Math.max(1.2, px1 - px0 + 0.5);
        const bh = Math.max(1.2, py1 - py0 + 0.5);

        if (densityMode === 'count') {
          const norm = Math.min(1, Math.log10(cnt + 1) / 3.1);
          const ch = Math.round(255 - norm * 42); // 255 -> ~213 neutral light slate/graphite
          const alpha = 0.03 + norm * 0.13; // 0.03 up to 0.16
          ctx.fillStyle = `rgba(${ch}, ${Math.min(255, ch + 4)}, ${Math.min(255, ch + 14)}, ${alpha.toFixed(3)})`;
        } else if (densityMode === 'lce' && b.length >= 5) {
          const logLce = b[4];
          const t = Math.max(0, Math.min(1, (logLce + 0.5) / 2.3));
          const r = Math.round(100 + t * 145);
          const g = Math.round(130 + (1 - Math.abs(t - 0.5) * 2) * 30 - t * 65);
          const bl = Math.round(160 - t * 115);
          ctx.fillStyle = `rgba(${r}, ${g}, ${bl}, ${(0.08 + Math.min(0.28, Math.log10(cnt + 1) * 0.09)).toFixed(3)})`;
        } else if (densityMode === 'rms' && b.length >= 6) {
          const logRms = b[5];
          const t = Math.max(0, Math.min(1, (logRms + 6.5) / 3.5));
          const r = Math.round(90 + t * 154);
          const g = Math.round(130 - t * 65);
          const bl = Math.round(170 - t * 90);
          ctx.fillStyle = `rgba(${r}, ${g}, ${bl}, ${(0.08 + Math.min(0.28, Math.log10(cnt + 1) * 0.09)).toFixed(3)})`;
        } else {
          continue;
        }
        ctx.fillRect(px0, py0, bw, bh);
      }
    }

    // 3. Kirkwood Gap Markers (Warm Amber)
    if (showKirkwood) {
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1;
      ctx.font = '10px "JetBrains Mono", monospace';
      for (const gap of KIRKWOOD_GAPS) {
        if (gap.a < view.xMin || gap.a > view.xMax) continue;
        const px = Math.round(toPxX(gap.a)) + 0.5;
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
        ctx.beginPath();
        ctx.moveTo(px, PAD.top);
        ctx.lineTo(px, PAD.top + plotH);
        ctx.stroke();

        ctx.fillStyle = 'rgba(245, 158, 11, 0.8)';
        ctx.fillText(gap.label, px + 4, PAD.top + 13);
      }
      ctx.setLineDash([]);
    }

    // 4. Stratified Interactive Points
    let highlightedPt: ScatterPoint | null = null;
    for (let i = 0; i < points.length; i++) {
      const pt = points[i];
      if (pt.x < view.xMin || pt.x > view.xMax || pt.y < view.yMin || pt.y > view.yMax) continue;
      const px = toPxX(pt.x);
      const py = toPxY(pt.y);
      const r = pt.size ?? 1.8;
      ctx.fillStyle = pt.color;
      if (r <= 2.1) {
        ctx.fillRect(px - r * 0.5, py - r * 0.5, r, r);
      } else {
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (selectedId && pt.id === selectedId) {
        highlightedPt = pt;
      }
    }

    // 5. Overlay Markers (e.g., 19 HDBSCAN Cluster Centroids)
    if (overlays.length > 0) {
      ctx.font = '10px "JetBrains Mono", monospace';
      for (const ov of overlays) {
        if (ov.x < view.xMin || ov.x > view.xMax || ov.y < view.yMin || ov.y > view.yMax) continue;
        const px = toPxX(ov.x);
        const py = toPxY(ov.y);

        // Dark outer halo for crisp legibility over dense points
        ctx.strokeStyle = 'rgba(4, 4, 5, 0.92)';
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.arc(px, py, ov.r, 0, Math.PI * 2);
        ctx.stroke();

        // Centroid ring + center dot
        ctx.strokeStyle = ov.color;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.arc(px, py, ov.r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = ov.color;
        ctx.beginPath();
        ctx.arc(px, py, 2.2, 0, Math.PI * 2);
        ctx.fill();

        // Dark label pill
        const tx = px + ov.r + 4;
        const ty = py + 3;
        const tw = ctx.measureText(ov.label).width;
        ctx.fillStyle = 'rgba(7, 7, 10, 0.86)';
        ctx.fillRect(tx - 2, py - 7, tw + 4, 13);
        ctx.fillStyle = '#f4f4f5';
        ctx.fillText(ov.label, tx, ty);
      }
    }

    // 6. Selected Asteroid Target Reticle (Laser Coral #ff3b5c)
    if (highlightedPt) {
      const px = toPxX(highlightedPt.x);
      const py = toPxY(highlightedPt.y);

      ctx.strokeStyle = 'rgba(255, 59, 92, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(px - 15, py);
      ctx.lineTo(px + 15, py);
      ctx.moveTo(px, py - 15);
      ctx.lineTo(px, py + 15);
      ctx.stroke();

      ctx.strokeStyle = '#040405';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(px, py, 9, 0, Math.PI * 2);
      ctx.stroke();

      ctx.save();
      ctx.shadowColor = 'rgba(255, 59, 92, 0.75)';
      ctx.shadowBlur = 10;
      ctx.strokeStyle = '#ff3b5c';
      ctx.lineWidth = 2.25;
      ctx.beginPath();
      ctx.arc(px, py, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. Catalog Region Probe Crosshair & Vibrant Reticle (#ff3b5c)
    if (probeTarget) {
      const px = toPxX(probeTarget.x);
      const py = toPxY(probeTarget.y);

      ctx.strokeStyle = 'rgba(255, 59, 92, 0.32)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(px, PAD.top);
      ctx.lineTo(px, PAD.top + plotH);
      ctx.moveTo(PAD.left, py);
      ctx.lineTo(PAD.left + plotW, py);
      ctx.stroke();
      ctx.setLineDash([]);

      // Dark contrast halo underneath
      ctx.strokeStyle = '#040405';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(px, py, 12, 0, Math.PI * 2);
      ctx.stroke();

      // Laser coral glowing ring
      ctx.save();
      ctx.shadowColor = 'rgba(255, 59, 92, 0.75)';
      ctx.shadowBlur = 10;
      ctx.strokeStyle = '#ff3b5c';
      ctx.lineWidth = 2.25;
      ctx.beginPath();
      ctx.arc(px, py, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Exact coordinate pinpoint
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // 8. Plot Border & Axis Ticks
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1;
    ctx.strokeRect(PAD.left + 0.5, PAD.top + 0.5, plotW, plotH);

    ctx.fillStyle = '#71717a';
    ctx.font = '10.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (const xt of xTicks) {
      const px = toPxX(xt);
      ctx.fillText(String(Number(xt.toFixed(3))), px, PAD.top + plotH + 14);
    }
    ctx.fillStyle = '#a1a1aa';
    ctx.font = '11px Inter, sans-serif';
    ctx.fillText(xLabel, PAD.left + plotW / 2, size.h - 6);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#71717a';
    ctx.font = '10.5px "JetBrains Mono", monospace';
    for (const yt of yTicks) {
      const py = toPxY(yt);
      ctx.fillText(String(Number(yt.toFixed(3))), PAD.left - 7, py + 3);
    }

    ctx.save();
    ctx.translate(14, PAD.top + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#a1a1aa';
    ctx.font = '11px Inter, sans-serif';
    ctx.fillText(yLabel, 0, 0);
    ctx.restore();
  }, [points, densityGrid, densityMode, size, view, showKirkwood, overlays, probeTarget, selectedId, xLabel, yLabel]);

  const findNearestPoint = (clientX: number, clientY: number): { pt: ScatterPoint; px: number; py: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    const plotW = size.w - PAD.left - PAD.right;
    const plotH = size.h - PAD.top - PAD.bottom;

    if (mx < PAD.left || mx > PAD.left + plotW || my < PAD.top || my > PAD.top + plotH) return null;

    let bestDist = 14 * 14;
    let best: { pt: ScatterPoint; px: number; py: number } | null = null;
    for (let i = 0; i < points.length; i++) {
      const pt = points[i];
      if (pt.x < view.xMin || pt.x > view.xMax || pt.y < view.yMin || pt.y > view.yMax) continue;
      const px = PAD.left + ((pt.x - view.xMin) / (view.xMax - view.xMin)) * plotW;
      const py = PAD.top + (1 - (pt.y - view.yMin) / (view.yMax - view.yMin)) * plotH;
      const d2 = (px - mx) * (px - mx) + (py - my) * (py - my);
      if (d2 < bestDist) {
        bestDist = d2;
        best = { pt, px, py };
      }
    }
    return best;
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const plotW = size.w - PAD.left - PAD.right;
    const plotH = size.h - PAD.top - PAD.bottom;
    const fx = Math.max(0, Math.min(1, (mx - PAD.left) / plotW));
    const fy = Math.max(0, Math.min(1, 1 - (my - PAD.top) / plotH));

    const factor = e.deltaY > 0 ? 1.18 : 0.84;
    setView((prev) => {
      const dx = prev.xMax - prev.xMin;
      const dy = prev.yMax - prev.yMin;
      const newDx = Math.min((defaultXRange[1] - defaultXRange[0]) * 2.5, Math.max(0.004, dx * factor));
      const newDy = Math.min((defaultYRange[1] - defaultYRange[0]) * 2.5, Math.max(0.002, dy * factor));
      const cx = prev.xMin + fx * dx;
      const cy = prev.yMin + fy * dy;
      return {
        xMin: cx - fx * newDx,
        xMax: cx + (1 - fx) * newDx,
        yMin: cy - fy * newDy,
        yMax: cy + (1 - fy) * newDy,
      };
    });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      startView: { ...view },
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (dragRef.current?.active) {
      const dxPx = e.clientX - dragRef.current.startX;
      const dyPx = e.clientY - dragRef.current.startY;
      if (Math.abs(dxPx) > 3 || Math.abs(dyPx) > 3) {
        dragRef.current.moved = true;
      }
      const plotW = size.w - PAD.left - PAD.right;
      const plotH = size.h - PAD.top - PAD.bottom;
      const sv = dragRef.current.startView;
      const dDataX = (dxPx / plotW) * (sv.xMax - sv.xMin);
      const dDataY = (dyPx / plotH) * (sv.yMax - sv.yMin);
      setView({
        xMin: sv.xMin - dDataX,
        xMax: sv.xMax - dDataX,
        yMin: sv.yMin + dDataY,
        yMax: sv.yMax + dDataY,
      });
      setHoverInfo(null);
      return;
    }
    const hit = findNearestPoint(e.clientX, e.clientY);
    setHoverInfo(hit);
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    const wasMoved = dragRef.current?.moved;
    dragRef.current = null;
    if (!wasMoved && onSelectPoint) {
      const hit = findNearestPoint(e.clientX, e.clientY);
      if (hit) onSelectPoint(hit.pt);
    }
  };

  return (
    <div className="canvas-box">
      <div
        ref={viewportRef}
        className="canvas-viewport"
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          dragRef.current = null;
          setHoverInfo(null);
        }}
      >
        <canvas
          ref={canvasRef}
          style={{
            width: size.w,
            height: size.h,
            display: 'block',
            cursor: dragRef.current?.active ? 'grabbing' : hoverInfo ? 'pointer' : 'crosshair',
          }}
        />

        {hoverInfo && (
          <div
            className="tooltip-box"
            style={{
              left: Math.min(size.w - 230, hoverInfo.px + 12),
              top: Math.max(10, hoverInfo.py - 46),
            }}
          >
            <div style={{ fontWeight: 600 }}>{hoverInfo.pt.label}</div>
            {hoverInfo.pt.sublabel && (
              <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                {hoverInfo.pt.sublabel}
              </div>
            )}
            <div className="mono" style={{ fontSize: 10, color: 'var(--accent-blue)', marginTop: 2 }}>
              x={hoverInfo.pt.x.toFixed(4)} · y={hoverInfo.pt.y.toFixed(4)}
            </div>
          </div>
        )}
      </div>

      {floatingOverlay}

      {/* Dedicated thin telemetry footer strip below canvas & X-axis */}
      <div className="canvas-footer">
        <span>
          {points.length.toLocaleString()} pts{hudNote ? ` · ${hudNote}` : ''}
        </span>
        <span>Scroll zoom · Drag pan · Click inspect</span>
      </div>
    </div>
  );
};
