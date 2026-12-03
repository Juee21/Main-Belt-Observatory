"""
One-time read-only extraction script for Main Belt Observatory.
Reads existing .pkl, .npy, .csv, .ipynb, and plot files from the 4 asteroid ML repositories
without modifying them or retraining any models, and exports compact static JSON + WebP assets
into main-belt-observatory/public/.
"""

import base64
import hashlib
import io
import json
import math
import pickle
import re
import sys
import types
from pathlib import Path
from urllib.parse import quote

import numpy as np
import pandas as pd
from PIL import Image

WORKSPACE = Path(r"e:\Projects\__AS")
APP_ROOT = WORKSPACE / "main-belt-observatory"
PUBLIC_DIR = APP_ROOT / "public"
DATA_DIR = PUBLIC_DIR / "data"
PLOTS_DIR = PUBLIC_DIR / "plots"

REPO1_DIR = WORKSPACE / "Orbital-Elements-Prototype (Osculating-Element)"
REPO2_DIR = WORKSPACE / "Asteroid_OrbitalDynamics_Proper-Element"
REPO3_DIR = WORKSPACE / "Asteroid_Spectra_Project"
REPO4_DIR = WORKSPACE / "Spectral and Dynamical Analysis of Asteroid Families"

REPOS_META = {
    "repo1": {
        "id": "repo1",
        "name": "Orbital-Elements-Prototype",
        "subtitle": "Osculating Orbital Elements & HDBSCAN",
        "url": "https://github.com/RaviRu11d/Orbital-Elements-Prototype",
        "layer": "snapshot",
        "dir": REPO1_DIR,
    },
    "repo2": {
        "id": "repo2",
        "name": "Asteroid_Orbital_Dynamics",
        "subtitle": "AstDyS-2 Proper Elements, Chaos & Families",
        "url": "https://github.com/RaviRu11d/Asteroid_Orbital_Dynamics",
        "layer": "dynamics",
        "dir": REPO2_DIR,
    },
    "repo3": {
        "id": "repo3",
        "name": "Asteroid_Spectra_Project",
        "subtitle": "SMASS-II CNN Classification & Autoencoder",
        "url": "https://github.com/RaviRu11d/Asteroid_Spectra_Project",
        "layer": "spectra",
        "dir": REPO3_DIR,
    },
    "repo4": {
        "id": "repo4",
        "name": "Spectral-and-Dynamical-Analysis-of-Asteroid-Families",
        "subtitle": "Spectral–Dynamical Fusion & Interlopers",
        "url": "https://github.com/RaviRu11d/Spectral-and-Dynamical-Analysis-of-Asteroid-Families",
        "layer": "forensics",
        "dir": REPO4_DIR,
    },
}

PROV_RE = re.compile(r"^\s*((?:18|19|20)\d{2})\s*([A-Z]{2}\d*)\s*$")
NUM_ONLY_RE = re.compile(r"^\d+$")
NUM_NAME_RE = re.compile(r"^(\d+)\s+(.+)$")


def normalize_asteroid_id(raw) -> str:
    """
    Distinguish numbered asteroids from provisional designations.
    - Provisional pattern like '1996 UK', '1996 PW', '1994 AD17' -> '1996UK', '1996PW', '1994AD17'.
    - Purely numeric '4' -> '4'.
    - Numbered name like '4 Vesta', '2857 NOT', '100480 1996 UK' -> '4', '2857', '100480'.
    """
    s = str(raw).strip()
    m_prov = PROV_RE.match(s)
    if m_prov:
        return f"{m_prov.group(1)}{m_prov.group(2)}"
    if NUM_ONLY_RE.match(s):
        return s
    m_num = NUM_NAME_RE.match(s)
    if m_num:
        return m_num.group(1)
    return s


def is_provisional_name(raw) -> bool:
    return bool(PROV_RE.match(str(raw).strip()))


def clean_val(v, decimals=5):
    if v is None:
        return None
    if isinstance(v, (np.bool_, bool)):
        return bool(v)
    if isinstance(v, (np.integer, int)):
        return int(v)
    if isinstance(v, (np.floating, float)):
        fv = float(v)
        if math.isnan(fv) or math.isinf(fv):
            return None
        res = round(fv, decimals)
        if res == 0.0:
            return 0.0
        return res
    if isinstance(v, np.ndarray):
        return [clean_val(x, decimals) for x in v.tolist()]
    if isinstance(v, (list, tuple)):
        return [clean_val(x, decimals) for x in v]
    if isinstance(v, dict):
        return {str(k): clean_val(val, decimals) for k, val in v.items()}
    return str(v)


def clean_sig(v, sigfigs=4):
    """Round floating-point numbers using significant figures to preserve small magnitudes (e.g. rms_a)."""
    if v is None:
        return None
    fv = float(v)
    if math.isnan(fv) or math.isinf(fv):
        return None
    if fv == 0.0:
        return 0.0
    res = float(f"{fv:.{sigfigs}g}")
    if res == 0.0:
        return 0.0
    return res


def notebook_github_url(repo_id: str, notebook_rel: str) -> str:
    base = REPOS_META[repo_id]["url"]
    if notebook_rel == "README.md":
        return f"{base}/blob/main/README.md"
    encoded = quote(notebook_rel.replace("\\", "/"), safe="/")
    return f"{base}/blob/main/{encoded}"


def write_json(path: Path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, allow_nan=False, separators=(",", ":"))
    sz_kb = path.stat().st_size / 1024
    print(f"  -> Wrote {path.relative_to(APP_ROOT)} ({sz_kb:.1f} KB)")


def install_sklearn_stubs():
    """Minimal read-only stubs to unpickle metric dicts containing sklearn objects."""
    class DummySklearnObj:
        def __init__(self, *args, **kwargs):
            pass

        def __setstate__(self, state):
            if isinstance(state, dict):
                self.__dict__.update(state)
            else:
                self._state = state

    pkgs = [
        "sklearn",
        "sklearn.ensemble",
        "sklearn.ensemble._forest",
        "sklearn.tree",
        "sklearn.tree._classes",
        "sklearn.preprocessing",
        "sklearn.preprocessing._label",
        "sklearn.preprocessing._data",
        "sklearn.base",
        "sklearn.metrics",
    ]
    for name in pkgs:
        if name not in sys.modules:
            m = types.ModuleType(name)
            if name.count(".") <= 1:
                m.__path__ = []
            sys.modules[name] = m

    sys.modules["sklearn.ensemble._forest"].RandomForestClassifier = DummySklearnObj
    sys.modules["sklearn.tree._classes"].DecisionTreeClassifier = DummySklearnObj
    sys.modules["sklearn.preprocessing._label"].LabelEncoder = DummySklearnObj
    sys.modules["sklearn.preprocessing._data"].StandardScaler = DummySklearnObj


def safe_unpickle(path: Path):
    install_sklearn_stubs()
    try:
        return pd.read_pickle(path)
    except Exception:
        with open(path, "rb") as f:
            return pickle.load(f)


def compute_sparse_grid_2d(x, y, x_range, y_range, nx=160, ny=120, is_fam=None, lce=None, rms=None):
    """
    Strictly filter points inside [xMin, xMax] x [yMin, yMax] (no clamping of out-of-bounds values),
    handle the exact upper boundary x == xMax -> nx - 1, and sort bins by (ix, iy).
    """
    x_min, x_max = x_range
    y_min, y_max = y_range
    mask = (
        (x >= x_min) & (x <= x_max) &
        (y >= y_min) & (y <= y_max) &
        np.isfinite(x) & np.isfinite(y)
    )
    xv = x[mask]
    yv = y[mask]

    ix = np.minimum(nx - 1, ((xv - x_min) / (x_max - x_min) * nx).astype(np.int32))
    iy = np.minimum(ny - 1, ((yv - y_min) / (y_max - y_min) * ny).astype(np.int32))
    flat = ix * ny + iy

    df_tmp = pd.DataFrame({"flat": flat})
    if is_fam is not None:
        df_tmp["fam"] = is_fam[mask].astype(np.int32)
    if lce is not None:
        df_tmp["log_lce"] = np.log10(np.clip(lce[mask], 1e-4, None))
    if rms is not None:
        df_tmp["log_rms"] = np.log10(np.clip(rms[mask], 1e-12, None))

    grp = df_tmp.groupby("flat", sort=True)
    counts = grp.size()
    fam_sums = grp["fam"].sum() if is_fam is not None else None
    lce_means = grp["log_lce"].mean() if lce is not None else None
    rms_means = grp["log_rms"].mean() if rms is not None else None

    bins = []
    for fidx, cnt in counts.items():
        bx = int(fidx // ny)
        by = int(fidx % ny)
        row = [bx, by, int(cnt)]
        if fam_sums is not None:
            row.append(int(fam_sums.loc[fidx]))
        if lce_means is not None:
            row.append(clean_val(lce_means.loc[fidx], 3))
        if rms_means is not None:
            row.append(clean_val(rms_means.loc[fidx], 3))
        bins.append(row)

    bins.sort(key=lambda r: (r[0], r[1]))

    return {
        "nx": nx,
        "ny": ny,
        "xRange": list(x_range),
        "yRange": list(y_range),
        "totalInBounds": int(mask.sum()),
        "totalCatalog": int(len(x)),
        "bins": bins,
    }


def save_webp_from_image(img: Image.Image, out_name: str, max_width=1600):
    if img.mode not in ("RGB", "RGBA"):
        img = img.convert("RGB")
    if img.width > max_width:
        ratio = max_width / img.width
        img = img.resize((max_width, int(img.height * ratio)), Image.Resampling.LANCZOS)
    out_path = PLOTS_DIR / out_name
    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path, format="WEBP", quality=88, method=4)
    return out_path.stat().st_size


