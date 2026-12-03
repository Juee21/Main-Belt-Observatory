import React, { useMemo, useState } from 'react';
import { Image, Search, ShieldAlert } from 'lucide-react';
import type { ObservatoryStore } from '../utils/data';

interface ForensicsLayerProps {
  store: ObservatoryStore;
  onSelectAsteroid: (idOrName: string) => void;
  onOpenFigures: () => void;
}

type SortKey = 'anomaly_score' | 'spectral_distance' | 'orbital_distance' | 'lce' | 'name';

export const ForensicsLayer: React.FC<ForensicsLayerProps> = ({
  store,
  onSelectAsteroid,
  onOpenFigures,
}) => {
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [familyFilter, setFamilyFilter] = useState<number>(0);
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('anomaly_score');
  const [sortAsc, setSortAsc] = useState(false);

  const { belt_mapping, purity, interlopers } = store.forensics;
  const orbiVsSpec = store.benchmarks.fusion_taxonomy_orbi_spec;
  const flaggedCount = useMemo(
    () => interlopers.filter((r) => r.anomaly_class !== 'Nominal member').length,
    [interlopers]
  );

  const filteredInterlopers = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = interlopers.filter((row) => {
      if (onlyFlagged && row.anomaly_class === 'Nominal member') return false;
      if (familyFilter > 0 && row.family_1 !== familyFilter) return false;
      if (q && !row.name.toLowerCase().includes(q) && !row.family_name.toLowerCase().includes(q) && !row.bus.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const av = a[sortBy];
      const bv = b[sortBy];
      if (typeof av === 'string' && typeof bv === 'string') {
        return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return sortAsc ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });
    return list;
  }, [interlopers, onlyFlagged, familyFilter, query, sortBy, sortAsc]);

  const handleSort = (col: SortKey) => {
    if (sortBy === col) setSortAsc(!sortAsc);
    else {
      setSortBy(col);
      setSortAsc(col === 'name');
    }
  };

  // SVG dimensions for C vs S compositional gradient
  const W = 500;
  const H = 185;
  const PAD = { top: 18, right: 16, bottom: 32, left: 42 };
  const pw = W - PAD.left - PAD.right;
  const ph = H - PAD.top - PAD.bottom;
  const bins = belt_mapping.cs_gradient;
  const xMin = bins[0]?.bin_center ?? 2.05;
  const xMax = bins[bins.length - 1]?.bin_center ?? 3.45;
  const toX = (a: number) => PAD.left + ((a - xMin) / (xMax - xMin)) * pw;
  const toY = (f: number) => PAD.top + (1 - f) * ph;

  const cPath = bins.map((b, i) => `${i === 0 ? 'M' : 'L'}${toX(b.bin_center).toFixed(1)},${toY(b.c_fraction).toFixed(1)}`).join(' ');
  const sPath = bins.map((b, i) => `${i === 0 ? 'M' : 'L'}${toX(b.bin_center).toFixed(1)},${toY(b.s_fraction).toFixed(1)}`).join(' ');

  return (
    <div className="layer-main split-equal" style={{ overflow: 'hidden' }}>
      {/* Left: Compositional Gradient, Fusion Lift, Family Purity/Entropy */}
      <div className="canvas-stage" style={{ borderRight: '1px solid var(--border-subtle)', overflowY: 'auto' }}>
        <div className="stage-toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="badge badge-crimson">Repo 4 · Fusion Forensics</span>
            <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {store.spectraCatalog.records.filter((r) => r.has_fusion).length.toLocaleString()} Crossmatched · {purity.length} Multi-Member Families · {interlopers.length} Interloper Audits
            </span>
          </div>
          <button className="btn btn-sm" onClick={onOpenFigures}>
            <Image size={13} /> Notebook Figures
          </button>
        </div>

        {/* 1. C vs S Heliocentric Gradient */}
        <div className="panel-card">
          <h4 className="panel-title">
            <span>Heliocentric Compositional Gradient (S-Type Inner → C-Type Outer)</span>
            <span className="badge badge-cyan">
              r = {belt_mapping.r_pearson.toFixed(3)} · χ² = {belt_mapping.chi2.toFixed(1)}
            </span>
          </h4>
          <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
            {[0, 0.25, 0.5, 0.75, 1].map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={PAD.left + pw} y1={toY(t)} y2={toY(t)} stroke="rgba(148,163,184,0.12)" />
                <text x={PAD.left - 6} y={toY(t) + 3} textAnchor="end" fill="#94a3b8" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                  {(t * 100).toFixed(0)}%
                </text>
              </g>
            ))}
            {bins.filter((_, i) => i % 2 === 0).map((b) => (
              <text key={b.bin_center} x={toX(b.bin_center)} y={PAD.top + ph + 14} textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                {b.bin_center.toFixed(2)}
              </text>
            ))}
            <path d={sPath} fill="none" stroke="#f59e0b" strokeWidth="2.2" />
            <path d={cPath} fill="none" stroke="#38bdf8" strokeWidth="2.2" />
            {bins.map((b) => (
              <g key={b.bin_center}>
                <circle cx={toX(b.bin_center)} cy={toY(b.s_fraction)} r="2.8" fill="#f59e0b" />
                <circle cx={toX(b.bin_center)} cy={toY(b.c_fraction)} r="2.8" fill="#38bdf8" />
              </g>
            ))}
            <text x={PAD.left + 8} y={PAD.top + 12} fill="#f59e0b" fontSize="10" fontFamily="JetBrains Mono, monospace">
              ● S-Complex Fraction
            </text>
            <text x={PAD.left + 150} y={PAD.top + 12} fill="#38bdf8" fontSize="10" fontFamily="JetBrains Mono, monospace">
              ● C-Complex Fraction
            </text>
            <text x={PAD.left + pw / 2} y={H - 4} textAnchor="middle" fill="#cbd5e1" fontSize="10">
              Proper Semi-major Axis a_p (AU)
            </text>
          </svg>
        </div>

        {/* 2. Orbital-Only vs Fused Taxonomy Comparison */}
        <div className="panel-card">
          <h4 className="panel-title">
            <span>Taxonomy Classification: Orbital-Only vs. Spectral Fusion (5-Fold CV)</span>
            <span className="badge badge-emerald">+39.9% Acc Gain</span>
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {orbiVsSpec
              .filter((r) => String(r.model) === 'XGBoost' || String(r.model) === 'RF')
              .map((r, idx) => {
                const acc = Number(r.acc) * 100;
                const isFused = String(r.features).includes('Spectral');
                return (
                  <div key={idx} style={{ display: 'grid', gridTemplateColumns: '155px 1fr 68px', alignItems: 'center', gap: 8 }}>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                      {String(r.config)}
                    </span>
                    <div style={{ height: 12, background: 'var(--bg-canvas)', borderRadius: 3, overflow: 'hidden', border: '1px solid var(--border-grid)' }}>
                      <div
                        style={{
                          width: `${acc.toFixed(1)}%`,
                          height: '100%',
                          background: isFused ? 'var(--accent-cyan)' : 'var(--accent-amber)',
                        }}
                      />
                    </div>
                    <span className="mono" style={{ fontSize: 11, textAlign: 'right' }}>
                      {acc.toFixed(1)}%
                    </span>
                  </div>
                );
              })}
          </div>
        </div>

        {/* 3. Family Purity & Entropy Rankings */}
        <div className="panel-card" style={{ flex: 1, minHeight: 220, display: 'flex', flexDirection: 'column' }}>
          <h4 className="panel-title">
            <span>18-Family Spectral Purity &amp; Entropy (Click to filter registry)</span>
            {familyFilter > 0 && (
              <button className="btn btn-sm" onClick={() => setFamilyFilter(0)}>
                Clear Filter
              </button>
            )}
          </h4>
          <div style={{ flex: 1, overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Family</th>
                  <th>N</th>
                  <th>Dom (Bus)</th>
                  <th>MG Purity</th>
                  <th>BC Purity</th>
                  <th>BC Entropy</th>
                  <th>Tier</th>
                </tr>
              </thead>
              <tbody>
                {purity.map((p) => (
                  <tr
                    key={p.family_1}
                    onClick={() => setFamilyFilter((prev) => (prev === p.family_1 ? 0 : p.family_1))}
                    style={{
                      background: familyFilter === p.family_1 ? 'rgba(56,189,248,0.14)' : undefined,
                    }}
                  >
                    <td style={{ fontWeight: 500 }}>{p.family_name}</td>
                    <td className="mono">{p.n_members}</td>
                    <td className="mono">{p.bc_dominant}</td>
                    <td className="mono">{(p.mg_purity * 100).toFixed(1)}%</td>
                    <td className="mono" style={{ color: p.bc_purity < 0.6 ? 'var(--accent-amber)' : 'var(--accent-cyan)' }}>
                      {(p.bc_purity * 100).toFixed(1)}%
                    </td>
                    <td className="mono">{p.bc_entropy.toFixed(3)}</td>
                    <td>
                      <span
                        className={`badge ${
                          p.interloper_tier === 0 ? 'badge-emerald' : p.interloper_tier === 1 ? 'badge-crimson' : 'badge-amber'
                        }`}
                      >
                        T{p.interloper_tier}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Right: Candidate Interloper Registry */}
      <div className="canvas-stage">
        <div className="stage-toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldAlert size={16} color="var(--accent-crimson)" />
            <span style={{ fontWeight: 600, fontSize: 14 }}>
              Candidate Interloper Registry ({filteredInterlopers.length})
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className="pill-group">
              <button className={`pill-btn ${!onlyFlagged ? 'active' : ''}`} onClick={() => setOnlyFlagged(false)}>
                All Analyzed ({interlopers.length})
              </button>
              <button className={`pill-btn ${onlyFlagged ? 'active' : ''}`} onClick={() => setOnlyFlagged(true)}>
                Flagged Outliers ({flaggedCount})
              </button>
            </div>
            <div style={{ position: 'relative', width: 190 }}>
              <Search size={12} style={{ position: 'absolute', left: 8, top: 8, color: 'var(--text-muted)' }} />
              <input
                className="ctrl"
                style={{ paddingLeft: 24, height: 28 }}
                placeholder="Search asteroid / family..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="panel-card" style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: 0 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th onClick={() => handleSort('name')}>Asteroid</th>
                <th>Family</th>
                <th>Bus / Complex</th>
                <th onClick={() => handleSort('orbital_distance')}>Orbital Dist</th>
                <th onClick={() => handleSort('spectral_distance')}>Spec Dist</th>
                <th onClick={() => handleSort('lce')}>LCE</th>
                <th onClick={() => handleSort('anomaly_score')}>Anomaly Score</th>
                <th>Classification</th>
              </tr>
            </thead>
            <tbody>
              {filteredInterlopers.map((row) => {
                const isNominal = row.anomaly_class === 'Nominal member';
                const isStrong = row.anomaly_class.includes('Strong') || row.anomaly_class.includes('Spectral interloper');
                return (
                  <tr key={`${row.name}-${row.family_1}`} onClick={() => onSelectAsteroid(row.name)}>
                    <td style={{ fontWeight: 600 }}>{row.name}</td>
                    <td>{row.family_name}</td>
                    <td className="mono">
                      {row.bus} ({row.complex})
                    </td>
                    <td className="mono">{row.orbital_distance.toFixed(3)}</td>
                    <td className="mono">{row.spectral_distance.toFixed(3)}</td>
                    <td className="mono">{row.lce.toFixed(2)}</td>
                    <td
                      className="mono"
                      style={{
                        fontWeight: 600,
                        color: isStrong ? 'var(--accent-crimson)' : !isNominal ? 'var(--accent-amber)' : 'var(--text-primary)',
                      }}
                    >
                      {row.anomaly_score.toFixed(4)}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          isNominal ? 'badge-emerald' : isStrong ? 'badge-crimson' : 'badge-amber'
                        }`}
                      >
                        {row.anomaly_class}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
