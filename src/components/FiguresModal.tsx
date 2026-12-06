import React, { useMemo, useState } from 'react';
import { ExternalLink, X, ZoomIn } from 'lucide-react';
import type { LayerId, PlotManifestItem } from '../types';
import { assetUrl } from '../utils/data';

interface FiguresModalProps {
  open: boolean;
  initialLayer: LayerId;
  manifest: PlotManifestItem[];
  onClose: () => void;
}

const LAYER_LABELS: Record<LayerId | 'all', string> = {
  all: 'All Layers',
  snapshot: '01 · Snapshot',
  dynamics: '02 · Dynamics',
  spectra: '03 · Spectra',
  forensics: '04 · Forensics',
};

export const FiguresModal: React.FC<FiguresModalProps> = ({
  open,
  initialLayer,
  manifest,
  onClose,
}) => {
  const [filterLayer, setFilterLayer] = useState<LayerId | 'all'>(initialLayer);
  const [zoomItem, setZoomItem] = useState<PlotManifestItem | null>(null);

  React.useEffect(() => {
    if (open) {
      setFilterLayer(initialLayer);
      setZoomItem(null);
    }
  }, [open, initialLayer]);

  const filtered = useMemo(() => {
    if (filterLayer === 'all') return manifest;
    return manifest.filter((m) => m.layer === filterLayer);
  }, [manifest, filterLayer]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-window" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <div style={{ fontSize: 15, fontWeight: 600, color: '#e4e4e7' }}>
              Notebook &amp; Repository Figures ({filtered.length})
            </div>
            <div className="mono" style={{ fontSize: 11, color: '#8e8e99', marginTop: 2 }}>
              Original Matplotlib outputs displayed uninverted inside dark obsidian telemetry frames
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className="pill-group">
              {(['all', 'snapshot', 'dynamics', 'spectra', 'forensics'] as const).map((k) => (
                <button
                  key={k}
                  className={`pill-btn ${filterLayer === k ? 'active' : ''}`}
                  onClick={() => setFilterLayer(k)}
                >
                  {LAYER_LABELS[k]}
                </button>
              ))}
            </div>
            <button className="btn btn-sm" onClick={onClose}>
              <X size={14} /> Close
            </button>
          </div>
        </div>

        <div className="figures-grid">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="figure-card"
              onClick={() => setZoomItem(item)}
              title="Click to inspect full resolution"
            >
              <div className="figure-card-img-wrap">
                <img src={assetUrl(item.file)} alt={item.title} loading="lazy" />
              </div>
              <div className="figure-card-meta">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                  <div className="figure-card-title">{item.title}</div>
                  <ZoomIn size={14} className="figure-card-zoom-icon" />
                </div>
                <div className="figure-card-sub">
                  {item.notebookUrl ? (
                    <a
                      href={item.notebookUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="figure-card-nb-link"
                    >
                      {item.notebook}
                    </a>
                  ) : (
                    item.notebook
                  )}{' '}
                  · {item.sourceType === 'saved-plot' ? 'Saved Plot' : 'Notebook Output'}
                </div>
                <a
                  href={item.repoUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="figure-card-repo-link"
                >
                  {item.repoName} <ExternalLink size={11} />
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Fullscreen Lightbox */}
      {zoomItem && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 70, background: 'rgba(0, 0, 0, 0.88)' }}
          onClick={() => setZoomItem(null)}
        >
          <div
            style={{
              background: '#0b0b0e',
              color: '#e4e4e7',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: 8,
              padding: 16,
              maxWidth: '92vw',
              maxHeight: '92vh',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              boxShadow: '0 24px 64px rgba(0, 0, 0, 0.9)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 14, color: '#e4e4e7' }}>{zoomItem.title}</div>
                <div className="mono" style={{ fontSize: 11, color: '#8e8e99' }}>
                  {zoomItem.repoName} / {zoomItem.notebook}
                </div>
              </div>
              <button
                className="btn btn-sm btn-flat"
                onClick={() => setZoomItem(null)}
              >
                <X size={14} /> Close Zoom
              </button>
            </div>
            <div
              style={{
                overflow: 'auto',
                display: 'flex',
                justifyContent: 'center',
                background: '#08080a',
                border: '1px solid rgba(255, 255, 255, 0.05)',
                borderRadius: 6,
                padding: 10,
              }}
            >
              <img
                src={assetUrl(zoomItem.file)}
                alt={zoomItem.title}
                style={{ maxWidth: '100%', maxHeight: '76vh', objectFit: 'contain', filter: 'none' }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