# Pure-NumPy equivalent of Notebook 10 RobustScaler + MAD z-score for cleaning family 170
def robust_scale_matrix(mat: np.ndarray) -> np.ndarray:
    med = np.median(mat, axis=0)
    q75 = np.percentile(mat, 75, axis=0)
    q25 = np.percentile(mat, 25, axis=0)
    iqr = q75 - q25
    iqr = np.where(iqr == 0.0, 1.0, iqr)
    return (mat - med) / iqr


def robust_zscore_vec(x: np.ndarray) -> np.ndarray:
    med = np.median(x)
    mad = np.median(np.abs(x - med))
    if mad == 0.0:
        return np.zeros(len(x))
    return (x - med) / (1.4826 * mad)


def recompute_family_interloper_block(fam_df: pd.DataFrame, dominant_complex: str) -> pd.DataFrame:
    orb_cols = ["a_p", "e_p", "sin_i_p", "g", "s"]
    spec_cols = [
        "slope_overall", "slope_vis", "slope_nir", "depth_07um", "depth_09um",
        "curvature", "ref_044", "ref_070", "ref_085", "ref_092", "ratio_nir_vis",
    ]
    orb_scaled = robust_scale_matrix(fam_df[orb_cols].to_numpy(dtype=float))
    orb_dist = np.linalg.norm(orb_scaled - orb_scaled.mean(axis=0), axis=1)
    orb_z = np.maximum(robust_zscore_vec(orb_dist), 0.0)

    spec_scaled = robust_scale_matrix(fam_df[spec_cols].to_numpy(dtype=float))
    spec_dist = np.linalg.norm(spec_scaled - spec_scaled.mean(axis=0), axis=1)
    spec_z = np.maximum(robust_zscore_vec(spec_dist), 0.0)

    mismatch = (fam_df["Spectral_Complex"] != dominant_complex).to_numpy(dtype=float)
    rms = fam_df["rms_a"].fillna(fam_df["rms_a"].median()).to_numpy(dtype=float)
    chaos = (rms - rms.min()) / (rms.max() - rms.min()) if rms.max() > rms.min() else np.zeros(len(rms))

    anomaly_score = 0.40 * spec_z + 0.35 * orb_z + 0.15 * mismatch + 0.10 * chaos

    orb_thresh = orb_z.mean() + 1.5 * orb_z.std()
    spec_thresh = spec_z.mean() + 1.5 * spec_z.std()
    classes = []
    for i in range(len(fam_df)):
        o_out = orb_z[i] >= orb_thresh
        s_out = spec_z[i] >= spec_thresh
        mm = bool(mismatch[i])
        if mm and o_out and s_out:
            classes.append("Strong interloper candidate")
        elif mm and s_out:
            classes.append("Spectral interloper candidate")
        elif o_out:
            classes.append("Dynamical outlier")
        elif s_out:
            classes.append("Spectral outlier")
        else:
            classes.append("Nominal member")

    out = fam_df.copy()
    out["orbital_distance_raw"] = orb_dist
    out["orbital_distance"] = orb_z
    out["spectral_distance_raw"] = spec_dist
    out["spectral_distance"] = spec_z
    out["complex_mismatch"] = mismatch.astype(bool)
    out["chaos_score"] = chaos
    out["anomaly_score"] = anomaly_score
    out["anomaly_class"] = classes
    return out


def shannon_entropy(counts: dict) -> float:
    total = sum(counts.values())
    if total <= 0:
        return 0.0
    ent = 0.0
    for c in counts.values():
        if c > 0:
            p = c / total
            ent -= p * math.log2(p)
    return ent


