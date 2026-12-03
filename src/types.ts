export type LayerId = 'snapshot' | 'dynamics' | 'spectra' | 'forensics';

export interface RepoMeta {
  id: string;
  name: string;
  subtitle: string;
  url: string;
  layer: LayerId;
}

export interface SparseGrid2D {
  nx: number;
  ny: number;
  xRange: [number, number];
  yRange: [number, number];
  totalInBounds: number;
  totalCatalog: number;
  // [ix, iy, count, fam_count?, mean_log_lce?, mean_log_rms?]
  bins: number[][];
}

export interface ProperGridData {
  counts: {
    total: number;
    family: number;
    background: number;
    halo: number;
    mid_bg: number;
    primordial: number;
    families_unique: number;
    median_lce_family: number;
    median_lce_background: number;
  };
  ap_ep: SparseGrid2D;
  ap_sinip: SparseGrid2D;
}

export interface ProperSampleCol {
  count: number;
  totalCatalogOverlap?: number;
  sampleOverlapCount?: number;
  id: string[];
  name: string[];
  a_p: number[];
  e_p: number[];
  sin_i_p: number[];
  i_p_deg: number[];
  H: (number | null)[];
  lce: number[];
  rms_a: number[];
  fam: number[];
  pop: number[]; // 0=family, 1=halo, 2=mid_bg, 3=primordial
  dist: number[];
  hdb: number[];
  res: string[];
  spec: number[];
  shared: number[];
}

export interface OsculatingGridData {
  counts: {
    total: number;
    classes: Record<string, number>;
  };
  a_e: SparseGrid2D;
  a_i: SparseGrid2D;
  q_Q: SparseGrid2D;
}

export interface OsculatingSampleCol {
  count: number;
  totalCatalogOverlap?: number;
  sampleOverlapCount?: number;
  id: string[];
  name: string[];
  a: number[];
  e: number[];
  i: number[];
  q: number[];
  Q: number[];
  H: (number | null)[];
  cls: string[];
  fam: number[];
  hdb: number[];
  shared: number[];
}

export interface OsculatingCluster {
  family: string;
  cluster_id: number;
  a_ref: number;
  e_ref: number;
  i_ref: number;
  a_cluster: number;
  e_cluster: number;
  i_cluster: number;
  size: number;
}

export interface FamilyMeta {
  id: number;
  name: string;
  count: number;
  mean_a_p: number;
  mean_e_p: number;
  mean_sin_i_p: number;
  median_lce: number;
  median_rms_a: number;
  bc_purity: number | null;
  mg_purity: number | null;
  complex_purity: number | null;
  bc_dominant: string | null;
  interloper_tier: number | null;
}

export interface SpectrumRecord {
  name: string;
  id: string;
  bus: string;
  mg: string;
  refl: number[];
  has_fusion: boolean;
  complex?: string;
  a_p?: number;
  e_p?: number;
  sin_i_p?: number;
  lce?: number;
  rms_a?: number;
  fam?: number;
  is_fam?: boolean;
  slope_overall?: number;
  slope_vis?: number;
  slope_nir?: number;
  depth_07um?: number;
  depth_09um?: number;
  curvature?: number;
  ratio_nir_vis?: number;
  anomaly_score?: number;
  anomaly_class?: string;
  orbital_distance?: number;
  spectral_distance?: number;
}

export interface SpectraCatalogData {
  wavelengths: number[];
  count: number;
  records: SpectrumRecord[];
}

export interface SpectraClassMeansData {
  wavelengths: number[];
  main_groups: Record<string, { count: number; mean: number[]; std: number[] }>;
  bus_classes: Record<string, { count: number; mean: number[]; std: number[] }>;
}

export interface ForensicsData {
  belt_mapping: {
    cs_gradient: Array<{
      bin_center: number;
      n_total: number;
      n_c: number;
      n_s: number;
      cs_ratio: number;
      c_fraction: number;
      s_fraction: number;
    }>;
    zone_taxonomy: Array<{
      zone: string;
      group: string;
      count: number;
      fraction: number;
    }>;
    chi2: number;
    p_value: number;
    r_pearson: number;
    r_spearman: number;
  };
  purity: Array<{
    family_1: number;
    family_name: string;
    n_members: number;
    mean_a_p: number;
    mg_dominant: string;
    mg_purity: number;
    mg_entropy: number;
    bc_dominant: string;
    bc_purity: number;
    bc_entropy: number;
    complex_dominant: string;
    complex_purity: number;
    mean_lce: number;
    mean_rms_a: number;
    purity_gap: number;
    interloper_tier: number;
    mg_counts: Record<string, number>;
    bc_counts: Record<string, number>;
  }>;
  interlopers: Array<{
    name: string;
    id: string;
    bus: string;
    mg: string;
    complex: string;
    family_1: number;
    family_name: string;
    a_p: number;
    e_p: number;
    sin_i_p: number;
    rms_a: number;
    lce: number;
    dv_fam_1: number;
    orbital_distance: number;
    spectral_distance: number;
    orbital_distance_raw: number;
    spectral_distance_raw: number;
    complex_mismatch: boolean;
    chaos_score: number;
    anomaly_score: number;
    anomaly_class: string;
  }>;
}

export interface BenchmarksData {
  repositories: Record<string, RepoMeta>;
  osculating_classification: Array<Record<string, unknown>>;
  proper_clustering: Array<Record<string, unknown>>;
  proper_binary: Array<Record<string, unknown>>;
  proper_multiclass: Array<Record<string, unknown>>;
  spectra_models: Array<Record<string, unknown>>;
  fusion_taxonomy_orbital_only: Array<Record<string, unknown>>;
  fusion_taxonomy_orbi_spec: Array<Record<string, unknown>>;
  fusion_feature_importances: {
    orbital_only: Array<{ feature: string; importance: number }>;
    orbital_plus_spectral: Array<{ feature: string; importance: number }>;
  };
  fusion_umap_clustering: {
    taxonomy_ari: number;
    taxonomy_nmi: number;
    belt_zone_ari: number;
    belt_zone_nmi: number;
    notebook: string;
    repo: string;
  };
}

export interface PlotManifestItem {
  id: string;
  file: string;
  title: string;
  repo: string;
  repoName: string;
  repoUrl: string;
  notebook: string;
  notebookUrl?: string;
  layer: LayerId;
  sourceType: 'saved-plot' | 'notebook-output';
}

export interface UnifiedAsteroidDossier {
  key: string; // numeric ID or name
  name: string;
  id: string;
  osculating?: {
    a: number;
    e: number;
    i: number;
    q: number;
    Q: number;
    H: number | null;
    cls: string;
    hdb: number;
  };
  proper?: {
    a_p: number;
    e_p: number;
    sin_i_p: number;
    i_p_deg: number;
    H: number | null;
    lce: number;
    rms_a: number;
    fam: number;
    famName: string;
    pop: number;
    dist: number;
    hdb: number;
    res: string;
  };
  spectrum?: SpectrumRecord;
  forensics?: ForensicsData['interlopers'][number];
}
