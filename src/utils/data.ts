import type {
  BenchmarksData,
  FamilyMeta,
  ForensicsData,
  OsculatingCluster,
  OsculatingGridData,
  OsculatingSampleCol,
  PlotManifestItem,
  ProperGridData,
  ProperSampleCol,
  SpectraCatalogData,
  SpectraClassMeansData,
  SpectrumRecord,
  UnifiedAsteroidDossier,
} from '../types';

const cache = new Map<string, Promise<unknown>>();

export function assetUrl(relPath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  const cleanRel = relPath.startsWith('/') ? relPath.slice(1) : relPath;
  return `${cleanBase}${cleanRel}`;
}

export function fetchJson<T>(relPath: string): Promise<T> {
  if (!cache.has(relPath)) {
    const p = fetch(assetUrl(relPath)).then((res) => {
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} loading ${relPath}`);
      }
      return res.json() as Promise<T>;
    });
    cache.set(relPath, p);
  }
  return cache.get(relPath) as Promise<T>;
}

export interface ObservatoryStore {
  families: FamilyMeta[];
  familyMap: Map<number, FamilyMeta>;
  properGrid: ProperGridData;
  properSample: ProperSampleCol;
  properIdxById: Map<string, number>;
  osculatingGrid: OsculatingGridData;
  osculatingSample: OsculatingSampleCol;
  osculatingIdxById: Map<string, number>;
  osculatingClusters: OsculatingCluster[];
  spectraCatalog: SpectraCatalogData;
  spectraMeans: SpectraClassMeansData;
  spectraById: Map<string, SpectrumRecord>;
  spectraByName: Map<string, SpectrumRecord>;
  forensics: ForensicsData;
  interloperById: Map<string, ForensicsData['interlopers'][number]>;
  benchmarks: BenchmarksData;
  plotsManifest: PlotManifestItem[];
}

export const KIRKWOOD_GAPS = [
  { label: '4:1', a: 2.065, desc: 'Inner boundary (4:1 JMMR)' },
  { label: '3:1', a: 2.501, desc: 'Inner / Middle Belt divider (3:1 JMMR)' },
  { label: '5:2', a: 2.825, desc: 'Middle / Outer Belt divider (5:2 JMMR)' },
  { label: '7:3', a: 2.958, desc: 'Koronis / Eos gap (7:3 JMMR)' },
  { label: '2:1', a: 3.279, desc: 'Hecuba gap (2:1 JMMR)' },
];

export const MAIN_GROUP_COLORS: Record<string, string> = {
  S: '#f59e0b',
  C: '#38bdf8',
  X: '#a78bfa',
  Other: '#fb7185',
};

export const OSC_CLASS_COLORS: Record<string, string> = {
  MBA: '#38bdf8',
  IMB: '#22d3ee',
  OMB: '#818cf8',
  TJN: '#a78bfa',
  MCA: '#fb923c',
  NEA: '#f43f5e',
  TNO: '#34d399',
  CEN: '#facc15',
};

export function popLabel(pop: number): string {
  switch (pop) {
    case 0:
      return 'Family Member';
    case 1:
      return 'Halo Candidate (dist < 0.1)';
    case 2:
      return 'Intermediate Background';
    case 3:
      return 'Likely Primordial (dist > 0.5)';
    default:
      return 'Background';
  }
}

const PROV_RE = /^\s*((?:18|19|20)\d{2})\s*([A-Z]{2}\d*)\s*$/;

export function normalizeAsteroidId(raw: string): string {
  const s = raw.trim();
  const m = s.match(PROV_RE);
  if (m) return `${m[1]}${m[2]}`;
  if (/^\d+$/.test(s)) return s;
  const m2 = s.match(/^(\d+)\s+(.+)$/);
  if (m2) return m2[1];
  return s;
}

export function buildDossier(
  store: ObservatoryStore,
  queryIdOrName: string
): UnifiedAsteroidDossier | null {
  const q = queryIdOrName.trim();
  if (!q) return null;

  const normId = normalizeAsteroidId(q);

  const pIdx = store.properIdxById.get(normId) ?? store.properIdxById.get(q);
  const oIdx = store.osculatingIdxById.get(normId) ?? store.osculatingIdxById.get(q);
  const spec =
    store.spectraById.get(normId) ??
    store.spectraByName.get(q) ??
    store.spectraByName.get(q.toLowerCase());
  const inter = store.interloperById.get(normId);

  if (pIdx === undefined && oIdx === undefined && !spec && !inter) {
    return null;
  }

  const propName = pIdx !== undefined ? store.properSample.name[pIdx] : '';
  const oscName = oIdx !== undefined ? store.osculatingSample.name[oIdx] : '';
  const resolvedName = spec?.name || inter?.name || oscName || propName || `Asteroid ${normId}`;
  const resolvedId =
    (pIdx !== undefined ? store.properSample.id[pIdx] : '') ||
    (oIdx !== undefined ? store.osculatingSample.id[oIdx] : '') ||
    spec?.id ||
    inter?.id ||
    normId;

  const dossier: UnifiedAsteroidDossier = {
    key: resolvedId || resolvedName,
    name: resolvedName,
    id: resolvedId,
  };

  if (oIdx !== undefined) {
    const o = store.osculatingSample;
    dossier.osculating = {
      a: o.a[oIdx],
      e: o.e[oIdx],
      i: o.i[oIdx],
      q: o.q[oIdx],
      Q: o.Q[oIdx],
      H: o.H[oIdx],
      cls: o.cls[oIdx],
      hdb: o.hdb[oIdx],
    };
  }

  if (pIdx !== undefined) {
    const p = store.properSample;
    const fam = p.fam[pIdx];
    const fmeta = store.familyMap.get(fam);
    dossier.proper = {
      a_p: p.a_p[pIdx],
      e_p: p.e_p[pIdx],
      sin_i_p: p.sin_i_p[pIdx],
      i_p_deg: p.i_p_deg[pIdx],
      H: p.H[pIdx],
      lce: p.lce[pIdx],
      rms_a: p.rms_a[pIdx],
      fam,
      famName: fam === 0 ? 'Background' : fmeta?.name ?? `Family ${fam}`,
      pop: p.pop[pIdx],
      dist: p.dist[pIdx],
      hdb: p.hdb[pIdx],
      res: p.res[pIdx],
    };
  } else if (spec?.has_fusion && spec.a_p !== undefined) {
    const fam = spec.fam ?? 0;
    const fmeta = store.familyMap.get(fam);
    dossier.proper = {
      a_p: spec.a_p,
      e_p: spec.e_p ?? 0,
      sin_i_p: spec.sin_i_p ?? 0,
      i_p_deg: Number(((Math.asin(Math.min(1, Math.max(-1, spec.sin_i_p ?? 0))) * 180) / Math.PI).toFixed(3)),
      H: null,
      lce: spec.lce ?? 0,
      rms_a: spec.rms_a ?? 0,
      fam,
      famName: fam === 0 ? 'Background' : fmeta?.name ?? `Family ${fam}`,
      pop: fam === 0 ? 2 : 0,
      dist: 0,
      hdb: -1,
      res: '0',
    };
  }

  if (spec) dossier.spectrum = spec;
  if (inter) dossier.forensics = inter;

  return dossier;
}

let storePromise: Promise<ObservatoryStore> | null = null;

export function loadObservatoryStore(): Promise<ObservatoryStore> {
  if (!storePromise) {
    storePromise = Promise.all([
      fetchJson<FamilyMeta[]>('data/families_meta.json'),
      fetchJson<ProperGridData>('data/proper_grid.json'),
      fetchJson<ProperSampleCol>('data/proper_sample.json'),
      fetchJson<OsculatingGridData>('data/osculating_grid.json'),
      fetchJson<OsculatingSampleCol>('data/osculating_sample.json'),
      fetchJson<OsculatingCluster[]>('data/osculating_clusters.json'),
      fetchJson<SpectraCatalogData>('data/spectra_catalog.json'),
      fetchJson<SpectraClassMeansData>('data/spectra_class_means.json'),
      fetchJson<ForensicsData>('data/forensics.json'),
      fetchJson<BenchmarksData>('data/benchmarks.json'),
      fetchJson<PlotManifestItem[]>('data/plots_manifest.json'),
    ]).then(
      ([
        families,
        properGrid,
        properSample,
        osculatingGrid,
        osculatingSample,
        osculatingClusters,
        spectraCatalog,
        spectraMeans,
        forensics,
        benchmarks,
        plotsManifest,
      ]) => {
        const familyMap = new Map<number, FamilyMeta>();
        for (const f of families) familyMap.set(f.id, f);

        const properIdxById = new Map<string, number>();
        for (let i = 0; i < properSample.count; i++) {
          properIdxById.set(properSample.id[i], i);
        }

        const osculatingIdxById = new Map<string, number>();
        for (let i = 0; i < osculatingSample.count; i++) {
          const oid = osculatingSample.id[i] || osculatingSample.name[i];
          if (oid) osculatingIdxById.set(oid, i);
        }

        const spectraById = new Map<string, SpectrumRecord>();
        const spectraByName = new Map<string, SpectrumRecord>();
        for (const s of spectraCatalog.records) {
          if (s.id) spectraById.set(s.id, s);
          spectraByName.set(s.name, s);
          spectraByName.set(s.name.toLowerCase(), s);
        }

        const interloperById = new Map<string, ForensicsData['interlopers'][number]>();
        for (const row of forensics.interlopers) {
          interloperById.set(row.id, row);
        }

        return {
          families,
          familyMap,
          properGrid,
          properSample,
          properIdxById,
          osculatingGrid,
          osculatingSample,
          osculatingIdxById,
          osculatingClusters,
          spectraCatalog,
          spectraMeans,
          spectraById,
          spectraByName,
          forensics,
          interloperById,
          benchmarks,
          plotsManifest,
        };
      }
    );
  }
  return storePromise;
}