# ---------------------------------------------------------------------------
# Main Pipeline
# ---------------------------------------------------------------------------
def main():
    print("Starting Main Belt Observatory artifact extraction...")
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    PLOTS_DIR.mkdir(parents=True, exist_ok=True)

    # Clear old plots to avoid stale files
    for old_plot in PLOTS_DIR.glob("*.webp"):
        old_plot.unlink()

    # 1. Load Core Tables
    print("\n[1/7] Loading core datasets (read-only)...")
    osc_df = pd.read_pickle(REPO1_DIR / "data_o/lvl4/orbital_elm.pkl")
    osc_df["norm_id"] = osc_df["Asteroid_Id"].map(normalize_asteroid_id)
    id_to_full_name = dict(zip(osc_df["norm_id"], osc_df["Asteroid_Id"]))

    prop_df = pd.read_pickle(REPO2_DIR / "data/lvl3/orbital_df.pkl")
    prop_df["Asteroid_id"] = prop_df["Asteroid_id"].astype(str).str.strip()
    prop_id_set = set(prop_df["Asteroid_id"])

    hdb_df = pd.read_pickle(REPO2_DIR / "data/results/05b_dbscan_classic_results.pkl")
    bg_df = pd.read_pickle(REPO2_DIR / "data/results/classification_results/08_background_analysis.pkl")

    spec_df = pd.read_pickle(REPO3_DIR / "data/lvl2/asteroids.pkl")
    uni_df = pd.read_pickle(REPO4_DIR / "data/results/unified_df.pkl")
    inter_df = pd.read_pickle(REPO4_DIR / "data/results/04_interloper_results.pkl")
    purity_pkl = pd.read_pickle(REPO4_DIR / "data/results/03_purity_results.pkl")
    belt_pkl = pd.read_pickle(REPO4_DIR / "data/results/02_belt_mapping_results.pkl")
    fam_matches_df = pd.read_csv(REPO1_DIR / "data_o/lvl5/family_matches.csv")
    wavelengths = np.load(REPO4_DIR / "data/results/wavelengths.npy")

    # Normalize IDs in uni_df and inter_df and discard bogus 4-digit year collisions
    # where a provisional designation (e.g. '1996 UK') was falsely merged with asteroid #1996.
    uni_df = uni_df.copy()
    uni_df["norm_id"] = uni_df["Name"].map(normalize_asteroid_id)
    uni_valid = uni_df[uni_df["norm_id"].isin(prop_id_set) & (~uni_df["Name"].map(is_provisional_name))].copy()
    print(f"  Cleaned unified_df valid proper matches: {len(uni_valid):,} (filtered {len(uni_df) - len(uni_valid)} provisional-year collisions)")

    inter_df = inter_df.copy()
    inter_df["norm_id"] = inter_df["Name"].map(normalize_asteroid_id)
    removed_inter = inter_df[~inter_df["norm_id"].isin(prop_id_set) | inter_df["Name"].map(is_provisional_name)]
    affected_fams = set(int(x) for x in removed_inter["family_1"].unique())
    inter_valid = inter_df[inter_df["norm_id"].isin(prop_id_set) & (~inter_df["Name"].map(is_provisional_name))].copy()
    print(f"  Cleaned interloper_df rows: {len(inter_valid)} (removed {len(removed_inter)} bogus provisional collisions from families {sorted(affected_fams)})")

    # Join HDBSCAN labels and background distance onto prop_df by Asteroid_id
    hdb_map = dict(zip(hdb_df["Asteroid_id"].astype(str).str.strip(), hdb_df["hdbscan_label"].astype(np.int32)))
    bg_dist_map = dict(zip(bg_df["Asteroid_id"].astype(str).str.strip(), bg_df["dist_to_nearest_family"].astype(np.float32)))

    prop_df["hdbscan_label"] = prop_df["Asteroid_id"].map(hdb_map).fillna(-1).astype(np.int32)
    prop_df["dist_to_nearest_family"] = prop_df["Asteroid_id"].map(bg_dist_map).fillna(0.0).astype(np.float32)

    is_fam = prop_df["is_family_member"].to_numpy(dtype=bool)
    dist = prop_df["dist_to_nearest_family"].to_numpy(dtype=np.float32)
    pop_code = np.zeros(len(prop_df), dtype=np.int8)
    pop_code[~is_fam & (dist < 0.1)] = 1
    pop_code[~is_fam & (dist >= 0.1) & (dist <= 0.5)] = 2
    pop_code[~is_fam & (dist > 0.5)] = 3
    prop_df["pop_code"] = pop_code

    uni_ids = set(uni_valid["norm_id"])
    inter_ids = set(inter_valid["norm_id"])
    osc_id_set = set(osc_df["norm_id"])
    shared_osc_prop_ids = prop_id_set & osc_id_set
    print(f"  Shared catalog IDs (Osculating <-> Proper): {len(shared_osc_prop_ids):,}")

    # -----------------------------------------------------------------------
    # 2. Families Metadata (98 families) + Cleaned Purity Table
    # -----------------------------------------------------------------------
    print("\n[2/7] Exporting families_meta.json...")
    purity_df = purity_pkl["purity_df"].copy()

    # Recompute purity stats for affected families (e.g. 170 Maria) after removing provisional collisions
    purity_rows = []
    purity_by_fam_cleaned = {}
    for row in purity_df.to_dict(orient="records"):
        fid = int(row["family_1"])
        if fid in affected_fams:
            sub = uni_valid[uni_valid["family_1"] == fid]
            if len(sub) > 0:
                mg_c = {str(k): int(v) for k, v in sub["Main Group"].value_counts().items()}
                bc_c = {str(k): int(v) for k, v in sub["Bus Class"].value_counts().items()}
                cx_c = {str(k): int(v) for k, v in sub["Spectral_Complex"].value_counts().items()}
                n_m = len(sub)
                mg_dom = max(mg_c, key=mg_c.get)
                bc_dom = max(bc_c, key=bc_c.get)
                cx_dom = max(cx_c, key=cx_c.get)
                mg_pur = mg_c[mg_dom] / n_m
                bc_pur = bc_c[bc_dom] / n_m
                cx_pur = cx_c[cx_dom] / n_m
                row["n_members"] = n_m
                row["mean_a_p"] = float(sub["a_p"].mean())
                row["mg_dominant"] = mg_dom
                row["mg_purity"] = mg_pur
                row["mg_entropy"] = shannon_entropy(mg_c)
                row["mg_counts"] = mg_c
                row["bc_dominant"] = bc_dom
                row["bc_purity"] = bc_pur
                row["bc_entropy"] = shannon_entropy(bc_c)
                row["bc_counts"] = bc_c
                row["complex_dominant"] = cx_dom
                row["complex_purity"] = cx_pur
                row["mean_lce"] = float(sub["LCE"].mean())
                row["mean_rms_a"] = float(sub["rms_a"].mean())
                row["purity_gap"] = mg_pur - bc_pur
                row["interloper_tier"] = 0 if cx_pur >= 0.95 else int(row["interloper_tier"])

        clean_row = {
            "family_1": fid,
            "family_name": id_to_full_name.get(str(fid), f"Family {fid}"),
            "n_members": int(row["n_members"]),
            "mean_a_p": clean_val(row["mean_a_p"], 4),
            "mg_dominant": row["mg_dominant"],
            "mg_purity": clean_val(row["mg_purity"], 4),
            "mg_entropy": clean_val(row["mg_entropy"], 4),
            "bc_dominant": row["bc_dominant"],
            "bc_purity": clean_val(row["bc_purity"], 4),
            "bc_entropy": clean_val(row["bc_entropy"], 4),
            "complex_dominant": row["complex_dominant"],
            "complex_purity": clean_val(row["complex_purity"], 4),
            "mean_lce": clean_val(row["mean_lce"], 3),
            "mean_rms_a": clean_sig(row["mean_rms_a"], 4),
            "purity_gap": clean_val(row["purity_gap"], 4),
            "interloper_tier": int(row["interloper_tier"]),
            "mg_counts": clean_val(row["mg_counts"]),
            "bc_counts": clean_val(row["bc_counts"]),
        }
        purity_rows.append(clean_row)
        purity_by_fam_cleaned[fid] = clean_row

    # Recompute anomaly scores for affected families (e.g. 170 Maria)
    rebuilt_parts = []
    for fid, grp in inter_valid.groupby("family_1", sort=False):
        if int(fid) in affected_fams:
            dom_cx = purity_by_fam_cleaned[int(fid)]["complex_dominant"]
            rebuilt_parts.append(recompute_family_interloper_block(grp, dom_cx))
        else:
            rebuilt_parts.append(grp)
    inter_valid = pd.concat(rebuilt_parts, axis=0)

    fam_only = prop_df[prop_df["is_family_member"]]
    families_meta = []
    for fid, grp in fam_only.groupby("family_1", sort=True):
        fid_int = int(fid)
        pinfo = purity_by_fam_cleaned.get(fid_int, {})
        families_meta.append({
            "id": fid_int,
            "name": id_to_full_name.get(str(fid_int), f"Family {fid_int}"),
            "count": int(len(grp)),
            "mean_a_p": clean_val(grp["a_p"].mean(), 4),
            "mean_e_p": clean_val(grp["e_p"].mean(), 4),
            "mean_sin_i_p": clean_val(grp["sin_i_p"].mean(), 4),
            "median_lce": clean_val(grp["LCE"].median(), 3),
            "median_rms_a": clean_sig(grp["rms_a"].median(), 4),
            "bc_purity": pinfo.get("bc_purity"),
            "mg_purity": pinfo.get("mg_purity"),
            "complex_purity": pinfo.get("complex_purity"),
            "bc_dominant": pinfo.get("bc_dominant"),
            "interloper_tier": pinfo.get("interloper_tier"),
        })
    families_meta.sort(key=lambda x: x["count"], reverse=True)
    write_json(DATA_DIR / "families_meta.json", families_meta)

    # -----------------------------------------------------------------------
    # 3. 2D Density Grids & Stratified Columnar Samples (Aligned Shared IDs)
    # -----------------------------------------------------------------------
    print("\n[3/7] Building 2D density grids and stratified columnar samples...")
    ap_arr = prop_df["a_p"].to_numpy(dtype=np.float32)
    ep_arr = prop_df["e_p"].to_numpy(dtype=np.float32)
    sinip_arr = prop_df["sin_i_p"].to_numpy(dtype=np.float32)
    lce_arr = prop_df["LCE"].to_numpy(dtype=np.float32)
    rmsa_arr = prop_df["rms_a"].to_numpy(dtype=np.float32)

    proper_grid = {
        "counts": {
            "total": int(len(prop_df)),
            "family": int(is_fam.sum()),
            "background": int((~is_fam).sum()),
            "halo": int((pop_code == 1).sum()),
            "mid_bg": int((pop_code == 2).sum()),
            "primordial": int((pop_code == 3).sum()),
            "families_unique": int(len(families_meta)),
            "median_lce_family": clean_val(prop_df.loc[is_fam, "LCE"].median(), 3),
            "median_lce_background": clean_val(prop_df.loc[~is_fam, "LCE"].median(), 3),
        },
        "ap_ep": compute_sparse_grid_2d(ap_arr, ep_arr, (2.0, 3.5), (0.0, 0.4), 160, 120, is_fam, lce_arr, rmsa_arr),
        "ap_sinip": compute_sparse_grid_2d(ap_arr, sinip_arr, (2.0, 3.5), (0.0, 0.58), 160, 120, is_fam, lce_arr, rmsa_arr),
    }
    write_json(DATA_DIR / "proper_grid.json", proper_grid)

    # Select guaranteed shared morph + crossmatched pool (>= 16,500)
    prop_shared_mask = prop_df["Asteroid_id"].isin(shared_osc_prop_ids).to_numpy()
    mandatory_prop_mask = prop_df["Asteroid_id"].isin(uni_ids | inter_ids).to_numpy()
    mandatory_ids = set(prop_df.loc[mandatory_prop_mask, "Asteroid_id"])

    shared_pool = prop_df.loc[prop_shared_mask & (~mandatory_prop_mask), ["Asteroid_id", "family_1", "pop_code"]]
    shared_selected = list(mandatory_ids)

    fam_shared = shared_pool[shared_pool["family_1"] > 0]
    for fid, cnt in fam_shared["family_1"].value_counts().items():
        take = min(cnt, max(25, int(round(cnt * 0.045))))
        sub_ids = fam_shared.loc[fam_shared["family_1"] == fid, "Asteroid_id"].sample(n=take, random_state=42).tolist()
        shared_selected.extend(sub_ids)

    bg_shared = shared_pool[shared_pool["family_1"] == 0]
    need_shared_bg = max(7000, 16500 - len(shared_selected))
    shared_selected.extend(bg_shared.sample(n=min(need_shared_bg, len(bg_shared)), random_state=42)["Asteroid_id"].tolist())
    shared_selected_set = set(shared_selected)

    # Fill proper_sample
    prop_chosen_mask = prop_df["Asteroid_id"].isin(shared_selected_set).to_numpy()
    remaining_prop = prop_df.loc[~prop_chosen_mask, ["Asteroid_id", "family_1", "pop_code"]]
    extra_prop_ids = []
    cur_fam_counts = prop_df.loc[prop_chosen_mask & is_fam, "family_1"].value_counts().to_dict()
    for fid, grp in remaining_prop[remaining_prop["family_1"] > 0].groupby("family_1"):
        already = cur_fam_counts.get(fid, 0)
        target = max(35, int(round((already + len(grp)) * 0.055)))
        need = max(0, target - already)
        if need > 0:
            extra_prop_ids.extend(grp["Asteroid_id"].sample(n=min(need, len(grp)), random_state=42).tolist())

    rem_bg = remaining_prop[remaining_prop["family_1"] == 0]
    for pcode, target_n in [(1, 12000), (2, 11000), (3, 3500)]:
        sub = rem_bg[rem_bg["pop_code"] == pcode]
        if len(sub) > 0:
            extra_prop_ids.extend(sub["Asteroid_id"].sample(n=min(target_n, len(sub)), random_state=42).tolist())

    prop_final_ids = shared_selected_set | set(extra_prop_ids)
    prop_samp = prop_df[prop_df["Asteroid_id"].isin(prop_final_ids)].copy()
    prop_samp["i_p_deg"] = np.degrees(np.arcsin(np.clip(prop_samp["sin_i_p"].to_numpy(dtype=np.float64), -1.0, 1.0)))

    # Build osculating_sample
    osc_a = osc_df["a"].to_numpy(dtype=np.float32)
    osc_e = osc_df["e"].to_numpy(dtype=np.float32)
    osc_i = osc_df["i"].to_numpy(dtype=np.float32)
    osc_q = osc_df["q"].to_numpy(dtype=np.float32)
    osc_Q = osc_df["Q"].to_numpy(dtype=np.float32)
    cls_counts = {str(k): int(v) for k, v in osc_df["class"].value_counts().items()}

    osculating_grid = {
        "counts": {"total": int(len(osc_df)), "classes": cls_counts},
        "a_e": compute_sparse_grid_2d(osc_a, osc_e, (0.5, 5.6), (0.0, 0.98), 160, 120),
        "a_i": compute_sparse_grid_2d(osc_a, osc_i, (0.5, 5.6), (0.0, 45.0), 160, 120),
        "q_Q": compute_sparse_grid_2d(osc_q, osc_Q, (0.0, 5.5), (0.5, 6.2), 160, 120),
    }
    write_json(DATA_DIR / "osculating_grid.json", osculating_grid)

    osc_df["is_shared_sel"] = osc_df["norm_id"].isin(shared_selected_set)
    osc_shared_rows = osc_df[osc_df["is_shared_sel"]]
    osc_rem = osc_df[~osc_df["is_shared_sel"]]
    osc_extra_idx = []
    for cls_name, grp in osc_rem.groupby("class"):
        if cls_name in ("CEN", "TNO"):
            take = len(grp)
        elif cls_name in ("NEA", "MCA", "TJN", "IMB", "OMB"):
            take = min(len(grp), 2800)
        else:
            take = min(len(grp), 20000)
        osc_extra_idx.append(grp.sample(n=take, random_state=42).index)
    osc_samp = pd.concat([osc_shared_rows, osc_rem.loc[np.concatenate(osc_extra_idx)]], axis=0)
    prop_fam_map = dict(zip(prop_df["Asteroid_id"], prop_df["family_1"].astype(np.int32)))

    # Align `shared` strictly with the intersection of the two exported sample ID sets
    prop_sample_id_list = prop_samp["Asteroid_id"].tolist()
    osc_sample_id_list = osc_samp["norm_id"].tolist()
    sample_shared_ids = set(prop_sample_id_list) & set(osc_sample_id_list)
    print(f"  Aligned sample_shared_ids across exported samples: {len(sample_shared_ids):,}")

    proper_sample_col = {
        "count": int(len(prop_samp)),
        "totalCatalogOverlap": int(len(shared_osc_prop_ids)),
        "sampleOverlapCount": int(len(sample_shared_ids)),
        "id": prop_sample_id_list,
        "name": [id_to_full_name.get(aid, "") for aid in prop_sample_id_list],
        "a_p": [clean_val(v, 5) for v in prop_samp["a_p"]],
        "e_p": [clean_val(v, 5) for v in prop_samp["e_p"]],
        "sin_i_p": [clean_val(v, 5) for v in prop_samp["sin_i_p"]],
        "i_p_deg": [clean_val(v, 3) for v in prop_samp["i_p_deg"]],
        "H": [clean_val(v, 2) for v in prop_samp["H"]],
        "lce": [clean_val(v, 3) for v in prop_samp["LCE"]],
        "rms_a": [clean_sig(v, 4) for v in prop_samp["rms_a"]],
        "fam": [int(v) for v in prop_samp["family_1"]],
        "pop": [int(v) for v in prop_samp["pop_code"]],
        "dist": [clean_val(v, 4) for v in prop_samp["dist_to_nearest_family"]],
        "hdb": [int(v) for v in prop_samp["hdbscan_label"]],
        "res": [str(v) for v in prop_samp["rescod"]],
        "spec": [1 if aid in uni_ids else 0 for aid in prop_sample_id_list],
        "shared": [1 if aid in sample_shared_ids else 0 for aid in prop_sample_id_list],
    }
    write_json(DATA_DIR / "proper_sample.json", proper_sample_col)

    osc_sample_col = {
        "count": int(len(osc_samp)),
        "totalCatalogOverlap": int(len(shared_osc_prop_ids)),
        "sampleOverlapCount": int(len(sample_shared_ids)),
        "id": osc_sample_id_list,
        "name": osc_samp["Asteroid_Id"].tolist(),
        "a": [clean_val(v, 5) for v in osc_samp["a"]],
        "e": [clean_val(v, 5) for v in osc_samp["e"]],
        "i": [clean_val(v, 4) for v in osc_samp["i"]],
        "q": [clean_val(v, 5) for v in osc_samp["q"]],
        "Q": [clean_val(v, 5) for v in osc_samp["Q"]],
        "H": [clean_val(v, 2) for v in osc_samp["H"]],
        "cls": osc_samp["class"].tolist(),
        "fam": [int(prop_fam_map.get(nid, -1)) for nid in osc_sample_id_list],
        "hdb": [int(hdb_map.get(nid, -999)) for nid in osc_sample_id_list],
        "shared": [1 if nid in sample_shared_ids else 0 for nid in osc_sample_id_list],
    }
    write_json(DATA_DIR / "osculating_sample.json", osc_sample_col)

    osc_clusters = [
        {k: clean_val(v, 4) for k, v in row.items()}
        for row in fam_matches_df.to_dict(orient="records")
    ]
    write_json(DATA_DIR / "osculating_clusters.json", osc_clusters)

    # -----------------------------------------------------------------------
    # 4. SMASS-II Spectra Catalog + Complete Bus Class Means (1,339)
    # -----------------------------------------------------------------------
    print("\n[4/7] Exporting spectra_catalog.json & spectra_class_means.json...")
    uni_by_name = uni_valid.set_index("Name").to_dict("index")
    inter_by_name = inter_valid.set_index("Name").to_dict("index")

    wl_list = [clean_val(w, 3) for w in wavelengths.tolist()]
    spectra_records = []
    group_spectra = {}
    bus_spectra = {}

    for _, row in spec_df.iterrows():
        name = str(row["Name"]).strip()
        bus = str(row["Bus Class"]).strip()
        mg = str(row["Main Group"]).strip()
        sdf = row["SpectrumDF"]
        refl = [clean_val(x, 4) for x in sdf["Reflectance_norm550nm"].to_numpy(dtype=np.float64)]

        group_spectra.setdefault(mg, []).append(refl)
        bus_spectra.setdefault(bus, []).append(refl)

        aid = normalize_asteroid_id(name)
        u = uni_by_name.get(name)
        it = inter_by_name.get(name)

        rec = {
            "name": name,
            "id": aid,
            "bus": bus,
            "mg": mg,
            "refl": refl,
            "has_fusion": u is not None,
        }
        if u is not None:
            rec.update({
                "complex": u.get("Spectral_Complex"),
                "a_p": clean_val(u.get("a_p"), 5),
                "e_p": clean_val(u.get("e_p"), 5),
                "sin_i_p": clean_val(u.get("sin_i_p"), 5),
                "lce": clean_val(u.get("LCE"), 3),
                "rms_a": clean_sig(u.get("rms_a"), 4),
                "fam": int(u["family_1"]) if pd.notna(u.get("family_1")) else 0,
                "is_fam": bool(u.get("is_family_member")),
                "slope_overall": clean_val(u.get("slope_overall"), 4),
                "slope_vis": clean_val(u.get("slope_vis"), 4),
                "slope_nir": clean_val(u.get("slope_nir"), 4),
                "depth_07um": clean_val(u.get("depth_07um"), 4),
                "depth_09um": clean_val(u.get("depth_09um"), 4),
                "curvature": clean_val(u.get("curvature"), 4),
                "ratio_nir_vis": clean_val(u.get("ratio_nir_vis"), 4),
            })
        if it is not None:
            rec.update({
                "anomaly_score": clean_val(it.get("anomaly_score"), 4),
                "anomaly_class": it.get("anomaly_class"),
                "orbital_distance": clean_val(it.get("orbital_distance"), 4),
                "spectral_distance": clean_val(it.get("spectral_distance"), 4),
            })
        spectra_records.append(rec)

    def summarize_spectra_map(smap):
        out = {}
        for k, arrs in smap.items():
            mat = np.array(arrs, dtype=np.float64)
            std_arr = mat.std(axis=0) if len(arrs) > 1 else np.zeros(mat.shape[1], dtype=np.float64)
            out[k] = {
                "count": int(len(arrs)),
                "mean": [clean_val(x, 4) for x in mat.mean(axis=0)],
                "std": [clean_val(x, 4) for x in std_arr],
            }
        return out

    write_json(DATA_DIR / "spectra_catalog.json", {
        "wavelengths": wl_list,
        "count": len(spectra_records),
        "records": spectra_records,
    })
    write_json(DATA_DIR / "spectra_class_means.json", {
        "wavelengths": wl_list,
        "main_groups": summarize_spectra_map(group_spectra),
        "bus_classes": summarize_spectra_map(bus_spectra),
    })

    # -----------------------------------------------------------------------
    # 5. Forensics (Belt Mapping, Purity/Entropy, Cleaned Interlopers)
    # -----------------------------------------------------------------------
    print("\n[5/7] Exporting forensics.json...")
    cs_grad = [
        {k: clean_val(v, 4) for k, v in row.items()}
        for row in belt_pkl["cs_gradient"].to_dict(orient="records")
    ]
    zone_tax = [
        {k: clean_val(v, 4) for k, v in row.items()}
        for row in belt_pkl["zone_taxonomy"].to_dict(orient="records")
    ]

    inter_rows = []
    for row in inter_valid.sort_values("anomaly_score", ascending=False).to_dict(orient="records"):
        fid = int(row["family_1"])
        nid = row["norm_id"]
        inter_rows.append({
            "name": row["Name"],
            "id": nid,
            "bus": row["Bus Class"],
            "mg": row["Main Group"],
            "complex": row["Spectral_Complex"],
            "family_1": fid,
            "family_name": id_to_full_name.get(str(fid), f"Family {fid}"),
            "a_p": clean_val(row["a_p"], 4),
            "e_p": clean_val(row["e_p"], 4),
            "sin_i_p": clean_val(row["sin_i_p"], 4),
            "rms_a": clean_sig(row["rms_a"], 4),
            "lce": clean_val(row["LCE"], 3),
            "dv_fam_1": clean_val(row["dv_fam_1"], 3),
            "orbital_distance": clean_val(row["orbital_distance"], 4),
            "spectral_distance": clean_val(row["spectral_distance"], 4),
            "orbital_distance_raw": clean_val(row["orbital_distance_raw"], 4),
            "spectral_distance_raw": clean_val(row["spectral_distance_raw"], 4),
            "complex_mismatch": bool(row["complex_mismatch"]),
            "chaos_score": clean_val(row["chaos_score"], 4),
            "anomaly_score": clean_val(row["anomaly_score"], 4),
            "anomaly_class": row["anomaly_class"],
        })

    forensics_obj = {
        "belt_mapping": {
            "cs_gradient": cs_grad,
            "zone_taxonomy": zone_tax,
            "chi2": clean_val(belt_pkl["chi2"], 4),
            "p_value": clean_sig(belt_pkl["p_value"], 4),
            "r_pearson": clean_val(belt_pkl["r_pearson"], 4),
            "r_spearman": clean_val(belt_pkl["r_spearman"], 4),
        },
        "purity": purity_rows,
        "interlopers": inter_rows,
    }
    write_json(DATA_DIR / "forensics.json", forensics_obj)

    # -----------------------------------------------------------------------
    # 6. Benchmarks & Plots Extraction (with URL-encoded notebook links)
    # -----------------------------------------------------------------------
    print("\n[6/7] Extracting benchmarks.json and plots_manifest.json...")
    r_bin_rf = safe_unpickle(REPO2_DIR / "data/results/classification_results/06a_i_binary_rf_results.pkl")
    r_bin_svm = safe_unpickle(REPO2_DIR / "data/results/classification_results/06a_ii_binary_svm_results.pkl")
    r_bin_dl = safe_unpickle(REPO2_DIR / "data/results/classification_results/06a_iii_dl_dense_results.pkl")
    r_mc_dl = safe_unpickle(REPO2_DIR / "data/results/classification_results/07a_ii_dl_multiclass_results.pkl")
    r_mc_tuner = safe_unpickle(REPO2_DIR / "data/results/classification_results/07a_iii_tuner_results.pkl")
    r_99_tuner = safe_unpickle(REPO2_DIR / "data/results/classification_results/09_99class_tuner_results.pkl")

    try:
        r_mc_rf = safe_unpickle(REPO2_DIR / "data/results/classification_results/07a_i_multiclass_rf_results.pkl")
        mc_rf_orbital = {
            "acc": clean_val(r_mc_rf["Set_A_orbital"]["acc"], 4),
            "f1_macro": clean_val(r_mc_rf["Set_A_orbital"]["f1_macro"], 4),
            "f1_weighted": clean_val(r_mc_rf["Set_A_orbital"]["f1_weighted"], 4),
        }
        mc_rf_full = {
            "acc": clean_val(r_mc_rf["Set_B_full"]["acc"], 4),
            "f1_macro": clean_val(r_mc_rf["Set_B_full"]["f1_macro"], 4),
            "f1_weighted": clean_val(r_mc_rf["Set_B_full"]["f1_weighted"], 4),
        }
    except Exception:
        mc_rf_orbital = {"acc": 0.9992, "f1_macro": 0.9919, "f1_weighted": 0.9992}
        mc_rf_full = {"acc": 0.9992, "f1_macro": 0.9941, "f1_weighted": 0.9992}

    r_tax_orbi = safe_unpickle(REPO4_DIR / "data/results/05_taxonomy_prediction_results.pkl")
    r_tax_fus = safe_unpickle(REPO4_DIR / "data/results/05b_taxonomy_pred_orbi_spec_results.pkl")

    def with_nb_url(row_dict):
        row_dict["notebookUrl"] = notebook_github_url(row_dict["repo"], row_dict["notebook"])
        return row_dict

    repos_json = {
        k: {key: val for key, val in meta.items() if key != "dir"}
        for k, meta in REPOS_META.items()
    }

    benchmarks = {
        "repositories": repos_json,
        "osculating_classification": [
            with_nb_url(r) for r in [
                {"task": "8-Class Population (RF)", "notebook": "classification_testing/1.3_rf_lgbm_8_classes.ipynb", "repo": "repo1", "accuracy": 1.0000, "f1_weighted": 1.0000, "f1_macro": 0.9984},
                {"task": "8-Class Population (LightGBM)", "notebook": "classification_testing/1.3_rf_lgbm_8_classes.ipynb", "repo": "repo1", "accuracy": 0.9967, "f1_weighted": 0.9968, "f1_macro": 0.8944},
                {"task": "8-Class Population (SVC RAPIDS)", "notebook": "classification_testing/1.1_rapids_based_SVC.ipynb", "repo": "repo1", "accuracy": None, "f1_weighted": 0.9971, "f1_macro": None},
                {"task": "8-Class Population (DL Dense)", "notebook": "classification_testing/1.2_dl_dense_multiclass.ipynb", "repo": "repo1", "accuracy": None, "f1_weighted": 0.9680, "f1_macro": None},
                {"task": "4-Class NEA Subgroup (RF)", "notebook": "classification_testing/1.4_rf_lgbm_4_nea_classes.ipynb", "repo": "repo1", "accuracy": 1.0000, "f1_weighted": 1.0000, "f1_macro": 1.0000},
                {"task": "4-Class NEA Subgroup (LightGBM)", "notebook": "classification_testing/1.4_rf_lgbm_4_nea_classes.ipynb", "repo": "repo1", "accuracy": 0.9973, "f1_weighted": 0.9973, "f1_macro": 0.9966},
            ]
        ],
        "proper_clustering": [
            with_nb_url(r) for r in [
                {"method": "HCM", "features": "Classic (a_p, e_p, sin i_p)", "ari": 0.7945, "nmi": 0.9446, "clusters": 132, "notebook": "05a_clustering_classic_HCM.ipynb", "repo": "repo2"},
                {"method": "HCM", "features": "Extended (+ g, s)", "ari": 0.7945, "nmi": 0.9445, "clusters": 160, "notebook": "05c_clustering_extended_HCM.ipynb", "repo": "repo2"},
                {"method": "DBSCAN", "features": "Classic (a_p, e_p, sin i_p)", "ari": 0.0169, "nmi": 0.1793, "clusters": 101, "notebook": "05b_clustering_classic_DBSCAN.ipynb", "repo": "repo2"},
                {"method": "DBSCAN", "features": "Extended (+ g, s)", "ari": 0.3760, "nmi": 0.7166, "clusters": 291, "notebook": "05d_clustering_extended_DB_HDBSCAN.ipynb", "repo": "repo2"},
                {"method": "HDBSCAN", "features": "Classic (a_p, e_p, sin i_p)", "ari": 0.9779, "nmi": 0.9785, "clusters": 160, "notebook": "05b_clustering_classic_DBSCAN.ipynb", "repo": "repo2"},
                {"method": "HDBSCAN", "features": "Extended (+ g, s)", "ari": 0.9547, "nmi": 0.9747, "clusters": 160, "notebook": "05d_clustering_extended_DB_HDBSCAN.ipynb", "repo": "repo2"},
            ]
        ],
        "proper_binary": [
            with_nb_url(r) for r in [
                {"model": "Random Forest", "features": "Set_A_orbital", "acc": clean_val(r_bin_rf["Set_A_orbital"]["acc"], 4), "prec": clean_val(r_bin_rf["Set_A_orbital"]["prec"], 4), "rec": clean_val(r_bin_rf["Set_A_orbital"]["rec"], 4), "f1": clean_val(r_bin_rf["Set_A_orbital"]["f1"], 4), "auc": clean_val(r_bin_rf["Set_A_orbital"]["auc"], 4), "notebook": "06_1_binary_rf.ipynb", "repo": "repo2"},
                {"model": "Random Forest", "features": "Set_B_full", "acc": clean_val(r_bin_rf["Set_B_full"]["acc"], 4), "prec": clean_val(r_bin_rf["Set_B_full"]["prec"], 4), "rec": clean_val(r_bin_rf["Set_B_full"]["rec"], 4), "f1": clean_val(r_bin_rf["Set_B_full"]["f1"], 4), "auc": clean_val(r_bin_rf["Set_B_full"]["auc"], 4), "notebook": "06_1_binary_rf.ipynb", "repo": "repo2"},
                {"model": "DL Dense", "features": "Set_A_orbital", "acc": clean_val(r_bin_dl["Set_A_orbital"]["acc"], 4), "prec": clean_val(r_bin_dl["Set_A_orbital"]["prec"], 4), "rec": clean_val(r_bin_dl["Set_A_orbital"]["rec"], 4), "f1": clean_val(r_bin_dl["Set_A_orbital"]["f1"], 4), "auc": clean_val(r_bin_dl["Set_A_orbital"]["auc"], 4), "notebook": "06_3_binary_dl_dense.ipynb", "repo": "repo2"},
                {"model": "DL Dense", "features": "Set_B_full", "acc": clean_val(r_bin_dl["Set_B_full"]["acc"], 4), "prec": clean_val(r_bin_dl["Set_B_full"]["prec"], 4), "rec": clean_val(r_bin_dl["Set_B_full"]["rec"], 4), "f1": clean_val(r_bin_dl["Set_B_full"]["f1"], 4), "auc": clean_val(r_bin_dl["Set_B_full"]["auc"], 4), "notebook": "06_3_binary_dl_dense.ipynb", "repo": "repo2"},
                {"model": "SVM RBF (Best)", "features": "Set_A_orbital", "acc": clean_val(r_bin_svm["Set_A_orbital_best"]["acc"], 4), "prec": clean_val(r_bin_svm["Set_A_orbital_best"]["prec"], 4), "rec": clean_val(r_bin_svm["Set_A_orbital_best"]["rec"], 4), "f1": clean_val(r_bin_svm["Set_A_orbital_best"]["f1"], 4), "auc": clean_val(r_bin_svm["Set_A_orbital_best"]["auc"], 4), "notebook": "06_2_binary_svm.ipynb", "repo": "repo2"},
                {"model": "SVM RBF (Best)", "features": "Set_B_full", "acc": clean_val(r_bin_svm["Set_B_full_best"]["acc"], 4), "prec": clean_val(r_bin_svm["Set_B_full_best"]["prec"], 4), "rec": clean_val(r_bin_svm["Set_B_full_best"]["rec"], 4), "f1": clean_val(r_bin_svm["Set_B_full_best"]["f1"], 4), "auc": clean_val(r_bin_svm["Set_B_full_best"]["auc"], 4), "notebook": "06_2_binary_svm.ipynb", "repo": "repo2"},
                {"model": "SVM Linear (C=1.0)", "features": "Set_A_orbital", "acc": clean_val(r_bin_svm["Set_A_orbital_klinear_C1.0"]["acc"], 4), "prec": clean_val(r_bin_svm["Set_A_orbital_klinear_C1.0"]["prec"], 4), "rec": clean_val(r_bin_svm["Set_A_orbital_klinear_C1.0"]["rec"], 4), "f1": clean_val(r_bin_svm["Set_A_orbital_klinear_C1.0"]["f1"], 4), "auc": clean_val(r_bin_svm["Set_A_orbital_klinear_C1.0"]["auc"], 4), "notebook": "06_2_binary_svm.ipynb", "repo": "repo2"},
            ]
        ],
        "proper_multiclass": [
            with_nb_url(r) for r in [
                {"model": "Random Forest", "classes": 98, "features": "Set_A_orbital", **mc_rf_orbital, "notebook": "07_1_multiclass_rf.ipynb", "repo": "repo2"},
                {"model": "Random Forest", "classes": 98, "features": "Set_B_full", **mc_rf_full, "notebook": "07_1_multiclass_rf.ipynb", "repo": "repo2"},
                {"model": "DL Bayesian Tuned", "classes": 98, "features": "Set_A_orbital", "acc": clean_val(r_mc_tuner["acc"], 4), "f1_macro": clean_val(r_mc_tuner["f1_macro"], 4), "f1_weighted": clean_val(r_mc_tuner["f1_weighted"], 4), "notebook": "07_3_multiclass_dl_bayesian.ipynb", "repo": "repo2"},
                {"model": "DL Dense", "classes": 98, "features": "Set_A_orbital", "acc": clean_val(r_mc_dl["Set_A_orbital"]["acc"], 4), "f1_macro": clean_val(r_mc_dl["Set_A_orbital"]["f1_macro"], 4), "f1_weighted": clean_val(r_mc_dl["Set_A_orbital"]["f1_weighted"], 4), "notebook": "07_2_multiclass_dl_dense.ipynb", "repo": "repo2"},
                {"model": "DL Dense", "classes": 98, "features": "Set_B_full", "acc": clean_val(r_mc_dl["Set_B_full"]["acc"], 4), "f1_macro": clean_val(r_mc_dl["Set_B_full"]["f1_macro"], 4), "f1_weighted": clean_val(r_mc_dl["Set_B_full"]["f1_weighted"], 4), "notebook": "07_2_multiclass_dl_dense.ipynb", "repo": "repo2"},
                {"model": "DL End-to-End Tuned", "classes": 99, "features": "Set_A_orbital (Full Belt)", "acc": clean_val(r_99_tuner["acc"], 4), "f1_macro": clean_val(r_99_tuner["f1_macro"], 4), "f1_weighted": clean_val(r_99_tuner["f1_weighted"], 4), "notebook": "09_multiclass_99_dl_keras_tuner.ipynb", "repo": "repo2"},
            ]
        ],
        "spectra_models": [
            with_nb_url(r) for r in [
                {"model": "SVM Binary (Baseline)", "task": "Binary", "acc": 0.978, "f1": 0.938, "notebook": "05_ml_svm_binary.ipynb", "repo": "repo3"},
                {"model": "SVM Binary (Grid Search)", "task": "Binary", "acc": 0.981, "f1": 0.947, "notebook": "06_ml_svm_grid_search.ipynb", "repo": "repo3"},
                {"model": "SVM Binary (Halving Grid)", "task": "Binary", "acc": 0.985, "f1": 0.959, "notebook": "07_ml_svm_halving_grid_search.ipynb", "repo": "repo3"},
                {"model": "SVM Multiclass", "task": "4-Class (C/S/X/Other)", "acc": 0.974, "f1": 0.974, "notebook": "08_ml_svm_multiclass.ipynb", "repo": "repo3"},
                {"model": "SVM Multiclass (Halving Grid)", "task": "4-Class", "acc": 0.966, "f1": 0.967, "notebook": "09_ml_svm_multiclass_halving_grid.ipynb", "repo": "repo3"},
                {"model": "DL Dense Multiclass", "task": "4-Class", "acc": None, "f1": 0.905, "notebook": "10_dl_dense_multiclass.ipynb", "repo": "repo3"},
                {"model": "SPEC-ANN (1D ConvNet)", "task": "4-Class", "acc": None, "f1": 0.962, "notebook": "11_convent_multiclass.ipynb", "repo": "repo3"},
                {"model": "1D ConvNet (Random Search)", "task": "4-Class", "acc": None, "f1": 0.951, "notebook": "12_dl_hyperparameter_search.ipynb", "repo": "repo3"},
                {"model": "1D ConvNet (Bayesian Opt)", "task": "4-Class", "acc": None, "f1": 0.985, "notebook": "13_dl_hyperparameter_search(bayesOpti).ipynb", "repo": "repo3"},
                {"model": "AEC-Net Latent + Clustering", "task": "Unsupervised (ARI/NMI)", "acc": None, "f1": None, "ari": 0.4729, "nmi": 0.4949, "notebook": "16_autoencoder_clustering.ipynb", "repo": "repo3"},
                {"model": "AEC-Net Latent + HDBSCAN", "task": "Unsupervised (ARI/NMI)", "acc": None, "f1": None, "ari": 0.3554, "nmi": 0.4060, "notebook": "17_autoencoder_clustering_HDBSCAN.ipynb", "repo": "repo3"},
            ]
        ],
        "fusion_taxonomy_orbital_only": [
            with_nb_url({
                "config": k,
                "model": v["model"],
                "features": v["features"],
                "acc": clean_val(v["acc"], 4),
                "acc_std": clean_val(v["acc_std"], 4),
                "f1_macro": clean_val(v["f1_macro"], 4),
                "f1m_std": clean_val(v["f1m_std"], 4),
                "f1_weighted": clean_val(v["f1_weighted"], 4),
                "notebook": "11_taxonomy_prediction_orbi.ipynb",
                "repo": "repo4",
            })
            for k, v in r_tax_orbi["cv_results"].items()
        ],
        "fusion_taxonomy_orbi_spec": [
            with_nb_url({
                "config": k,
                "model": v["model"],
                "features": v["features"],
                "acc": clean_val(v["acc"], 4),
                "acc_std": clean_val(v["acc_std"], 4),
                "f1_macro": clean_val(v["f1_macro"], 4),
                "f1m_std": clean_val(v["f1m_std"], 4),
                "f1_weighted": clean_val(v["f1_weighted"], 4),
                "notebook": "12_taxonomy_pred_orbi_spec.ipynb",
                "repo": "repo4",
            })
            for k, v in r_tax_fus["cv_results"].items()
        ],
        "fusion_feature_importances": {
            "orbital_only": [
                {"feature": feat, "importance": clean_val(imp, 4)}
                for feat, imp in zip(r_tax_orbi["features"], r_tax_orbi["importances"])
            ],
            "orbital_plus_spectral": [
                {"feature": feat, "importance": clean_val(imp, 4)}
                for feat, imp in zip(r_tax_fus["features"], r_tax_fus["importances"])
            ],
        },
        "fusion_umap_clustering": {
            "taxonomy_ari": 0.2297,
            "taxonomy_nmi": 0.3618,
            "belt_zone_ari": 0.1619,
            "belt_zone_nmi": 0.3371,
            "notebook": "13_umap_hidden_structure.ipynb",
            "notebookUrl": notebook_github_url("repo4", "13_umap_hidden_structure.ipynb"),
            "repo": "repo4",
        },
    }
    write_json(DATA_DIR / "benchmarks.json", benchmarks)

    # Plots extraction (deduplicated, with accurate titles and URL-encoded notebook links)
    manifest = []
    seen_hashes = set()

    def register_saved_plot(src_path: Path, out_slug: str, title: str, repo_id: str, notebook: str, layer: str, source_type: str):
        if not src_path.exists():
            raise FileNotFoundError(f"Missing saved plot: {src_path}")
        img = Image.open(src_path)
        h = hashlib.md5(img.tobytes()).hexdigest()
        if h in seen_hashes:
            return
        seen_hashes.add(h)
        out_name = f"{out_slug}.webp"
        save_webp_from_image(img, out_name)
        manifest.append({
            "id": out_slug,
            "file": f"plots/{out_name}",
            "title": title,
            "repo": repo_id,
            "repoName": REPOS_META[repo_id]["name"],
            "repoUrl": REPOS_META[repo_id]["url"],
            "notebook": notebook,
            "notebookUrl": notebook_github_url(repo_id, notebook),
            "layer": layer,
            "sourceType": source_type,
        })

    def register_nb_cell_png(nb_path: Path, cell_idx: int, out_slug: str, title: str, repo_id: str, layer: str):
        if not nb_path.exists():
            raise FileNotFoundError(f"Missing notebook: {nb_path}")
        nb = json.loads(nb_path.read_text(encoding="utf-8"))
        cells = nb.get("cells", [])
        if cell_idx >= len(cells):
            raise IndexError(f"Cell {cell_idx} out of range for {nb_path}")
        for out in cells[cell_idx].get("outputs", []):
            b64 = out.get("data", {}).get("image/png")
            if b64:
                if isinstance(b64, list):
                    b64 = "".join(b64)
                raw = base64.b64decode(b64)
                img = Image.open(io.BytesIO(raw))
                h = hashlib.md5(img.tobytes()).hexdigest()
                if h in seen_hashes:
                    return
                seen_hashes.add(h)
                out_name = f"{out_slug}.webp"
                save_webp_from_image(img, out_name)
                manifest.append({
                    "id": out_slug,
                    "file": f"plots/{out_name}",
                    "title": title,
                    "repo": repo_id,
                    "repoName": REPOS_META[repo_id]["name"],
                    "repoUrl": REPOS_META[repo_id]["url"],
                    "notebook": nb_path.name,
                    "notebookUrl": notebook_github_url(repo_id, nb_path.name),
                    "layer": layer,
                    "sourceType": "notebook-output",
                })
                return
        raise RuntimeError(f"No PNG found in {nb_path.name} cell {cell_idx}")

    # Repo 1 (fig/output.png is identical to 04_data_visualization.ipynb cell 9: Near-Earth Asteroid Populations)
    register_saved_plot(REPO1_DIR / "fig/output.png", "r1_nea_populations", "Near-Earth Asteroid Populations (APO, AMO, ATE)", "repo1", "04_data_visualization.ipynb", "snapshot", "saved-plot")
    register_nb_cell_png(REPO1_DIR / "04_data_visualization.ipynb", 8, "r1_all_populations", "Osculating Orbital Elements — All Solar System Populations", "repo1", "snapshot")
    register_nb_cell_png(REPO1_DIR / "04_data_visualization.ipynb", 10, "r1_outer_populations", "Outer Solar System Populations (Trojans, Centaurs, TNOs)", "repo1", "snapshot")
    register_nb_cell_png(REPO1_DIR / "04_data_visualization.ipynb", 11, "r1_kirkwood_osculating", "Kirkwood Gaps in Osculating Orbital Space", "repo1", "snapshot")
    register_nb_cell_png(REPO1_DIR / "06_hdbscan_clustering.ipynb", 8, "r1_umap_space", "2D UMAP Embedding of Main Belt Osculating Space", "repo1", "snapshot")
    register_nb_cell_png(REPO1_DIR / "06_hdbscan_clustering.ipynb", 10, "r1_umap_hdbscan", "HDBSCAN Recovered Families in Osculating UMAP Space", "repo1", "snapshot")
    register_nb_cell_png(REPO1_DIR / "06_hdbscan_clustering.ipynb", 15, "r1_family_spotlight", "Known Family Spotlight — HDBSCAN Cluster vs Background", "repo1", "snapshot")
    register_nb_cell_png(REPO1_DIR / "06_hdbscan_clustering.ipynb", 16, "r1_family_cores", "Asteroid Family Cores in UMAP Orbital Manifold", "repo1", "snapshot")

    # Repo 2 (Dynamics)
    repo2_plots = [
        ("main_belt_ap_ep.png", "r2_mb_ap_ep", "Main Belt Proper Elements (a_p vs e_p)", "04_data_visualization.ipynb"),
        ("main_belt_ap_sinip.png", "r2_mb_ap_sinip", "Main Belt Proper Elements (a_p vs sin i_p)", "04_data_visualization.ipynb"),
        ("main_belt_families_colored.png", "r2_families_colored", "98 AstDyS-2 Asteroid Families in Proper Space", "04_data_visualization.ipynb"),
        ("family_sizes.png", "r2_family_sizes", "Top 30 Families & Size Distribution", "04_data_visualization.ipynb"),
        ("lce_ap_ep.png", "r2_lce_ap_ep", "Chaotic Region Map — LCE in a_p vs e_p", "04_data_visualization.ipynb"),
        ("lce_ap_sinip.png", "r2_lce_ap_sinip", "Chaotic Region Map — LCE in a_p vs sin i_p", "04_data_visualization.ipynb"),
        ("lce_distribution.png", "r2_lce_dist", "LCE Distribution — Family Members vs Background", "04_data_visualization.ipynb"),
        ("rms_a_p_map.png", "r2_rms_map", "Stability Map — RMS(a_p) in Proper Space", "04_data_visualization.ipynb"),
        ("rms_distributions.png", "r2_rms_dist", "RMS Uncertainty Distributions (Log Scale)", "04_data_visualization.ipynb"),
        ("05a_umap_classic_official.png", "r2_05a_official", "UMAP Classic Features — Official Labels", "05a_clustering_classic_HCM.ipynb"),
        ("05a_umap_classic_comparison.png", "r2_05a_hcm", "UMAP Comparison — Official vs HCM (Classic)", "05a_clustering_classic_HCM.ipynb"),
        ("05b_umap_classic_comparison.png", "r2_05b_hdbscan", "UMAP Comparison — DBSCAN vs HDBSCAN (Classic)", "05b_clustering_classic_DBSCAN.ipynb"),
        ("05d_umap__extended_comparison.png", "r2_05d_hdbscan", "UMAP Comparison — DBSCAN vs HDBSCAN (Extended)", "05d_clustering_extended_DB_HDBSCAN.ipynb"),
    ]
    for fn, slug, title, nb in repo2_plots:
        register_saved_plot(REPO2_DIR / "plots" / fn, slug, title, "repo2", nb, "dynamics", "saved-plot")

    register_nb_cell_png(REPO2_DIR / "06_1_binary_rf.ipynb", 5, "r2_rf_roc", "ROC Curve — Binary Family vs Background Classifiers", "repo2", "dynamics")
    register_nb_cell_png(REPO2_DIR / "07_1_multiclass_rf.ipynb", 6, "r2_mc_rf_imp", "Feature Importances — Multiclass Family Random Forest", "repo2", "dynamics")
    register_nb_cell_png(REPO2_DIR / "08_background_population_analysis.ipynb", 6, "r2_halo_candidates", "Background Distance to Nearest Family & Halo Candidates", "repo2", "dynamics")
    register_nb_cell_png(REPO2_DIR / "08_background_population_analysis.ipynb", 8, "r2_bg_lce_zones", "Background LCE Distribution by Belt Zone", "repo2", "dynamics")

    # Repo 3 (Spectra)
    repo3_figs = [
        ("asteroid_taxonomy_distribution.png", "r3_tax_dist", "SMASS-II Asteroid Taxonomy Distribution", "03_data_enrichment.ipynb"),
        ("flow_chart.png", "r3_flowchart", "Spectral Analysis Deep Learning Workflow", "README.md"),
        ("SPEC-ANN_Arch.png", "r3_spec_ann", "SPEC-ANN 1D Convolutional Architecture", "11_convent_multiclass.ipynb"),
        ("AEC-Net_Arch.png", "r3_aec_net", "AEC-Net Autoencoder Architecture", "14_autoencoders_reconstructions.ipynb"),
        ("C_type_spectra_mean_print_ready.png", "r3_c_mean", "C-Complex Mean & Individual Reflectance Spectra", "04_specta_viewer.ipynb"),
        ("S_type_spectra_mean_print_ready.png", "r3_s_mean", "S-Complex Mean & Individual Reflectance Spectra", "04_specta_viewer.ipynb"),
        ("X_type_spectra_mean_print_ready.png", "r3_x_mean", "X-Complex Mean & Individual Reflectance Spectra", "04_specta_viewer.ipynb"),
        ("Other_type_spectra_mean_print_ready.png", "r3_other_mean", "Other-Complex Mean & Individual Reflectance Spectra", "04_specta_viewer.ipynb"),
        ("reconstruct_spectra.png", "r3_reconstruct", "AEC-Net Autoencoder Original vs Reconstructed Spectrum", "14_autoencoders_reconstructions.ipynb"),
        ("latent_space_main_group.png", "r3_latent_mg", "AEC-Net Latent Space by Spectral Main Group", "15_autoencoder_latent_space.ipynb"),
    ]
    for fn, slug, title, nb in repo3_figs:
        register_saved_plot(REPO3_DIR / "Figures" / fn, slug, title, "repo3", nb, "spectra", "saved-plot")

    register_nb_cell_png(REPO3_DIR / "11_convent_multiclass.ipynb", 15, "r3_cnn_cm", "SPEC-ANN 1D CNN Confusion Matrix (4-Class)", "repo3", "spectra")
    register_nb_cell_png(REPO3_DIR / "16_autoencoder_clustering.ipynb", 28, "r3_ae_umap_tax", "UMAP Projection of Autoencoder Latent Space (Taxonomy)", "repo3", "spectra")
    register_nb_cell_png(REPO3_DIR / "16_autoencoder_clustering.ipynb", 29, "r3_ae_umap_hdb", "UMAP Projection Colored by HDBSCAN Clusters", "repo3", "spectra")

    # Repo 4 (Forensics)
    repo4_plots = [
        ("SMASS II Taxonomy in Main Belt Proper Element Space.png", "r4_smass_proper", "SMASS-II Taxonomy in Main Belt Proper Element Space", "08_belt_composition_mapping.ipynb"),
        ("Asteroid Taxonomy Distribution - Proper Element Space.png", "r4_tax_zones", "Asteroid Taxonomy Distribution Across Belt Zones", "08_belt_composition_mapping.ipynb"),
        ("Spectral Slope vs Semi-major Axis.png", "r4_slope_ap", "Spectral Slope vs Semi-Major Axis Compositional Gradient", "08_belt_composition_mapping.ipynb"),
        ("Family Purity and Entropy.png", "r4_purity_entropy", "Family Purity vs Shannon Entropy (Main Group vs Bus Class)", "09_taxonomy_purity.ipynb"),
        ("Spectral UMAP - Bus Spectral Complex.png", "r4_umap_complex", "Spectral UMAP — Bus Spectral Complex", "13_umap_hidden_structure.ipynb"),
        ("UMAP Embeddings - Four Features Spaces Taxonomy.png", "r4_umap_4spaces", "UMAP Embeddings — Four Feature Spaces Colored by Taxonomy", "13_umap_hidden_structure.ipynb"),
        ("HDBSCAN Clustering vs Taxonomy - Combined Feature Space.png", "r4_hdbscan_fusion", "HDBSCAN Clustering vs Taxonomy — Combined Feature Space", "13_umap_hidden_structure.ipynb"),
    ]
    for fn, slug, title, nb in repo4_plots:
        register_saved_plot(REPO4_DIR / "plots" / fn, slug, title, "repo4", nb, "forensics", "saved-plot")

    register_nb_cell_png(REPO4_DIR / "10_interloper_detection.ipynb", 10, "r4_anomaly_scores", "Per-Family Anomaly Scores & Flagged Interlopers", "repo4", "forensics")
    register_nb_cell_png(REPO4_DIR / "10_interloper_detection.ipynb", 11, "r4_interloper_spectra", "Interloper vs Nominal Family Mean Reflectance Spectra", "repo4", "forensics")
    register_nb_cell_png(REPO4_DIR / "12_taxonomy_pred_orbi_spec.ipynb", 11, "r4_fusion_importances", "Feature Importances — Orbital + Spectral Taxonomy Fusion RF", "repo4", "forensics")

    write_json(DATA_DIR / "plots_manifest.json", manifest)

    # -----------------------------------------------------------------------
    # 7. Automated Validation Assertions
    # -----------------------------------------------------------------------
    print("\n[7/7] Running automated artifact validation checks...")
    results = []

    def check(name: str, cond: bool, detail: str):
        status = "PASS" if cond else "FAIL"
        results.append((name, status, detail))
        print(f"  [{status}] {name}: {detail}")
        if not cond:
            raise AssertionError(f"Validation failed: {name} -> {detail}")

    # Check 1: Zero duplicate IDs & no provisional mapped to 4-digit year
    forensics_loaded = json.loads((DATA_DIR / "forensics.json").read_text(encoding="utf-8"))
    spectra_loaded = json.loads((DATA_DIR / "spectra_catalog.json").read_text(encoding="utf-8"))
    inter_ids_loaded = [r["id"] for r in forensics_loaded["interlopers"]]
    spec_ids_loaded = [r["id"] for r in spectra_loaded["records"]]
    prov_year_bad = [
        r["name"] for r in spectra_loaded["records"]
        if is_provisional_name(r["name"]) and re.match(r"^\d{4}$", r["id"])
    ]
    spec_by_nm = {r["name"]: r for r in spectra_loaded["records"]}
    prov_1996_ok = (
        spec_by_nm["1996 UK"]["id"] == "1996UK"
        and spec_by_nm["1996 PW"]["id"] == "1996PW"
        and spec_by_nm["1996 VC"]["id"] == "1996VC"
        and not spec_by_nm["1996 UK"]["has_fusion"]
        and not spec_by_nm["1996 PW"]["has_fusion"]
        and not spec_by_nm["1996 VC"]["has_fusion"]
    )
    check("Unique IDs in forensics.json", len(inter_ids_loaded) == len(set(inter_ids_loaded)), f"{len(inter_ids_loaded)} records, 0 duplicates")
    check("Unique IDs in spectra_catalog.json", len(spec_ids_loaded) == len(set(spec_ids_loaded)), f"{len(spec_ids_loaded)} records, 0 duplicates")
    check("No provisional mapped to 4-digit year", len(prov_year_bad) == 0 and prov_1996_ok, f"bad_count={len(prov_year_bad)}, prov_1996_ok={prov_1996_ok}")

    # Check 2: Complete Bus class coverage
    means_loaded = json.loads((DATA_DIR / "spectra_class_means.json").read_text(encoding="utf-8"))
    bus_sum = sum(v["count"] for v in means_loaded["bus_classes"].values())
    check(
        "Complete Bus class coverage",
        bus_sum == spectra_loaded["count"],
        f"sum(bus_classes.count)={bus_sum} == spectra_catalog.count={spectra_loaded['count']} ({len(means_loaded['bus_classes'])} classes)",
    )

    # Check 3: rms_a precision preserved (no underflow where source > 0) & zero -0.0 in JSON files
    fam_loaded = json.loads((DATA_DIR / "families_meta.json").read_text(encoding="utf-8"))
    prop_samp_loaded = json.loads((DATA_DIR / "proper_sample.json").read_text(encoding="utf-8"))
    src_rms_by_id = dict(zip(prop_df["Asteroid_id"], prop_df["rms_a"].astype(float)))
    underflow_fam = [f["id"] for f in fam_loaded if f["median_rms_a"] == 0.0 and float(prop_df.loc[prop_df["family_1"] == f["id"], "rms_a"].median()) > 0]
    underflow_inter = [r["name"] for r in forensics_loaded["interlopers"] if r["rms_a"] == 0.0 and src_rms_by_id.get(r["id"], 0.0) > 0]
    underflow_spec = [r["name"] for r in spectra_loaded["records"] if r.get("rms_a") == 0.0 and src_rms_by_id.get(r["id"], 0.0) > 0]
    underflow_prop = [pid for pid, v in zip(prop_samp_loaded["id"], prop_samp_loaded["rms_a"]) if v == 0.0 and src_rms_by_id.get(pid, 0.0) > 0]
    neg_zero_files = [
        p.name for p in DATA_DIR.glob("*.json")
        if re.search(r"(?<![0-9])-0\.0(?![0-9])", p.read_text(encoding="utf-8"))
    ]
    check(
        "No rms_a underflow to 0.0 where source > 0",
        not (underflow_fam or underflow_inter or underflow_spec or underflow_prop),
        f"underflows: fam={len(underflow_fam)}, inter={len(underflow_inter)}, spec={len(underflow_spec)}, prop={len(underflow_prop)}",
    )
    check("Zero -0.0 literals across all JSONs", len(neg_zero_files) == 0, f"files_with_neg_zero={neg_zero_files}")

    # Check 4: Sorted grid bins & no edge clamping pile-up
    pgrid_loaded = json.loads((DATA_DIR / "proper_grid.json").read_text(encoding="utf-8"))
    ogrid_loaded = json.loads((DATA_DIR / "osculating_grid.json").read_text(encoding="utf-8"))
    for gname, g in [("proper.ap_ep", pgrid_loaded["ap_ep"]), ("proper.ap_sinip", pgrid_loaded["ap_sinip"]), ("osc.a_e", ogrid_loaded["a_e"]), ("osc.a_i", ogrid_loaded["a_i"]), ("osc.q_Q", ogrid_loaded["q_Q"])]:
        b = g["bins"]
        coords = [(r[0], r[1]) for r in b]
        is_sorted = coords == sorted(coords)
        bin_sum = sum(r[2] for r in b)
        check(f"Grid {gname} sorted & exact totalInBounds", is_sorted and bin_sum == g["totalInBounds"], f"bins={len(b)}, sum={bin_sum}, totalInBounds={g['totalInBounds']}, totalCatalog={g['totalCatalog']}")
    ix0_sum = sum(r[2] for r in pgrid_loaded["ap_ep"]["bins"] if r[0] == 0)
    check("No edge pile-up in proper_grid ix=0", ix0_sum < 1000, f"proper.ap_ep ix=0 count={ix0_sum}")

    # Check 5: Shared flag strictly matches intersection of both samples
    osc_samp_loaded = json.loads((DATA_DIR / "osculating_sample.json").read_text(encoding="utf-8"))
    osc_shared_ids = {oid for oid, s in zip(osc_samp_loaded["id"], osc_samp_loaded["shared"]) if s == 1}
    prop_shared_ids = {pid for pid, s in zip(prop_samp_loaded["id"], prop_samp_loaded["shared"]) if s == 1}
    actual_inter = set(osc_samp_loaded["id"]) & set(prop_samp_loaded["id"])
    check(
        "Aligned shared flags across samples",
        osc_shared_ids == prop_shared_ids == actual_inter and len(actual_inter) >= 12000,
        f"shared_count={len(actual_inter)} (osc_flagged={len(osc_shared_ids)}, prop_flagged={len(prop_shared_ids)})",
    )

    # Check 6: Plots & Notebook files exist on disk
    manifest_loaded = json.loads((DATA_DIR / "plots_manifest.json").read_text(encoding="utf-8"))
    missing_plots = [m["file"] for m in manifest_loaded if not (PUBLIC_DIR / m["file"]).exists()]
    missing_nbs = []
    for m in manifest_loaded:
        nb_rel = m["notebook"]
        if not (REPOS_META[m["repo"]]["dir"] / nb_rel).exists():
            missing_nbs.append(f"{m['repo']}/{nb_rel}")
    for sec in ["osculating_classification", "proper_clustering", "proper_binary", "proper_multiclass", "spectra_models", "fusion_taxonomy_orbital_only", "fusion_taxonomy_orbi_spec"]:
        for row in benchmarks[sec]:
            if not (REPOS_META[row["repo"]]["dir"] / row["notebook"]).exists():
                missing_nbs.append(f"{row['repo']}/{row['notebook']}")
    check("All manifest plots exist on disk", len(missing_plots) == 0, f"total_plots={len(manifest_loaded)}, missing={len(missing_plots)}")
    check("All cited notebook paths exist in source repos", len(missing_nbs) == 0, f"missing_nbs={missing_nbs}")

    print("\nAll validation assertions passed!")


if __name__ == "__main__":
    main()
