import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Crosshair, RotateCcw } from 'lucide-react';
import { CanvasScatter, type ScatterPoint } from '../components/CanvasScatter';
import { EditableProbeValue } from '../components/EditableProbeValue';
import { popLabel, type ObservatoryStore } from '../utils/data';

interface DynamicsLayerProps {
  store: ObservatoryStore;
  selectedId: string | null;
  onSelectAsteroid: (idOrName: string) => void;
}

type PlaneMode = 'ap_ep' | 'ap_sinip';
type ColorMode = 'population' | 'lce' | 'rms' | 'hdbscan';

function familyHue(id: number): string {
  const hue = (id * 137.508) % 360;
  return `hsl(${hue.toFixed(0)}, 82%, 62%)`;
}

function chaosColor(lce: number): string {
  const t = Math.max(0, Math.min(1, (Math.log10(Math.max(0.01, lce)) + 0.5) / 2.3));
  if (t < 0.45) return '#60a5fa';
  if (t < 0.75) return '#f59e0b';
  return '#f43f5e';
}

function rmsColor(rms: number): string {
  const t = Math.max(0, Math.min(1, (Math.log10(Math.max(1e-12, rms)) + 6.5) / 3.5));
  if (t < 0.45) return '#60a5fa';
  if (t < 0.75) return '#f59e0b';
  return '#f43f5e';
}

