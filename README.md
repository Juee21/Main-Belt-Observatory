# Main Belt Observatory

A static, interactive scientific web application unifying four asteroid machine learning repositories across **osculating orbital snapshots**, **AstDyS-2 proper orbital dynamics**, **SMASS-II visible reflectance spectroscopy**, and **spectral–dynamical interloper forensics**.

All points, spectra, anomaly rankings, model benchmarks, and Matplotlib figures are extracted directly from pre-computed repository outputs—with zero backend, zero synthetic data, and zero live model retraining.

---

## Unified Source Repositories

| Layer | Repository | Focus & Dataset Scale |
|---|---|---|
| **01. Snapshot** | [Orbital-Elements-Prototype](https://github.com/RaviRu11d/Orbital-Elements-Prototype) | 875,130 osculating orbits (`a, e, i, q, Q`), 8 orbital populations (`MBA, IMB, OMB, TJN, MCA, NEA, TNO, CEN`), and 19 HDBSCAN family cluster matches |
| **02. Dynamics** | [Asteroid_Orbital_Dynamics](https://github.com/RaviRu11d/Asteroid_Orbital_Dynamics) | 1,038,241 AstDyS-2 proper elements (`a_p, e_p, sin i_p`), 98 asteroid families (230,607 members), LCE/RMS chaos maps, and background halo/primordial analysis |
| **03. Spectra** | [Asteroid_Spectra_Project](https://github.com/RaviRu11d/Asteroid_Spectra_Project) | 1,339 SMASS-II visible reflectance spectra (`0.44–0.92 μm`, normalized at `0.55 μm`) across 25 Bus classes and 4 Main Groups (`C, S, X, Other`), SPEC-ANN 1D CNN, and AEC-Net Autoencoder |
| **04. Forensics** | [Spectral-and-Dynamical-Analysis-of-Asteroid-Families](https://github.com/RaviRu11d/Spectral-and-Dynamical-Analysis-of-Asteroid-Families) | 1,173 valid spectral–dynamical crossmatches, heliocentric C/S compositional gradient, 18-family purity/entropy rankings, and 70 family-member interloper audits |

---

## Key Features

### 1. Four Switchable Observatory Layers
- **01 · Snapshot (Osculating Elements)**: Interactive Canvas scatter & 875k 2D density grid (`a vs e`, `a vs i`, `q vs Q`), population filters, 19 HDBSCAN cluster centroid overlays, and an animated **Osculating ↔ Proper** morph across **17,004** shared numbered asteroids in the interactive samples.
- **02 · Dynamics (Proper Elements — Default View)**: Interactive `a_p vs e_p` and `a_p vs sin i_p` Canvas powered by a pre-binned 1,038,241-object density/LCE/RMS grid + 49,200 stratified points across all 98 families, Kirkwood resonance markers (`4:1`, `3:1`, `5:2`, `7:3`, `2:1`), Halo (`dist < 0.1`) / Primordial (`dist > 0.5`) filters, and a **Catalog Region Probe** (`k = 25` nearest-neighbor lookup via `a_p, e_p, sin i_p` sliders).
- **03 · Spectra (SMASS-II Spectral Lab)**: Split view pairing interactive spectral-feature planes (`slope_overall` vs `depth_09um`, `slope_vis` vs `slope_nir`, `curvature` vs `ratio_nir_vis`) and a searchable 1,339-asteroid directory with a 49-channel reflectance SVG viewer overlaid with Bus Class / Main Group mean ±1σ envelopes.
- **04 · Forensics (Spectral–Dynamical Fusion)**: Heliocentric C/S compositional gradient (`r = -0.191`, `χ² = 20.1`), orbital-only vs. spectral-fused taxonomy classification comparison, 18-family spectral purity & Shannon entropy table, and a searchable/sortable **Candidate Interloper Registry** (70 analyzed members, 10 flagged outliers).

### 2. Cross-Cutting Inspection Tools
- **Unified Asteroid Dossier**: Click any asteroid in any layer (or search by name/ID in the top bar) to open a slide-out telemetry dossier combining osculating, proper, spectral, and interloper fields with quick-jump links between layers.
- **Notebook Figures Modal**: Gallery of **48** original Matplotlib figures (`.webp`) extracted from repository plot directories and notebook outputs, rendered on neutral light cards (`#f8fafc`) with zero CSS color inversion and click-to-zoom lightbox inspection.
- **Benchmarks & Repos Drawer**: Complete clustering, binary, multiclass, spectral DL, and fusion CV evaluation tables linked directly to their source GitHub repositories and `.ipynb` notebooks.

---

## Project Structure

```text
main-belt-observatory/
├── scripts/
│   └── build_artifacts.py          # Read-only extraction & validation pipeline
├── public/
│   ├── data/
│   │   ├── benchmarks.json         # Model evaluation tables & GitHub links
│   │   ├── families_meta.json      # 98 AstDyS-2 family centroids, chaos & purity
│   │   ├── forensics.json          # C/S gradient, 18-family purity, 70 interloper rows
│   │   ├── osculating_clusters.json# 19 matched osculating HDBSCAN centroids
│   │   ├── osculating_grid.json    # Sparse 2D density grids (875,130 objects)
│   │   ├── osculating_sample.json  # Columnar stratified sample (51,744 objects)
│   │   ├── plots_manifest.json     # Metadata for 48 extracted figures
│   │   ├── proper_grid.json        # Sparse 2D density/LCE/RMS grids (1,038,241 objects)
│   │   ├── proper_sample.json      # Columnar stratified sample (49,200 objects)
│   │   ├── spectra_catalog.json    # 1,339 SMASS-II spectra + matched fusion features
│   │   └── spectra_class_means.json# Mean & std reflectance across 25 Bus classes & 4 groups
│   └── plots/                      # 48 deduplicated WebP figures
├── src/
│   ├── components/                 # CanvasScatter, SpectrumChart, AsteroidDossier, FiguresModal, BenchmarksDrawer
│   ├── layers/                     # SnapshotLayer, DynamicsLayer, SpectraLayer, ForensicsLayer
│   ├── utils/data.ts               # Fetch caching, ID normalization, dossier builder
│   ├── types.ts                    # TypeScript interfaces
│   ├── App.tsx                     # Top navigation shell & global search
│   └── index.css                   # Telemetry-blueprint dark theme
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts                  # Subpath-safe config (base: './')
```

---

## Getting Started

### Prerequisites
- **Node.js** `>= 20` and **npm**
- **Python** `>= 3.10` with `pandas`, `numpy`, `pillow` *(only required if regenerating `public/` from the 4 source repositories)*

### Run Locally
```bash
npm install
npm run dev
```
Open `http://127.0.0.1:5173/` in your browser.

### Build for Production
```bash
npm run build
npm run preview
```
Production static assets are emitted to `dist/` with relative paths (`base: './'`).

### Regenerate Static Artifacts *(Optional)*
If the 4 read-only source repositories are present in the parent directory (`../`), regenerate and validate all JSON and WebP files with:
```bash
python scripts/build_artifacts.py
```
The script runs 15 automated integrity assertions covering provisional designation ID normalization, complete Bus class coverage, `rms_a` precision, strict in-bounds grid binning, aligned sample overlap flags, and file/notebook existence.

---

## Deployment

Deploy the static `dist/` folder directly to any static host:

- **GitHub Pages**:
  ```bash
  npm run build
  npx gh-pages -d dist
  ```
- **Cloudflare Pages**:
  ```bash
  npm run build
  npx wrangler pages deploy dist --project-name main-belt-observatory
  ```

---

## License

See [LICENSE](LICENSE) for details.
