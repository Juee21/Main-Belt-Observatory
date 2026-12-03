import React from 'react';
import { ArrowUpRight, Compass, Layers, Sparkles, ShieldAlert, X } from 'lucide-react';
import type { LayerId, UnifiedAsteroidDossier } from '../types';
import { popLabel, type ObservatoryStore } from '../utils/data';
import { SpectrumChart } from './SpectrumChart';

interface AsteroidDossierProps {
  dossier: UnifiedAsteroidDossier | null;
  store: ObservatoryStore;
  onClose: () => void;
  onJumpLayer: (layer: LayerId, asteroidKey: string) => void;
}

export const AsteroidDossier: React.FC<AsteroidDossierProps> = ({
  dossier,
  store,
  onClose,
  onJumpLayer,
}) => {
  if (!dossier) return null;

  const { osculating, proper, spectrum, forensics } = dossier;
  const meanObj = spectrum
    ? store.spectraMeans.bus_classes[spectrum.bus] || store.spectraMeans.main_groups[spectrum.mg]
    : undefined;
  const meanLabel = spectrum
    ? store.spectraMeans.bus_classes[spectrum.bus]
      ? `Bus ${spectrum.bus}`
      : `Group ${spectrum.mg}`
    : undefined;

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 16, fontWeight: 600 }}>{dossier.name}</span>
              {dossier.id && <span className="badge badge-cyan">ID #{dossier.id}</span>}
              {forensics && forensics.anomaly_class !== 'Nominal member' && (
                <span className="badge badge-crimson">{forensics.anomaly_class}</span>
              )}
            </div>
            <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
              Unified Cross-Repository Telemetry Dossier
            </div>
          </div>
          <button className="btn btn-sm" onClick={onClose} aria-label="Close dossier">
            <X size={14} /> Close
          </button>
        </div>

        <div className="drawer-body">
          {/* Quick-Jump Layer Bar */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {osculating && (
              <button
                className="btn btn-sm btn-accent"
                onClick={() => onJumpLayer('snapshot', dossier.id || dossier.name)}
              >
                <Compass size={12} /> 01. Snapshot <ArrowUpRight size={12} />
              </button>
            )}
            {proper && (
              <button
                className="btn btn-sm btn-accent"
                onClick={() => onJumpLayer('dynamics', dossier.id || dossier.name)}
              >
                <Layers size={12} /> 02. Dynamics <ArrowUpRight size={12} />
              </button>
            )}
            {spectrum && (
              <button
                className="btn btn-sm btn-amber"
                onClick={() => onJumpLayer('spectra', dossier.name)}
              >
                <Sparkles size={12} /> 03. Spectra <ArrowUpRight size={12} />
              </button>
            )}
            {forensics && (
              <button
                className="btn btn-sm btn-crimson"
                onClick={() => onJumpLayer('forensics', dossier.id || dossier.name)}
              >
                <ShieldAlert size={12} /> 04. Forensics <ArrowUpRight size={12} />
              </button>
            )}
          </div>

          {/* 01. Osculating */}
          <div className="panel-card">
            <h4 className="panel-title">
              <span>01 · Osculating Elements (Repo 1)</span>
              {osculating ? <span className="badge badge-cyan">{osculating.cls}</span> : <span className="badge">Not in sample</span>}
            </h4>
            {osculating ? (
              <div className="stat-grid">
                <div className="stat-box">
                  <div className="stat-label">Semi-major axis (a)</div>
                  <div className="stat-val">{osculating.a.toFixed(4)} AU</div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">Eccentricity (e)</div>
                  <div className="stat-val">{osculating.e.toFixed(4)}</div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">Inclination (i)</div>
                  <div className="stat-val">{osculating.i.toFixed(2)}°</div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">Perihelion / Aphelion</div>
                  <div className="stat-val">{osculating.q.toFixed(3)} / {osculating.Q.toFixed(3)}</div>
                </div>
              </div>
            ) : (
              <div style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>
                Not present in the stratified osculating sample.
              </div>
            )}
          </div>

          {/* 02. Proper Elements & Chaos */}
          <div className="panel-card">
            <h4 className="panel-title">
              <span>02 · AstDyS-2 Proper Elements &amp; Chaos (Repo 2)</span>
              {proper ? (
                <span className={`badge ${proper.fam > 0 ? 'badge-cyan' : proper.pop === 1 ? 'badge-amber' : ''}`}>
                  {proper.fam > 0 ? proper.famName : popLabel(proper.pop)}
                </span>
              ) : (
                <span className="badge">Not in catalog sample</span>
              )}
            </h4>
            {proper ? (
              <div className="stat-grid">
                <div className="stat-box">
                  <div className="stat-label">Proper a_p</div>
                  <div className="stat-val">{proper.a_p.toFixed(5)} AU</div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">Proper e_p / sin i_p</div>
                  <div className="stat-val">{proper.e_p.toFixed(4)} / {proper.sin_i_p.toFixed(4)}</div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">Lyapunov (LCE)</div>
                  <div className="stat-val" style={{ color: proper.lce > 10 ? 'var(--accent-amber)' : 'var(--text-primary)' }}>
                    {proper.lce.toFixed(3)}
                  </div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">RMS(a_p) · HDBSCAN</div>
                  <div className="stat-val">
                    {proper.rms_a.toExponential(2)} · #{proper.hdb}
                  </div>
                </div>
                {proper.fam === 0 && (
                  <div className="stat-box" style={{ gridColumn: '1 / -1' }}>
                    <div className="stat-label">Nearest Family Distance / Resonance</div>
                    <div className="stat-val">
                      d = {proper.dist.toFixed(4)} · rescod = {proper.res}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>
                Not matched in the Main Belt proper element sample (e.g., NEA/TNO/unnumbered).
              </div>
            )}
          </div>

          {/* 03. SMASS-II Spectrum */}
          <div className="panel-card">
            <h4 className="panel-title">
              <span>03 · SMASS-II Reflectance Spectrum (Repo 3)</span>
              {spectrum ? (
                <span className="badge badge-amber">
                  Bus {spectrum.bus} · {spectrum.mg}
                </span>
              ) : (
                <span className="badge">No SMASS-II spectrum</span>
              )}
            </h4>
            {spectrum ? (
              <>
                <SpectrumChart
                  wavelengths={store.spectraCatalog.wavelengths}
                  reflectance={spectrum.refl}
                  label={spectrum.name}
                  mainGroup={spectrum.mg}
                  busClass={spectrum.bus}
                  classMean={meanObj?.mean}
                  classStd={meanObj?.std}
                  classMeanLabel={meanLabel}
                />
                {spectrum.has_fusion && (
                  <div className="stat-grid" style={{ marginTop: 8 }}>
                    <div className="stat-box">
                      <div className="stat-label">Overall Slope</div>
                      <div className="stat-val">{spectrum.slope_overall?.toFixed(4)}</div>
                    </div>
                    <div className="stat-box">
                      <div className="stat-label">0.9 μm Band Depth</div>
                      <div className="stat-val">{spectrum.depth_09um?.toFixed(4)}</div>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>
                This asteroid is outside the 1,339-object SMASS-II spectroscopic survey.
              </div>
            )}
          </div>

          {/* 04. Forensics / Interloper */}
          {forensics && (
            <div className="panel-card" style={{ borderColor: forensics.anomaly_class !== 'Nominal member' ? 'rgba(244,63,94,0.45)' : undefined }}>
              <h4 className="panel-title">
                <span>04 · Fusion Forensics &amp; Interloper Score (Repo 4)</span>
                <span className={`badge ${forensics.anomaly_class === 'Nominal member' ? 'badge-emerald' : 'badge-crimson'}`}>
                  {forensics.anomaly_class}
                </span>
              </h4>
              <div className="stat-grid">
                <div className="stat-box">
                  <div className="stat-label">Anomaly Score</div>
                  <div className="stat-val" style={{ color: forensics.anomaly_score > 1 ? 'var(--accent-crimson)' : 'var(--text-primary)' }}>
                    {forensics.anomaly_score.toFixed(4)}
                  </div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">Spectral / Orbital Dist</div>
                  <div className="stat-val">
                    {forensics.spectral_distance.toFixed(3)} / {forensics.orbital_distance.toFixed(3)}
                  </div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">Complex Mismatch</div>
                  <div className="stat-val">{forensics.complex_mismatch ? 'YES' : 'NO'} ({forensics.complex})</div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">Family / Chaos Score</div>
                  <div className="stat-val">{forensics.family_name} · {forensics.chaos_score.toFixed(3)}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
