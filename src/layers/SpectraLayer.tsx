import React, { useMemo, useState } from 'react';
import { ExternalLink, RotateCcw, Search } from 'lucide-react';
import { CanvasScatter, type ScatterPoint } from '../components/CanvasScatter';
import { SpectrumChart } from '../components/SpectrumChart';
import type { SpectrumRecord } from '../types';
import { MAIN_GROUP_COLORS, type ObservatoryStore } from '../utils/data';

interface SpectraLayerProps {
  store: ObservatoryStore;
  selectedKey: string | null;
  onSelectAsteroid: (idOrName: string) => void;
  onOpenFigures: () => void;
}

type FeaturePlane = 'slope_depth09' | 'vis_nir' | 'curv_ratio';

export const SpectraLayer: React.FC<SpectraLayerProps> = ({
  store,
  selectedKey,
  onSelectAsteroid,
  onOpenFigures,
}) => {
  const [plane, setPlane] = useState<FeaturePlane>('slope_depth09');
  const [groupFilter, setGroupFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [resetSignal, setResetSignal] = useState(0);
  const [activeSpec, setActiveSpec] = useState<SpectrumRecord>(() => {
    return store.spectraByName.get('4 Vesta') || store.spectraCatalog.records[0];
  });

  // Sync if selected externally via Dossier / Search
  React.useEffect(() => {
    if (!selectedKey) return;
    const match =
      store.spectraByName.get(selectedKey) ||
      store.spectraByName.get(selectedKey.toLowerCase()) ||
      store.spectraById.get(selectedKey);
    if (match) setActiveSpec(match);
  }, [selectedKey, store]);

  const filteredList = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return store.spectraCatalog.records.filter((r) => {
      if (groupFilter !== 'ALL' && r.mg !== groupFilter) return false;
      if (q && !r.name.toLowerCase().includes(q) && !r.bus.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [store, groupFilter, searchTerm]);

  const fusionTotal = useMemo(
    () => store.spectraCatalog.records.filter((r) => r.has_fusion).length,
    [store]
  );

  const { points, xLabel, yLabel, xRange, yRange } = useMemo(() => {
    const pts: ScatterPoint[] = [];
    for (const r of filteredList) {
      if (!r.has_fusion) continue;
      let x = 0;
      let y = 0;
      if (plane === 'slope_depth09') {
        x = r.slope_overall ?? 0;
        y = r.depth_09um ?? 0;
      } else if (plane === 'vis_nir') {
        x = r.slope_vis ?? 0;
        y = r.slope_nir ?? 0;
      } else {
        x = r.curvature ?? 0;
        y = r.ratio_nir_vis ?? 1;
      }
      pts.push({
        x,
        y,
        color: MAIN_GROUP_COLORS[r.mg] || '#94a3b8',
        size: r.name === activeSpec.name ? 4.5 : 2.6,
        id: r.name,
        label: r.name,
        sublabel: `Bus ${r.bus} (${r.mg}) · ${r.complex ?? ''}`,
      });
    }

    if (plane === 'slope_depth09') {
      return {
        points: pts,
        xLabel: 'Overall Spectral Slope (unified_df)',
        yLabel: '0.9 μm Absorption Band Depth',
        xRange: [-0.6, 1.8] as [number, number],
        yRange: [-0.12, 0.36] as [number, number],
      };
    }
    if (plane === 'vis_nir') {
      return {
        points: pts,
        xLabel: 'Visible Slope (0.44–0.70 μm)',
        yLabel: 'NIR Slope (0.70–0.92 μm)',
        xRange: [-0.8, 2.4] as [number, number],
        yRange: [-1.5, 1.8] as [number, number],
      };
    }
    return {
      points: pts,
      xLabel: 'Spectral Curvature',
      yLabel: 'NIR / VIS Reflectance Ratio',
      xRange: [-1.0, 1.0] as [number, number],
      yRange: [0.65, 1.45] as [number, number],
    };
  }, [filteredList, plane, activeSpec.name]);

  const meanObj =
    store.spectraMeans.bus_classes[activeSpec.bus] ||
    store.spectraMeans.main_groups[activeSpec.mg];
  const meanLabel = store.spectraMeans.bus_classes[activeSpec.bus]
    ? `Bus ${activeSpec.bus}`
    : `Group ${activeSpec.mg}`;

  return (
    <div className="layer-main split-equal" style={{ overflow: 'hidden' }}>
      {/* Left: Spectral Feature Space + Catalog */}
      <div className="canvas-stage" style={{ borderRight: '1px solid var(--border-subtle)' }}>
        <div className="stage-toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span className="badge badge-amber">Repo 3 · SMASS-II ({store.spectraCatalog.count})</span>
            <div className="pill-group">
              <button
                className={`pill-btn ${plane === 'slope_depth09' ? 'active' : ''}`}
                onClick={() => setPlane('slope_depth09')}
              >
                Slope vs 0.9μm
              </button>
              <button
                className={`pill-btn ${plane === 'vis_nir' ? 'active' : ''}`}
                onClick={() => setPlane('vis_nir')}
              >
                VIS vs NIR Slope
              </button>
              <button
                className={`pill-btn ${plane === 'curv_ratio' ? 'active' : ''}`}
                onClick={() => setPlane('curv_ratio')}
              >
                Curv vs Ratio
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div className="pill-group">
              {(['ALL', 'S', 'C', 'X', 'Other'] as const).map((g) => (
                <button
                  key={g}
                  className={`pill-btn ${groupFilter === g ? 'active' : ''}`}
                  onClick={() => setGroupFilter(g)}
                >
                  {g}
                </button>
              ))}
            </div>
            <button className="btn btn-sm btn-flat" onClick={() => setResetSignal((n) => n + 1)} title="Reset feature space zoom">
              <RotateCcw size={12} />
            </button>
          </div>
        </div>

        <div style={{ flex: 1, minHeight: 240, display: 'flex', flexDirection: 'column' }}>
          <CanvasScatter
            points={points}
            xLabel={xLabel}
            yLabel={yLabel}
            defaultXRange={xRange}
            defaultYRange={yRange}
            selectedId={activeSpec.name}
            onSelectPoint={(pt) => {
              const rec = store.spectraByName.get(pt.id);
              if (rec) setActiveSpec(rec);
            }}
            hudNote={`${points.length} crossmatched spectra plotted (${fusionTotal.toLocaleString()} w/ unified_df features)`}
            resetSignal={resetSignal}
          />
        </div>

        {/* Filterable 1,339-asteroid directory */}
        <div className="panel-card" style={{ height: 195, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span className="panel-title" style={{ margin: 0 }}>
              SMASS-II Directory ({filteredList.length} / {store.spectraCatalog.count})
            </span>
            <div style={{ position: 'relative', width: 210 }}>
              <Search size={12} style={{ position: 'absolute', left: 8, top: 7, color: 'var(--text-muted)' }} />
              <input
                className="ctrl"
                style={{ paddingLeft: 24, height: 26 }}
                placeholder="Filter name or Bus class..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
          <div style={{ flex: 1, overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Asteroid</th>
                  <th>Bus</th>
                  <th>Group</th>
                  <th>Slope</th>
                  <th>0.9μm</th>
                </tr>
              </thead>
              <tbody>
                {filteredList.slice(0, 180).map((r) => (
                  <tr
                    key={r.name}
                    onClick={() => setActiveSpec(r)}
                    style={{
                      background: r.name === activeSpec.name ? 'rgba(96, 165, 250, 0.14)' : undefined,
                    }}
                  >
                    <td style={{ fontWeight: r.name === activeSpec.name ? 600 : 400 }}>{r.name}</td>
                    <td className="mono">{r.bus}</td>
                    <td>
                      <span
                        className="badge"
                        style={{
                          color: MAIN_GROUP_COLORS[r.mg],
                          borderColor: `${MAIN_GROUP_COLORS[r.mg]}55`,
                        }}
                      >
                        {r.mg}
                      </span>
                    </td>
                    <td className="mono">{r.slope_overall !== undefined ? r.slope_overall.toFixed(3) : '—'}</td>
                    <td className="mono">{r.depth_09um !== undefined ? r.depth_09um.toFixed(3) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Right: Spectrum Curve Viewer + Telemetry */}
      <div className="canvas-stage" style={{ overflowY: 'auto' }}>
        <div className="stage-toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 15, fontWeight: 600 }}>{activeSpec.name}</span>
            <span className="badge badge-amber">Bus {activeSpec.bus}</span>
            <span className="badge">{activeSpec.mg} Group</span>
            {activeSpec.anomaly_class && activeSpec.anomaly_class !== 'Nominal member' && (
              <span className="badge badge-crimson">{activeSpec.anomaly_class}</span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn btn-sm btn-accent" onClick={() => onSelectAsteroid(activeSpec.name)}>
              Open Dossier <ExternalLink size={12} />
            </button>
          </div>
        </div>

        <div className="panel-card">
          <SpectrumChart
            wavelengths={store.spectraCatalog.wavelengths}
            reflectance={activeSpec.refl}
            label={activeSpec.name}
            mainGroup={activeSpec.mg}
            busClass={activeSpec.bus}
            classMean={meanObj?.mean}
            classStd={meanObj?.std}
            classMeanLabel={meanLabel}
          />
        </div>

        <div className="panel-card">
          <h4 className="panel-title">
            <span>Spectral &amp; Crossmatched Telemetry</span>
            <span className="badge">{activeSpec.has_fusion ? 'Matched in unified_df' : 'SMASS-II Only'}</span>
          </h4>
          {activeSpec.has_fusion ? (
            <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
              <div className="stat-box">
                <div className="stat-label">Overall Slope</div>
                <div className="stat-val">{activeSpec.slope_overall?.toFixed(4) ?? '—'}</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">0.7 μm Depth</div>
                <div className="stat-val">{activeSpec.depth_07um?.toFixed(4) ?? '—'}</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">0.9 μm Depth</div>
                <div className="stat-val">{activeSpec.depth_09um?.toFixed(4) ?? '—'}</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">NIR / VIS Ratio</div>
                <div className="stat-val">{activeSpec.ratio_nir_vis?.toFixed(4) ?? '—'}</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">Proper a_p</div>
                <div className="stat-val">{activeSpec.a_p?.toFixed(4) ?? '—'} AU</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">Proper e_p</div>
                <div className="stat-val">{activeSpec.e_p?.toFixed(4) ?? '—'}</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">LCE Chaos</div>
                <div className="stat-val">{activeSpec.lce?.toFixed(3) ?? '—'}</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">AstDyS Family</div>
                <div className="stat-val" style={{ fontSize: 11.5 }}>
                  {activeSpec.fam && activeSpec.fam > 0
                    ? store.familyMap.get(activeSpec.fam)?.name ?? `Fam ${activeSpec.fam}`
                    : 'Background'}
                </div>
              </div>
            </div>
          ) : (
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
              Full 49-channel SMASS-II reflectance curve (0.44–0.92 μm) loaded from `asteroids.pkl`. This body lies outside the Main Belt AstDyS-2 proper element crossmatch (`unified_df.pkl`).
            </div>
          )}
        </div>

        <div className="panel-card" style={{ borderColor: 'rgba(148,163,184,0.2)' }}>
          <h4 className="panel-title">
            <span>AEC-Net Autoencoder &amp; Latent UMAP Note</span>
            <span className="badge">No .pkl saved in Repo 3</span>
          </h4>
          <p style={{ margin: 0, fontSize: 11.5, color: 'var(--text-secondary)' }}>
            Repo 3 trained SPEC-ANN (1D ConvNet, F1 = 0.985) and AEC-Net (Autoencoder latent space, ARI = 0.473) without serializing per-asteroid reconstructed curves or UMAP coordinates to `.pkl`. Open{' '}
            <button
              onClick={onOpenFigures}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                color: 'var(--accent-cyan)',
                textDecoration: 'underline',
                cursor: 'pointer',
                fontSize: 11.5,
              }}
            >
              Notebook Figures
            </button>{' '}
            to inspect the original Autoencoder reconstruction, latent space, and UMAP plots.
          </p>
        </div>
      </div>
    </div>
  );
};
