import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, Image, Search } from 'lucide-react';
import { AsteroidDossier } from './components/AsteroidDossier';
import { BenchmarksDrawer } from './components/BenchmarksDrawer';
import { FiguresModal } from './components/FiguresModal';
import { DynamicsLayer } from './layers/DynamicsLayer';
import { ForensicsLayer } from './layers/ForensicsLayer';
import { SnapshotLayer } from './layers/SnapshotLayer';
import { SpectraLayer } from './layers/SpectraLayer';
import type { LayerId, UnifiedAsteroidDossier } from './types';
import { buildDossier, loadObservatoryStore, type ObservatoryStore } from './utils/data';

const LAYERS: Array<{ id: LayerId; num: string; label: string }> = [
  { id: 'snapshot', num: '01', label: 'Snapshot' },
  { id: 'dynamics', num: '02', label: 'Dynamics' },
  { id: 'spectra', num: '03', label: 'Spectra' },
  { id: 'forensics', num: '04', label: 'Forensics' },
];

export const App: React.FC = () => {
  const [store, setStore] = useState<ObservatoryStore | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeLayer, setActiveLayer] = useState<LayerId>('dynamics');

  const [dossier, setDossier] = useState<UnifiedAsteroidDossier | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [figuresOpen, setFiguresOpen] = useState(false);
  const [benchmarksOpen, setBenchmarksOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  useEffect(() => {
    loadObservatoryStore()
      .then(setStore)
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  const searchResults = useMemo(() => {
    if (!store) return [];
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 1) return [];
    const hits: Array<{ key: string; label: string; tag: string }> = [];
    const seen = new Set<string>();

    for (const s of store.spectraCatalog.records) {
      if (s.name.toLowerCase().includes(q) || s.id === q) {
        const key = s.id || s.name;
        if (!seen.has(key)) {
          seen.add(key);
          hits.push({ key, label: s.name, tag: `SMASS ${s.bus}` });
        }
      }
      if (hits.length >= 8) break;
    }

    if (hits.length < 12) {
      const p = store.properSample;
      for (let i = 0; i < p.count; i++) {
        const nm = p.name[i] || `Asteroid ${p.id[i]}`;
        if (p.id[i] === q || nm.toLowerCase().includes(q)) {
          if (!seen.has(p.id[i])) {
            seen.add(p.id[i]);
            hits.push({
              key: p.id[i],
              label: nm,
              tag: p.fam[i] > 0 ? store.familyMap.get(p.fam[i])?.name ?? `Fam ${p.fam[i]}` : 'Proper',
            });
          }
        }
        if (hits.length >= 14) break;
      }
    }
    return hits;
  }, [store, searchQuery]);

  const handleSelectAsteroid = (idOrName: string) => {
    if (!store) return;
    const d = buildDossier(store, idOrName);
    if (d) {
      setDossier(d);
      setSelectedId(d.id || d.name);
    }
  };

  const handleJumpLayer = (layer: LayerId, key: string) => {
    setActiveLayer(layer);
    setSelectedId(key);
    setDossier(null);
  };

  if (error) {
    return (
      <div className="app-shell blueprint-bg" style={{ display: 'grid', placeItems: 'center' }}>
        <div className="panel-card" style={{ maxWidth: 480, borderColor: 'var(--accent-crimson)' }}>
          <h3 className="panel-title" style={{ color: 'var(--accent-crimson)' }}>Data Load Error</h3>
          <p className="mono" style={{ fontSize: 12 }}>{error}</p>
        </div>
      </div>
    );
  }

  if (!store) {
    return (
      <div className="app-shell blueprint-bg" style={{ display: 'grid', placeItems: 'center' }}>
        <div className="panel-card" style={{ width: 360, textAlign: 'center' }}>
          <div className="brand-mark" style={{ margin: '0 auto 10px' }}>MB</div>
          <div style={{ fontWeight: 600, fontSize: 14 }}>Loading Main Belt Observatory</div>
          <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
            Ingesting 1.038M proper grid, 875k osculating grid &amp; 1,339 SMASS-II spectra...
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell blueprint-bg">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">MB</div>
          <div>
            <div className="brand-title">Main Belt Observatory</div>
            <div className="brand-sub">4-Repo Asteroid ML Telemetry</div>
          </div>
        </div>

        <nav className="layer-tabs" aria-label="Observatory Layers">
          {LAYERS.map((l) => (
            <button
              key={l.id}
              className={`layer-tab ${activeLayer === l.id ? 'active' : ''}`}
              onClick={() => setActiveLayer(l.id)}
            >
              <span className="layer-num">{l.num}.</span>
              <span>{l.label}</span>
            </button>
          ))}
        </nav>

        <div className="topbar-actions">
          <div className="search-wrap">
            <Search size={13} style={{ position: 'absolute', left: 9, top: 8.5, color: 'var(--text-muted)' }} />
            <input
              className="search-input"
              placeholder="Find asteroid (e.g. 4 Vesta)..."
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchFocused && searchResults.length > 0 && (
              <div className="search-dropdown">
                {searchResults.map((hit) => (
                  <button
                    key={hit.key}
                    className="search-item"
                    onMouseDown={() => {
                      handleSelectAsteroid(hit.key);
                      setSearchQuery('');
                    }}
                  >
                    <span>{hit.label}</span>
                    <span className="badge badge-cyan">{hit.tag}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button className="btn" onClick={() => setFiguresOpen(true)}>
            <Image size={13} /> Notebook Figures
          </button>

          <button className="btn btn-accent" onClick={() => setBenchmarksOpen(true)}>
            <BarChart3 size={13} /> Benchmarks &amp; Repos
          </button>
        </div>
      </header>

      <main className="workspace-body">
        {activeLayer === 'snapshot' && (
          <SnapshotLayer
            store={store}
            selectedId={selectedId}
            onSelectAsteroid={handleSelectAsteroid}
            onOpenFigures={() => setFiguresOpen(true)}
          />
        )}
        {activeLayer === 'dynamics' && (
          <DynamicsLayer
            store={store}
            selectedId={selectedId}
            onSelectAsteroid={handleSelectAsteroid}
            onOpenFigures={() => setFiguresOpen(true)}
          />
        )}
        {activeLayer === 'spectra' && (
          <SpectraLayer
            store={store}
            selectedKey={selectedId}
            onSelectAsteroid={handleSelectAsteroid}
            onOpenFigures={() => setFiguresOpen(true)}
          />
        )}
        {activeLayer === 'forensics' && (
          <ForensicsLayer
            store={store}
            onSelectAsteroid={handleSelectAsteroid}
            onOpenFigures={() => setFiguresOpen(true)}
          />
        )}
      </main>

      <AsteroidDossier
        dossier={dossier}
        store={store}
        onClose={() => setDossier(null)}
        onJumpLayer={handleJumpLayer}
      />

      <FiguresModal
        open={figuresOpen}
        initialLayer={activeLayer}
        manifest={store.plotsManifest}
        onClose={() => setFiguresOpen(false)}
      />

      <BenchmarksDrawer
        open={benchmarksOpen}
        benchmarks={store.benchmarks}
        onClose={() => setBenchmarksOpen(false)}
      />
    </div>
  );
};

export default App;
