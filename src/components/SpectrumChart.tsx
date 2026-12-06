import React, { useState } from 'react';
import { MAIN_GROUP_COLORS } from '../utils/data';

interface SpectrumChartProps {
  wavelengths: number[];
  reflectance: number[];
  label: string;
  mainGroup: string;
  busClass: string;
  classMean?: number[];
  classStd?: number[];
  classMeanLabel?: string;
}

export const SpectrumChart: React.FC<SpectrumChartProps> = ({
  wavelengths,
  reflectance,
  label,
  mainGroup,
  busClass,
  classMean,
  classStd,
  classMeanLabel,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const W = 560;
  const H = 290;
  const PAD = { top: 22, right: 20, bottom: 38, left: 52 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  let yMin = Math.min(...reflectance);
  let yMax = Math.max(...reflectance);
  if (classMean) {
    for (let i = 0; i < classMean.length; i++) {
      const s = classStd ? classStd[i] : 0;
      yMin = Math.min(yMin, classMean[i] - s);
      yMax = Math.max(yMax, classMean[i] + s);
    }
  }
  const margin = Math.max(0.04, (yMax - yMin) * 0.14);
  yMin = Math.max(0.4, yMin - margin);
  yMax = yMax + margin;

  const xMin = wavelengths[0] ?? 0.44;
  const xMax = wavelengths[wavelengths.length - 1] ?? 0.92;

  const toX = (w: number) => PAD.left + ((w - xMin) / (xMax - xMin)) * plotW;
  const toY = (r: number) => PAD.top + (1 - (r - yMin) / (yMax - yMin)) * plotH;

  const linePath = wavelengths
    .map((w, i) => `${i === 0 ? 'M' : 'L'}${toX(w).toFixed(1)},${toY(reflectance[i]).toFixed(1)}`)
    .join(' ');

  const meanPath =
    classMean && classMean.length === wavelengths.length
      ? wavelengths
          .map((w, i) => `${i === 0 ? 'M' : 'L'}${toX(w).toFixed(1)},${toY(classMean[i]).toFixed(1)}`)
          .join(' ')
      : null;

  let bandPath: string | null = null;
  if (classMean && classStd && classMean.length === wavelengths.length) {
    const upper = wavelengths.map((w, i) => `${toX(w).toFixed(1)},${toY(classMean[i] + classStd[i]).toFixed(1)}`);
    const lower = [...wavelengths]
      .reverse()
      .map((w, ri) => {
        const i = wavelengths.length - 1 - ri;
        return `${toX(w).toFixed(1)},${toY(classMean[i] - classStd[i]).toFixed(1)}`;
      });
    bandPath = `M${upper.join(' L')} L${lower.join(' L')} Z`;
  }

  const color = MAIN_GROUP_COLORS[mainGroup] || '#38bdf8';
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => yMin + t * (yMax - yMin));
  const xTicks = [0.45, 0.55, 0.65, 0.75, 0.85, 0.92];

  return (
    <div style={{ width: '100%', background: '#040405', borderRadius: 4, border: '1px solid var(--border-subtle)', padding: 4 }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * W;
          const wl = xMin + ((relX - PAD.left) / plotW) * (xMax - xMin);
          let best = 0;
          let bd = Infinity;
          for (let i = 0; i < wavelengths.length; i++) {
            const d = Math.abs(wavelengths[i] - wl);
            if (d < bd) {
              bd = d;
              best = i;
            }
          }
          setHoverIdx(best);
        }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Grid */}
        {yTicks.map((yt, idx) => (
          <g key={idx}>
            <line
              x1={PAD.left}
              x2={PAD.left + plotW}
              y1={toY(yt)}
              y2={toY(yt)}
              stroke="rgba(255,255,255,0.05)"
            />
            <text
              x={PAD.left - 7}
              y={toY(yt) + 3}
              textAnchor="end"
              fill="#71717a"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              {yt.toFixed(2)}
            </text>
          </g>
        ))}

        {xTicks.map((xt) => (
          <g key={xt}>
            <line
              x1={toX(xt)}
              x2={toX(xt)}
              y1={PAD.top}
              y2={PAD.top + plotH}
              stroke={xt === 0.55 ? 'rgba(96,165,250,0.32)' : 'rgba(255,255,255,0.05)'}
              strokeDasharray={xt === 0.55 ? '3 3' : undefined}
            />
            <text
              x={toX(xt)}
              y={PAD.top + plotH + 15}
              textAnchor="middle"
              fill="#71717a"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              {xt.toFixed(2)}
            </text>
          </g>
        ))}

        {/* Normalization reference R = 1.0 at 0.55 um */}
        <line
          x1={PAD.left}
          x2={PAD.left + plotW}
          y1={toY(1.0)}
          y2={toY(1.0)}
          stroke="rgba(255,255,255,0.16)"
          strokeDasharray="4 4"
        />

        {/* Class ±1 sigma band & mean */}
        {bandPath && <path d={bandPath} fill="rgba(255, 255, 255, 0.08)" />}
        {meanPath && (
          <path
            d={meanPath}
            fill="none"
            stroke="#a1a1aa"
            strokeWidth="1.4"
            strokeDasharray="5 3"
          />
        )}

        {/* Observed SMASS-II spectrum */}
        <path d={linePath} fill="none" stroke={color} strokeWidth="2.3" />
        {wavelengths.map((w, i) => (
          <circle
            key={w}
            cx={toX(w)}
            cy={toY(reflectance[i])}
            r={hoverIdx === i ? 4.5 : 2}
            fill={color}
          />
        ))}

        {/* Border */}
        <rect
          x={PAD.left}
          y={PAD.top}
          width={plotW}
          height={plotH}
          fill="none"
          stroke="rgba(255,255,255,0.12)"
        />

        {/* Axis labels */}
        <text
          x={PAD.left + plotW / 2}
          y={H - 5}
          textAnchor="middle"
          fill="#a1a1aa"
          fontSize="11"
        >
          Wavelength (μm) · Normalized at 0.55 μm
        </text>
        <text
          x={14}
          y={PAD.top + plotH / 2}
          textAnchor="middle"
          fill="#a1a1aa"
          fontSize="11"
          transform={`rotate(-90, 14, ${PAD.top + plotH / 2})`}
        >
          Reflectance
        </text>

        {/* Legend top-left */}
        <text
          x={PAD.left + 8}
          y={PAD.top + 14}
          fill={color}
          fontSize="10.5"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="600"
        >
          {label} ({busClass} / {mainGroup})
        </text>
        {classMeanLabel && (
          <text
            x={PAD.left + plotW - 8}
            y={PAD.top + 14}
            textAnchor="end"
            fill="#a1a1aa"
            fontSize="10"
            fontFamily="JetBrains Mono, monospace"
          >
            -- {classMeanLabel} mean ±1σ
          </text>
        )}

        {hoverIdx !== null && (
          <g>
            <line
              x1={toX(wavelengths[hoverIdx])}
              x2={toX(wavelengths[hoverIdx])}
              y1={PAD.top}
              y2={PAD.top + plotH}
              stroke="rgba(255,255,255,0.28)"
            />
            <text
              x={PAD.left + 8}
              y={PAD.top + plotH - 8}
              fill="#f4f4f5"
              fontSize="10.5"
              fontFamily="JetBrains Mono, monospace"
            >
              λ={wavelengths[hoverIdx].toFixed(2)} μm · R={reflectance[hoverIdx].toFixed(4)}
              {classMean ? ` · ClassMean=${classMean[hoverIdx].toFixed(4)}` : ''}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
};
