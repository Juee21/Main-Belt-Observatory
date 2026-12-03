import React from 'react';
import { ExternalLink, GitBranch, X } from 'lucide-react';
import type { BenchmarksData } from '../types';

interface BenchmarksDrawerProps {
  open: boolean;
  benchmarks: BenchmarksData;
  onClose: () => void;
}

const fmtNum = (v: unknown) => {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'number') return v.toFixed(4);
  return String(v);
};

export const BenchmarksDrawer: React.FC<BenchmarksDrawerProps> = ({
  open,
  benchmarks,
  onClose,
}) => {
  if (!open) return null;

  const repos = Object.values(benchmarks.repositories);

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer-panel wide" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <div style={{ fontSize: 15, fontWeight: 600 }}>
              Verified Model Benchmarks &amp; Source Repositories
            </div>
            <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
              Extracted directly from saved .pkl evaluation dicts and executed .ipynb cell outputs
            </div>
          </div>
          <button className="btn btn-sm" onClick={onClose}>
            <X size={14} /> Close
          </button>
        </div>

        <div className="drawer-body">
          {/* Repo Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
            {repos.map((r) => (
              <a
                key={r.id}
                href={r.url}
                target="_blank"
                rel="noreferrer"
                className="panel-card"
                style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontWeight: 600, color: 'var(--accent-cyan)', fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <GitBranch size={13} /> {r.name}
                  </span>
                  <ExternalLink size={13} color="var(--text-muted)" />
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4 }}>{r.subtitle}</div>
              </a>
            ))}
          </div>

          {/* 1. Proper Clustering */}
          <div className="panel-card">
            <h4 className="panel-title">
              <span>Repo 2 · Proper Elements Unsupervised Clustering (1,038,241 Asteroids)</span>
              <a href={benchmarks.repositories.repo2.url} target="_blank" rel="noreferrer" className="badge badge-cyan" style={{ textDecoration: 'none' }}>
                05a–05d Notebooks <ExternalLink size={10} style={{ marginLeft: 4 }} />
              </a>
            </h4>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Method</th>
                  <th>Features</th>
                  <th>ARI</th>
                  <th>NMI</th>
                  <th>Clusters</th>
                  <th>Notebook</th>
                </tr>
              </thead>
              <tbody>
                {benchmarks.proper_clustering.map((r, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: 600 }}>{String(r.method)}</td>
                    <td>{String(r.features)}</td>
                    <td className="mono">{fmtNum(r.ari)}</td>
                    <td className="mono">{fmtNum(r.nmi)}</td>
                    <td className="mono">{String(r.clusters)}</td>
                    <td className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      {r.notebookUrl ? (
                        <a href={String(r.notebookUrl)} target="_blank" rel="noreferrer" style={{ color: 'var(--accent-cyan)', textDecoration: 'none' }}>
                          {String(r.notebook)}
                        </a>
                      ) : (
                        String(r.notebook)
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 2. Binary Family vs Background */}
          <div className="panel-card">
            <h4 className="panel-title">
              <span>Repo 2 · Binary Classification (Family vs. Background)</span>
              <span className="badge">06_1–06_3</span>
            </h4>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Features</th>
                  <th>F1</th>
                  <th>ROC-AUC</th>
                  <th>Accuracy</th>
                  <th>Notebook</th>
                </tr>
              </thead>
              <tbody>
                {benchmarks.proper_binary.map((r, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: 600 }}>{String(r.model)}</td>
                    <td>{String(r.features)}</td>
                    <td className="mono">{fmtNum(r.f1)}</td>
                    <td className="mono">{fmtNum(r.auc)}</td>
                    <td className="mono">{fmtNum(r.acc)}</td>
                    <td className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      {r.notebookUrl ? (
                        <a href={String(r.notebookUrl)} target="_blank" rel="noreferrer" style={{ color: 'var(--accent-cyan)', textDecoration: 'none' }}>
                          {String(r.notebook)}
                        </a>
                      ) : (
                        String(r.notebook)
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 3. Multiclass Family */}
          <div className="panel-card">
            <h4 className="panel-title">
              <span>Repo 2 · Multiclass Family Classification (98 &amp; 99 Classes)</span>
              <span className="badge">07_1–09</span>
            </h4>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Classes</th>
                  <th>Features</th>
                  <th>Accuracy</th>
                  <th>F1 Macro</th>
                  <th>Notebook</th>
                </tr>
              </thead>
              <tbody>
                {benchmarks.proper_multiclass.map((r, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: 600 }}>{String(r.model)}</td>
                    <td className="mono">{String(r.classes)}</td>
                    <td>{String(r.features)}</td>
                    <td className="mono">{fmtNum(r.acc)}</td>
                    <td className="mono">{fmtNum(r.f1_macro)}</td>
                    <td className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      {r.notebookUrl ? (
                        <a href={String(r.notebookUrl)} target="_blank" rel="noreferrer" style={{ color: 'var(--accent-cyan)', textDecoration: 'none' }}>
                          {String(r.notebook)}
                        </a>
                      ) : (
                        String(r.notebook)
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 4. SMASS-II Spectra */}
          <div className="panel-card">
            <h4 className="panel-title">
              <span>Repo 3 · SMASS-II Spectral Classification &amp; Latent Clustering</span>
              <a href={benchmarks.repositories.repo3.url} target="_blank" rel="noreferrer" className="badge badge-amber" style={{ textDecoration: 'none' }}>
                05–17 Notebooks <ExternalLink size={10} style={{ marginLeft: 4 }} />
              </a>
            </h4>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Task</th>
                  <th>Accuracy</th>
                  <th>F1</th>
                  <th>ARI / NMI</th>
                  <th>Notebook</th>
                </tr>
              </thead>
              <tbody>
                {benchmarks.spectra_models.map((r, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: 600 }}>{String(r.model)}</td>
                    <td>{String(r.task)}</td>
                    <td className="mono">{r.acc !== null && r.acc !== undefined ? Number(r.acc).toFixed(3) : '—'}</td>
                    <td className="mono">{r.f1 !== null && r.f1 !== undefined ? Number(r.f1).toFixed(3) : '—'}</td>
                    <td className="mono">
                      {r.ari !== undefined ? `${Number(r.ari).toFixed(3)} / ${Number(r.nmi).toFixed(3)}` : '—'}
                    </td>
                    <td className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      {r.notebookUrl ? (
                        <a href={String(r.notebookUrl)} target="_blank" rel="noreferrer" style={{ color: 'var(--accent-cyan)', textDecoration: 'none' }}>
                          {String(r.notebook)}
                        </a>
                      ) : (
                        String(r.notebook)
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 5. Fusion Taxonomy */}
          <div className="panel-card">
            <h4 className="panel-title">
              <span>Repo 4 · Taxonomy Prediction: Orbital-Only vs. Spectral Fusion</span>
              <a href={benchmarks.repositories.repo4.url} target="_blank" rel="noreferrer" className="badge badge-crimson" style={{ textDecoration: 'none' }}>
                11 &amp; 12 Notebooks <ExternalLink size={10} style={{ marginLeft: 4 }} />
              </a>
            </h4>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Config</th>
                  <th>Model</th>
                  <th>Accuracy</th>
                  <th>F1 Macro</th>
                  <th>F1 Weighted</th>
                  <th>Notebook</th>
                </tr>
              </thead>
              <tbody>
                {[...benchmarks.fusion_taxonomy_orbi_spec, ...benchmarks.fusion_taxonomy_orbital_only.slice(0, 4)].map((r, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: 600 }}>{String(r.config)}</td>
                    <td>{String(r.model)}</td>
                    <td className="mono">{fmtNum(r.acc)}</td>
                    <td className="mono">{fmtNum(r.f1_macro)}</td>
                    <td className="mono">{fmtNum(r.f1_weighted)}</td>
                    <td className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      {r.notebookUrl ? (
                        <a href={String(r.notebookUrl)} target="_blank" rel="noreferrer" style={{ color: 'var(--accent-cyan)', textDecoration: 'none' }}>
                          {String(r.notebook)}
                        </a>
                      ) : (
                        String(r.notebook)
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 6. Osculating Classification */}
          <div className="panel-card">
            <h4 className="panel-title">
              <span>Repo 1 · Osculating Population Classifiers (875,130 Asteroids)</span>
              <a href={benchmarks.repositories.repo1.url} target="_blank" rel="noreferrer" className="badge badge-cyan" style={{ textDecoration: 'none' }}>
                1.1–1.4 Notebooks <ExternalLink size={10} style={{ marginLeft: 4 }} />
              </a>
            </h4>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Model / Task</th>
                  <th>Accuracy</th>
                  <th>F1 Weighted</th>
                  <th>F1 Macro</th>
                  <th>Notebook</th>
                </tr>
              </thead>
              <tbody>
                {benchmarks.osculating_classification.map((r, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: 600 }}>{String(r.task)}</td>
                    <td className="mono">{fmtNum(r.accuracy)}</td>
                    <td className="mono">{fmtNum(r.f1_weighted)}</td>
                    <td className="mono">{fmtNum(r.f1_macro)}</td>
                    <td className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      {r.notebookUrl ? (
                        <a href={String(r.notebookUrl)} target="_blank" rel="noreferrer" style={{ color: 'var(--accent-cyan)', textDecoration: 'none' }}>
                          {String(r.notebook)}
                        </a>
                      ) : (
                        String(r.notebook)
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
