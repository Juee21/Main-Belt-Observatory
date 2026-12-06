import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import { CanvasScatter, type OverlayMarker, type ScatterPoint } from '../components/CanvasScatter';
import { OSC_CLASS_COLORS, type ObservatoryStore } from '../utils/data';

interface SnapshotLayerProps {
  store: ObservatoryStore;
  selectedId: string | null;
  onSelectAsteroid: (idOrName: string) => void;
}

type PlaneMode = 'a_e' | 'a_i' | 'q_Q';
type ColorMode = 'class' | 'hdbscan';

function hslPalette(id: number): string {
  if (id < 0) return 'rgba(161, 161, 170, 0.18)';
  const hue = (id * 137.508) % 360;
  return `hsl(${hue.toFixed(0)}, 80%, 62%)`;
}

export const SnapshotLayer: React.FC<SnapshotLayerProps> = ({
  store,
  selectedId,
  onSelectAsteroid,
}) => {
  const [plane, setPlane] = useState<PlaneMode>('a_e');
  const [colorMode, setColorMode] = useState<ColorMode>('class');
  const [showDensity, setShowDensity] = useState(true);
  const [showClusterOverlay, setShowClusterOverlay] = useState(false);
  const [includeOuter, setIncludeOuter] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [enabledClasses, setEnabledClasses] = useState<Record<string, boolean>>({
    MBA: true,
    IMB: true,
    OMB: true,
    TJN: true,
    MCA: true,
    NEA: true,
    TNO: true,
    CEN: true,
  });

  // Osculating <-> Proper animated morph state
  const [morphActive, setMorphActive] = useState(false);
  const [morphTarget, setMorphTarget] = useState<0 | 1>(0);
  const [morphT, setMorphT] = useState(0);
  const animRef = useRef<number | null>(null);

  useEffect(() => {
    if (!morphActive) return;
    const startVal = morphT;
    const endVal = morphTarget;
    if (Math.abs(endVal - startVal) < 0.001) return;
    const startTime = performance.now();
    const duration = 900;

    const tick = (now: number) => {
      const p = Math.min(1, (now - startTime) / duration);
      const ease = p * p * (3 - 2 * p);
      setMorphT(startVal + (endVal - startVal) * ease);
      if (p < 1) {
        animRef.current = requestAnimationFrame(tick);
      }
    };
    animRef.current = requestAnimationFrame(tick);
    return () => {
      if (animRef.current !== null) cancelAnimationFrame(animRef.current);
    };
  }, [morphTarget, morphActive]);

  const morphPairs = useMemo(() => {
    const o = store.osculatingSample;
    const p = store.properSample;
    const pairs: Array<{
      id: string;
      name: string;
      aOsc: number;
      eOsc: number;
      iOsc: number;
      aProp: number;
      eProp: number;
      iProp: number;
      cls: string;
      fam: number;
      hdb: number;
    }> = [];
    for (let i = 0; i < o.count; i++) {
      const oid = o.id[i];
      if (!oid) continue;
      const pIdx = store.properIdxById.get(oid);
      if (pIdx === undefined) continue;
      pairs.push({
        id: oid,
        name: o.name[i] || oid,
        aOsc: o.a[i],
        eOsc: o.e[i],
        iOsc: o.i[i],
        aProp: p.a_p[pIdx],
        eProp: p.e_p[pIdx],
        iProp: p.i_p_deg[pIdx],
        cls: o.cls[i],
        fam: p.fam[pIdx],
        hdb: p.hdb[pIdx],
      });
    }
    return pairs;
  }, [store]);

  const { points, overlays, xLabel, yLabel, xRange, yRange, grid } = useMemo(() => {
    const o = store.osculatingSample;

    const ovs: OverlayMarker[] = [];
    if (showClusterOverlay && plane !== 'q_Q') {
      for (const c of store.osculatingClusters) {
        ovs.push({
          x: c.a_cluster,
          y: plane === 'a_e' ? c.e_cluster : c.i_cluster,
          r: Math.max(6, Math.min(13, Math.sqrt(c.size) * 0.25)),
          label: `${c.family} (#${c.cluster_id})`,
          color: '#f59e0b',
        });
      }
    }

    if (morphActive && plane !== 'q_Q') {
      const pts: ScatterPoint[] = [];
      for (let idx = 0; idx < morphPairs.length; idx++) {
        const m = morphPairs[idx];
        const x = m.aOsc + (m.aProp - m.aOsc) * morphT;
        const y =
          plane === 'a_e'
            ? m.eOsc + (m.eProp - m.eOsc) * morphT
            : m.iOsc + (m.iProp - m.iOsc) * morphT;
        const color =
          colorMode === 'hdbscan'
            ? hslPalette(m.hdb)
            : m.fam > 0
              ? hslPalette(m.fam)
              : 'rgba(161, 161, 170, 0.2)';
        pts.push({
          x,
          y,
          color,
          size: m.fam > 0 ? 2.1 : 1.4,
          id: m.id,
          label: m.name,
          sublabel: m.fam > 0 ? `${store.familyMap.get(m.fam)?.name ?? `Fam ${m.fam}`} · HDBSCAN #${m.hdb}` : `Background · ${m.cls}`,
        });
      }
      return {
        points: pts,
        overlays: ovs,
        xLabel: morphT > 0.5 ? 'Semi-major axis (a -> a_p, AU)' : 'Osculating Semi-major axis a (AU)',
        yLabel: plane === 'a_e' ? 'Eccentricity (e -> e_p)' : 'Inclination (i -> i_p, deg)',
        xRange: [1.95, 3.55] as [number, number],
        yRange: (plane === 'a_e' ? [0, 0.42] : [0, 35]) as [number, number],
        grid: null,
      };
    }

    const pts: ScatterPoint[] = [];
    for (let idx = 0; idx < o.count; idx++) {
      const cls = o.cls[idx];
      if (!enabledClasses[cls]) continue;
      const a = o.a[idx];
      if (!includeOuter && a > 5.65) continue;

      const x = plane === 'q_Q' ? o.q[idx] : a;
      const y = plane === 'a_e' ? o.e[idx] : plane === 'a_i' ? o.i[idx] : o.Q[idx];
      if (!includeOuter && plane === 'q_Q' && (x > 5.5 || y > 6.5)) continue;

      const color =
        colorMode === 'hdbscan'
          ? hslPalette(o.hdb[idx])
          : OSC_CLASS_COLORS[cls] || '#a1a1aa';

      pts.push({
        x,
        y,
        color,
        size: cls === 'NEA' || cls === 'TNO' || cls === 'CEN' ? 2.3 : 1.65,
        id: o.id[idx] || o.name[idx],
        label: o.name[idx],
        sublabel:
          colorMode === 'hdbscan' && o.hdb[idx] >= 0
            ? `${cls} · Proper HDBSCAN #${o.hdb[idx]}`
            : `${cls} · a=${a.toFixed(3)} AU`,
      });
    }

    return {
      points: pts,
      overlays: ovs,
      xLabel: plane === 'q_Q' ? 'Perihelion q (AU)' : 'Osculating Semi-major axis a (AU)',
      yLabel:
        plane === 'a_e'
          ? 'Eccentricity e'
          : plane === 'a_i'
            ? 'Inclination i (deg)'
            : 'Aphelion Q (AU)',
      xRange: (plane === 'q_Q' ? [0, 5.5] : includeOuter ? [0.4, 45] : [0.5, 5.6]) as [number, number],
      yRange: (plane === 'a_e' ? [0, 0.98] : plane === 'a_i' ? [0, includeOuter ? 60 : 45] : [0.5, 6.2]) as [number, number],
      grid: includeOuter ? null : store.osculatingGrid[plane],
    };
  }, [store, plane, colorMode, enabledClasses, includeOuter, showClusterOverlay, morphActive, morphPairs, morphT]);

  const toggleClass = (c: string) =>
    setEnabledClasses((prev) => ({ ...prev, [c]: !prev[c] }));

  return (
    <div className="layer-main">
      <aside className="sidebar">
        <div className="panel-card">
          <h3 className="panel-title">
            <span>01 · Osculating Catalog</span>
            <span className="badge badge-cyan">Repo 1</span>
          </h3>
          <div className="stat-grid">
            <div className="stat-box">
              <div className="stat-label">Total Objects</div>
              <div className="stat-val">{store.osculatingGrid.counts.total.toLocaleString()}</div>
            </div>
            <div className="stat-box">
              <div className="stat-label">MBA Share</div>
              <div className="stat-val">
                {((store.osculatingGrid.counts.classes.MBA / store.osculatingGrid.counts.total) * 100).toFixed(1)}%
              </div>
            </div>
            <div className="stat-box">
              <div className="stat-label">HDBSCAN Matches</div>
              <div className="stat-val">{store.osculatingClusters.length}</div>
            </div>
            <div className="stat-box">
              <div className="stat-label">Shared w/ Proper</div>
              <div className="stat-val">{morphPairs.length.toLocaleString()}</div>
            </div>
          </div>
        </div>

        {/* Osculating <-> Proper Morph */}
        <div className="panel-card" style={{ borderColor: morphActive ? 'var(--accent-blue-border)' : undefined }}>
          <h3 className="panel-title">
            <span>Osculating ↔ Proper Morph</span>
            <span className="badge badge-cyan">{morphPairs.length.toLocaleString()}</span>
          </h3>
          <p style={{ fontSize: 11.5, color: 'var(--text-secondary)', margin: '0 0 8px 0' }}>
            Watch planetary perturbations collapse into tight proper-element families across {morphPairs.length.toLocaleString()} shared asteroids.
          </p>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className={`btn btn-sm ${morphActive && morphTarget === 1 ? 'btn-accent' : 'btn-flat'}`}
              style={{ flex: 1, justifyContent: 'center' }}
              disabled={plane === 'q_Q'}
              onClick={() => {
                setMorphActive(true);
                setMorphTarget((prev) => (prev === 1 ? 0 : 1));
              }}
            >
              <Play size={12} />
              {morphActive ? (morphTarget === 1 ? 'Morph to Osculating' : 'Morph to Proper') : 'Animate to Proper'}
            </button>
            {morphActive && (
              <button
                className="btn btn-sm btn-flat"
                onClick={() => {
                  setMorphActive(false);
                  setMorphTarget(0);
                  setMorphT(0);
                }}
                title="Exit Morph Mode"
              >
                <RotateCcw size={12} />
              </button>
            )}
          </div>
          {morphActive && (
            <div style={{ marginTop: 8 }}>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={morphT}
                className="slider"
                onChange={(e) => setMorphT(parseFloat(e.target.value))}
              />
              <div className="mono" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-muted)' }}>
                <span>Osculating (t=0)</span>
                <span>t={morphT.toFixed(2)}</span>
                <span>Proper (t=1)</span>
              </div>
            </div>
          )}
        </div>

        {/* Color & Overlay Mode */}
        <div className="panel-card">
          <h3 className="panel-title">Color &amp; Overlays</h3>
          <div className="segmented-2x2" style={{ marginBottom: 8 }}>
            <button
              className={`seg-btn ${colorMode === 'class' ? 'active' : ''}`}
              onClick={() => setColorMode('class')}
            >
              Rule-Based Pop
            </button>
            <button
              className={`seg-btn ${colorMode === 'hdbscan' ? 'active' : ''}`}
              onClick={() => setColorMode('hdbscan')}
            >
              HDBSCAN Clusters
            </button>
          </div>
          <label className="check-row">
            <span className="check-row-left">
              <input type="checkbox" checked={showDensity} onChange={(e) => setShowDensity(e.target.checked)} />
              <span>875k Full-Catalog Density</span>
            </span>
          </label>
          <label className="check-row" style={{ opacity: plane === 'q_Q' ? 0.5 : 1 }}>
            <span className="check-row-left">
              <input
                type="checkbox"
                checked={showClusterOverlay}
                disabled={plane === 'q_Q'}
                onChange={(e) => setShowClusterOverlay(e.target.checked)}
              />
              <span>Overlay 19 Family Centroids</span>
            </span>
            {plane === 'q_Q' ? <span className="badge">a,e,i only</span> : <span className="badge badge-amber">19</span>}
          </label>
          <label className="check-row">
            <span className="check-row-left">
              <input type="checkbox" checked={includeOuter} onChange={(e) => setIncludeOuter(e.target.checked)} />
              <span>TNO / CEN Outliers (&gt;5.6 AU)</span>
            </span>
          </label>
        </div>

        {/* Orbital Population Filter */}
        <div className="panel-card">
          <h3 className="panel-title">Orbital Populations (8)</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
            {Object.entries(store.osculatingGrid.counts.classes).map(([cls, cnt]) => (
              <label key={cls} className="check-row" style={{ fontSize: 11 }}>
                <span className="check-row-left">
                  <input
                    type="checkbox"
                    checked={!!enabledClasses[cls]}
                    onChange={() => toggleClass(cls)}
                  />
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 2,
                      background: OSC_CLASS_COLORS[cls] || '#a1a1aa',
                      display: 'inline-block',
                    }}
                  />
                  <span className="mono">{cls}</span>
                </span>
                <span className="mono" style={{ color: 'var(--text-muted)', fontSize: 10 }}>
                  {cnt >= 1000 ? `${(cnt / 1000).toFixed(0)}k` : cnt}
                </span>
              </label>
            ))}
          </div>
        </div>
      </aside>

      <section className="canvas-stage">
        <div className="stage-toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className="pill-group">
              <button className={`pill-btn ${plane === 'a_e' ? 'active' : ''}`} onClick={() => setPlane('a_e')}>
                a vs e
              </button>
              <button className={`pill-btn ${plane === 'a_i' ? 'active' : ''}`} onClick={() => setPlane('a_i')}>
                a vs i
              </button>
              <button
                className={`pill-btn ${plane === 'q_Q' ? 'active' : ''}`}
                onClick={() => {
                  setMorphActive(false);
                  setPlane('q_Q');
                }}
              >
                q vs Q
              </button>
            </div>
            <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {morphActive
                ? `Morphing ${morphPairs.length.toLocaleString()} shared numbered asteroids`
                : '875,130 Minor Planet Center / AstOrb Osculating Snapshot'}
            </span>
          </div>

          <button className="btn btn-sm btn-flat" onClick={() => setResetSignal((n) => n + 1)}>
            <RotateCcw size={12} /> Reset View
          </button>
        </div>

        <CanvasScatter
          points={points}
          densityGrid={grid}
          densityMode={showDensity && grid ? 'count' : 'none'}
          xLabel={xLabel}
          yLabel={yLabel}
          defaultXRange={xRange}
          defaultYRange={yRange}
          showKirkwood={plane !== 'q_Q'}
          overlays={overlays}
          selectedId={selectedId}
          onSelectPoint={(pt) => onSelectAsteroid(pt.id || pt.label)}
          hudNote={morphActive ? `Morph t=${morphT.toFixed(2)}` : `${plane} · ${colorMode}`}
          resetSignal={resetSignal}
        />
      </section>
    </div>
  );
};