export const DynamicsLayer: React.FC<DynamicsLayerProps> = ({
  store,
  selectedId,
  onSelectAsteroid,
}) => {
  const [plane, setPlane] = useState<PlaneMode>('ap_ep');
  const [colorMode, setColorMode] = useState<ColorMode>('population');
  const [densityMode, setDensityMode] = useState<'count' | 'lce' | 'rms' | 'none'>('count');
  const [showKirkwood, setShowKirkwood] = useState(true);
  const [selectedFamily, setSelectedFamily] = useState<number>(0);
  const [resetSignal, setResetSignal] = useState(0);

  const [popFilters, setPopFilters] = useState({
    family: true,
    halo: true,
    mid_bg: true,
    primordial: true,
    specOnly: false,
  });

  // Floating Catalog Region Probe state
  const [probeEnabled, setProbeEnabled] = useState(true);
  const [probeCollapsed, setProbeCollapsed] = useState(false);
  const [probeA, setProbeA] = useState(2.362);
  const [probeE, setProbeE] = useState(0.099);
  const [probeSinI, setProbeSinI] = useState(0.111);

  const probeStats = useMemo(() => {
    if (!probeEnabled) return null;
    const p = store.properSample;
    const k = 25;
    const top: Array<{ idx: number; d2: number }> = [];
    let maxInTop = Infinity;

    for (let i = 0; i < p.count; i++) {
      const da = (p.a_p[i] - probeA) / 0.25;
      const de = (p.e_p[i] - probeE) / 0.08;
      const di = (p.sin_i_p[i] - probeSinI) / 0.1;
      const d2 = da * da + de * de + di * di;
      if (top.length < k || d2 < maxInTop) {
        top.push({ idx: i, d2 });
        if (top.length > k) {
          top.sort((a, b) => a.d2 - b.d2);
          top.pop();
          maxInTop = top[top.length - 1].d2;
        } else if (top.length === k) {
          top.sort((a, b) => a.d2 - b.d2);
          maxInTop = top[top.length - 1].d2;
        }
      }
    }

    const famCounts = new Map<number, number>();
    const hdbCounts = new Map<number, number>();
    const lces: number[] = [];
    const rmss: number[] = [];

    for (const item of top) {
      const i = item.idx;
      const fam = p.fam[i];
      famCounts.set(fam, (famCounts.get(fam) ?? 0) + 1);
      const hdb = p.hdb[i];
      hdbCounts.set(hdb, (hdbCounts.get(hdb) ?? 0) + 1);
      lces.push(p.lce[i]);
      rmss.push(p.rms_a[i]);
    }

    lces.sort((a, b) => a - b);
    rmss.sort((a, b) => a - b);

    let domFam = 0;
    let domFamCnt = 0;
    for (const [f, cnt] of famCounts.entries()) {
      if (f > 0 && cnt > domFamCnt) {
        domFam = f;
        domFamCnt = cnt;
      }
    }

    let domHdb = -1;
    let domHdbCnt = 0;
    for (const [h, cnt] of hdbCounts.entries()) {
      if (h >= 0 && cnt > domHdbCnt) {
        domHdb = h;
        domHdbCnt = cnt;
      }
    }

    const nearest = top[0];
    return {
      domFam,
      domFamName: domFam > 0 ? store.familyMap.get(domFam)?.name ?? `Family ${domFam}` : 'Background',
      domFamShare: domFamCnt / k,
      domHdb,
      medianLce: lces[Math.floor(lces.length / 2)] ?? 0,
      medianRms: rmss[Math.floor(rmss.length / 2)] ?? 0,
      nearestId: nearest ? p.id[nearest.idx] : '',
      nearestName: nearest ? p.name[nearest.idx] || `Asteroid ${p.id[nearest.idx]}` : '',
    };
  }, [store, probeEnabled, probeA, probeE, probeSinI]);

  const points = useMemo(() => {
    const p = store.properSample;
    const pts: ScatterPoint[] = [];

    for (let i = 0; i < p.count; i++) {
      const pop = p.pop[i];
      const fam = p.fam[i];
      if (pop === 0 && !popFilters.family) continue;
      if (pop === 1 && !popFilters.halo) continue;
      if (pop === 2 && !popFilters.mid_bg) continue;
      if (pop === 3 && !popFilters.primordial) continue;
      if (popFilters.specOnly && p.spec[i] === 0) continue;
      if (selectedFamily > 0 && fam !== selectedFamily) continue;

      let color = 'rgba(161, 161, 170, 0.16)';
      let size = 1.5;
      if (colorMode === 'population') {
        if (pop === 0) {
          color = familyHue(fam);
          size = 1.95;
        } else if (pop === 1) {
          color = 'rgba(245, 158, 11, 0.56)';
          size = 1.55;
        } else if (pop === 3) {
          color = '#34d399';
          size = 2.05;
        } else {
          color = 'rgba(161, 161, 170, 0.16)';
          size = 1.35;
        }
      } else if (colorMode === 'lce') {
        color = chaosColor(p.lce[i]);
        size = p.lce[i] > 10 ? 2.0 : 1.5;
      } else if (colorMode === 'rms') {
        color = rmsColor(p.rms_a[i]);
      } else if (colorMode === 'hdbscan') {
        color = p.hdb[i] >= 0 ? familyHue(p.hdb[i] + 17) : 'rgba(161, 161, 170, 0.16)';
        size = p.hdb[i] >= 0 ? 1.95 : 1.35;
      }

      if (p.spec[i] === 1 && popFilters.specOnly) {
        size = 2.6;
      }

      const famName = fam > 0 ? store.familyMap.get(fam)?.name ?? `Family ${fam}` : popLabel(pop);
      pts.push({
        x: p.a_p[i],
        y: plane === 'ap_ep' ? p.e_p[i] : p.sin_i_p[i],
        color,
        size,
        id: p.id[i],
        label: p.name[i] || `Asteroid #${p.id[i]}`,
        sublabel: `${famName} · LCE=${p.lce[i].toFixed(2)} · HDB=${p.hdb[i]}`,
      });
    }
    return pts;
  }, [store, plane, colorMode, popFilters, selectedFamily]);

  const counts = store.properGrid.counts;
  const specMatchedCount = useMemo(
    () => store.properSample.spec.reduce((acc, v) => acc + (v === 1 ? 1 : 0), 0),
    [store]
  );

  const floatingProbeCard = (
    <div
      className="floating-probe-card"
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <div
        className="panel-title"
        style={{ marginBottom: probeCollapsed ? 0 : 8, cursor: 'pointer' }}
        onClick={() => setProbeCollapsed((c) => !c)}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--text-primary)' }}>
          <Crosshair size={12} color="var(--accent-blue)" /> Catalog Region Probe
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }} onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={probeEnabled}
            onChange={(e) => setProbeEnabled(e.target.checked)}
            title="Enable/disable crosshair probe"
            style={{ accentColor: 'var(--accent-blue)', cursor: 'pointer' }}
          />
          <button
            className="btn btn-sm"
            style={{ height: 20, width: 20, padding: 0, justifyContent: 'center' }}
            onClick={() => setProbeCollapsed((c) => !c)}
            aria-label={probeCollapsed ? 'Expand probe' : 'Collapse probe'}
          >
            {probeCollapsed ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
          </button>
        </div>
      </div>

      {!probeCollapsed && (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div>
              <div className="mono" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10.5 }}>
                <span style={{ color: 'var(--text-secondary)' }}>a_p (AU)</span>
                <EditableProbeValue
                  value={probeA}
                  min={2.0}
                  max={3.5}
                  step={0.001}
                  ariaLabel="Probe semi-major axis a_p (AU)"
                  onChange={(v) => {
                    if (!probeEnabled) setProbeEnabled(true);
                    setProbeA(v);
                  }}
                />
              </div>
              <input
                type="range"
                min={2.0}
                max={3.5}
                step={0.001}
                value={probeA}
                className="slider"
                onMouseDown={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                onChange={(e) => {
                  if (!probeEnabled) setProbeEnabled(true);
                  setProbeA(parseFloat(e.target.value));
                }}
              />
            </div>
            <div>
              <div className="mono" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10.5 }}>
                <span style={{ color: 'var(--text-secondary)' }}>e_p</span>
                <EditableProbeValue
                  value={probeE}
                  min={0}
                  max={0.4}
                  step={0.001}
                  ariaLabel="Probe eccentricity e_p"
                  onChange={(v) => {
                    if (!probeEnabled) setProbeEnabled(true);
                    setProbeE(v);
                  }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={0.4}
                step={0.001}
                value={probeE}
                className="slider"
                onMouseDown={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                onChange={(e) => {
                  if (!probeEnabled) setProbeEnabled(true);
                  setProbeE(parseFloat(e.target.value));
                }}
              />
            </div>
            <div>
              <div className="mono" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10.5 }}>
                <span style={{ color: 'var(--text-secondary)' }}>sin i_p</span>
                <EditableProbeValue
                  value={probeSinI}
                  min={0}
                  max={0.58}
                  step={0.001}
                  ariaLabel="Probe inclination sin i_p"
                  onChange={(v) => {
                    if (!probeEnabled) setProbeEnabled(true);
                    setProbeSinI(v);
                  }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={0.58}
                step={0.001}
                value={probeSinI}
                className="slider"
                onMouseDown={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                onChange={(e) => {
                  if (!probeEnabled) setProbeEnabled(true);
                  setProbeSinI(parseFloat(e.target.value));
                }}
              />
            </div>
          </div>

          {probeStats ? (
            <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border-subtle)', fontSize: 11 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                <span style={{ color: 'var(--text-muted)' }}>Local Family (k=25)</span>
                <span className="mono" style={{ color: 'var(--accent-blue)', fontWeight: 600 }}>
                  {probeStats.domFamName} ({(probeStats.domFamShare * 100).toFixed(0)}%)
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                <span style={{ color: 'var(--text-muted)' }}>HDBSCAN Cluster</span>
                <span className="mono">{probeStats.domHdb >= 0 ? `#${probeStats.domHdb}` : 'Noise / BG'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 7 }}>
                <span style={{ color: 'var(--text-muted)' }}>Median LCE / RMS</span>
                <span className="mono" style={{ color: probeStats.medianLce > 10 ? 'var(--accent-amber)' : 'var(--text-primary)' }}>
                  {probeStats.medianLce.toFixed(2)} / {probeStats.medianRms.toExponential(1)}
                </span>
              </div>
              <button
                className="btn btn-sm btn-flat"
                style={{ width: '100%', justifyContent: 'center' }}
                onClick={() => onSelectAsteroid(probeStats.nearestId)}
              >
                Inspect Nearest: {probeStats.nearestName}
              </button>
            </div>
          ) : (
            <div className="mono" style={{ marginTop: 6, fontSize: 10.5, color: 'var(--text-muted)' }}>
              Probe crosshair disabled.
            </div>
          )}
        </>
      )}
    </div>
  );

  return (
    <div className="layer-main">
      <aside className="sidebar">
        <div className="panel-card">
          <h3 className="panel-title">
            <span>02 · AstDyS-2 Proper Catalog</span>
            <span className="badge badge-cyan">Repo 2</span>
          </h3>
          <div className="stat-grid">
            <div className="stat-box">
              <div className="stat-label">Filtered Belt</div>
              <div className="stat-val">{counts.total.toLocaleString()}</div>
            </div>
            <div className="stat-box">
              <div className="stat-label">Families (98)</div>
              <div className="stat-val">{counts.family.toLocaleString()}</div>
            </div>
            <div className="stat-box">
              <div className="stat-label">Halo (d &lt; 0.1)</div>
              <div className="stat-val" style={{ color: 'var(--accent-amber)' }}>
                {counts.halo.toLocaleString()}
              </div>
            </div>
            <div className="stat-box">
              <div className="stat-label">Primordial (&gt; 0.5)</div>
              <div className="stat-val" style={{ color: 'var(--accent-emerald)' }}>
                {counts.primordial.toLocaleString()}
              </div>
            </div>
          </div>
        </div>

        <div className="panel-card">
          <h3 className="panel-title">Populations &amp; Color Mode</h3>
          <div className="segmented-2x2" style={{ marginBottom: 10 }}>
            {(['population', 'lce', 'rms', 'hdbscan'] as const).map((m) => (
              <button
                key={m}
                className={`seg-btn ${colorMode === m ? 'active' : ''}`}
                onClick={() => setColorMode(m)}
              >
                {m === 'population' ? 'Families/Pop' : m === 'lce' ? 'LCE Chaos' : m === 'rms' ? 'RMS(a_p)' : 'HDBSCAN'}
              </button>
            ))}
          </div>

          <label className="check-row">
            <span className="check-row-left">
              <input
                type="checkbox"
                checked={popFilters.family}
                onChange={(e) => setPopFilters((s) => ({ ...s, family: e.target.checked }))}
              />
              <span>98 Official Families</span>
            </span>
            <span className="badge">{counts.family.toLocaleString()}</span>
          </label>
          <label className="check-row">
            <span className="check-row-left">
              <input
                type="checkbox"
                checked={popFilters.halo}
                onChange={(e) => setPopFilters((s) => ({ ...s, halo: e.target.checked }))}
              />
              <span style={{ color: 'var(--accent-amber)' }}>Halo Candidates</span>
            </span>
            <span className="badge badge-amber">43.4% bg</span>
          </label>
          <label className="check-row">
            <span className="check-row-left">
              <input
                type="checkbox"
                checked={popFilters.mid_bg}
                onChange={(e) => setPopFilters((s) => ({ ...s, mid_bg: e.target.checked }))}
              />
              <span>Intermediate BG</span>
            </span>
            <span className="badge">{counts.mid_bg.toLocaleString()}</span>
          </label>
          <label className="check-row">
            <span className="check-row-left">
              <input
                type="checkbox"
                checked={popFilters.primordial}
                onChange={(e) => setPopFilters((s) => ({ ...s, primordial: e.target.checked }))}
              />
              <span style={{ color: 'var(--accent-emerald)' }}>Primordial Isolated</span>
            </span>
            <span className="badge badge-emerald">2.4% bg</span>
          </label>
          <label className="check-row">
            <span className="check-row-left">
              <input
                type="checkbox"
                checked={popFilters.specOnly}
                onChange={(e) => setPopFilters((s) => ({ ...s, specOnly: e.target.checked }))}
              />
              <span style={{ color: 'var(--accent-blue)' }}>SMASS-II Matched</span>
            </span>
            <span className="badge badge-cyan">{specMatchedCount.toLocaleString()}</span>
          </label>

          <div style={{ marginTop: 10 }}>
            <div className="stat-label" style={{ marginBottom: 4 }}>Isolate Family (98)</div>
            <select
              className="ctrl"
              value={selectedFamily}
              onChange={(e) => setSelectedFamily(Number(e.target.value))}
            >
              <option value={0}>All Families &amp; Background</option>
              {store.families.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.count.toLocaleString()})
                </option>
              ))}
            </select>
          </div>
        </div>
      </aside>

      <section className="canvas-stage">
        <div className="stage-toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div className="pill-group">
              <button className={`pill-btn ${plane === 'ap_ep' ? 'active' : ''}`} onClick={() => setPlane('ap_ep')}>
                a_p vs e_p
              </button>
              <button className={`pill-btn ${plane === 'ap_sinip' ? 'active' : ''}`} onClick={() => setPlane('ap_sinip')}>
                a_p vs sin i_p
              </button>
            </div>

            <div className="pill-group">
              {(['count', 'lce', 'rms', 'none'] as const).map((dm) => (
                <button
                  key={dm}
                  className={`pill-btn ${densityMode === dm ? 'active' : ''}`}
                  onClick={() => setDensityMode(dm)}
                >
                  1M Grid: {dm === 'count' ? 'Density' : dm === 'lce' ? 'LCE' : dm === 'rms' ? 'RMS' : 'Off'}
                </button>
              ))}
            </div>

            <label className="check-row" style={{ marginLeft: 4 }}>
              <span className="check-row-left">
                <input type="checkbox" checked={showKirkwood} onChange={(e) => setShowKirkwood(e.target.checked)} />
                <span style={{ color: 'var(--accent-amber)' }}>Kirkwood Gaps</span>
              </span>
            </label>
          </div>

          <button className="btn btn-sm btn-flat" onClick={() => setResetSignal((n) => n + 1)}>
            <RotateCcw size={12} /> Reset View
          </button>
        </div>

        <CanvasScatter
          points={points}
          densityGrid={store.properGrid[plane]}
          densityMode={densityMode}
          xLabel="Proper Semi-major axis a_p (AU)"
          yLabel={plane === 'ap_ep' ? 'Proper Eccentricity e_p' : 'Proper sin(i_p)'}
          defaultXRange={[2.0, 3.5]}
          defaultYRange={plane === 'ap_ep' ? [0.0, 0.4] : [0.0, 0.58]}
          showKirkwood={showKirkwood}
          probeTarget={
            probeEnabled
              ? { x: probeA, y: plane === 'ap_ep' ? probeE : probeSinI }
              : null
          }
          selectedId={selectedId}
          onSelectPoint={(pt) => onSelectAsteroid(pt.id || pt.label)}
          hudNote={`1.038M grid (${densityMode}) + ${points.length.toLocaleString()} stratified pts`}
          resetSignal={resetSignal}
          floatingOverlay={floatingProbeCard}
        />
      </section>
    </div>
  );
};
