# -*- coding: utf-8 -*-
"""Constrained refit for BFX1 25+25.

- Amp N8: 16 log-spaced PEAK bands inside the usable passband; Q fixed 1.2;
  bounded gains; adjacent-gain smoothness; target smoothed 1/6 oct.
- Cab 35: first HPF + 33 log-spaced PEAK bands + last LPF; Q fixed 1.0;
  bounded gains; smoothness; target smoothed 1/6 oct.
- All targets use 1 kHz common reference (no independent peak normalization).
"""
import json, sys, math, csv
from pathlib import Path
import numpy as np
from scipy.optimize import least_squares

APP = Path(r"C:\Users\FAY\Downloads\APK开发\bfx1app\01_app")
ROOT = Path(r"C:\Users\FAY\Downloads\效果器箱头箱体开发\t3k_20_20261115")
OUT = ROOT / "reports" / "refit25"
TOOLS = Path(r"C:\Users\FAY\Downloads\音箱开发\research\cabinet-ir\tools")
sys.path.insert(0, str(TOOLS))
import cabfit_clean as CF

JSON_BASE = APP / "docs" / "bfx1_25x25_base" / "BFX1_25HEADS_25CABS_BASE.json"
BASE = json.loads(JSON_BASE.read_text(encoding="utf-8"))
HEADS = {h["sourceTag"]: h for h in BASE["amps"]}
CABS = {c["sourceTag"]: c for c in BASE["cabs"]}

# 20+5 primary pairing (high-gain -> closed 4x12 / modern; clean -> open/combo)
PAIRS = {
    "amp-01": "cab-02", "amp-02": "cab-08", "amp-03": "cab-22",
    "amp-04": "cab-17", "amp-05": "cab-18", "amp-06": "cab-09",
    "amp-07": "cab-01", "amp-08": "cab-23", "amp-09": "cab-05",
    "amp-10": "cab-15", "amp-11": "cab-11", "amp-13": "cab-04",
    "amp-14": "cab-20", "amp-15": "cab-07", "amp-16": "cab-14",
    "amp-17": "cab-03", "amp-18": "cab-13", "amp-19": "cab-02",
    "amp-20": "cab-08", "amp-21": "cab-07",
    "amp-12": "cab-06", "bass-amp-02": "cab-12", "bass-amp-03": "bass-cab-04",
    "bass-amp-04": "bass-cab-05", "bass-amp-05": "cab-16",
}


def smooth_frac(fr, y, frac=1 / 6):
    lx = np.log2(fr)
    c = np.concatenate([[0.0], np.cumsum(y)])
    lo = np.searchsorted(lx, lx - frac / 2, side="left")
    hi = np.searchsorted(lx, lx + frac / 2, side="right")
    return (c[hi] - c[lo]) / np.maximum(hi - lo, 1)


def interp_target(f, y, fg):
    z = np.interp(np.log(fg), np.log(f), y)
    z = smooth_frac(fg, z, 1 / 6)
    i1k = np.argmin(np.abs(fg - 1000.0))
    return z - z[i1k]


def fit_gains(fg, target, bands, fixed=0.0, bounds=(-12.0, 6.0), lam=0.25, mu=0.02):
    v0 = np.zeros(len(bands))

    def actual(v):
        out = np.full_like(fg, fixed, dtype=float)
        for (t, f0, q, s), g in zip(bands, v):
            if t in (CF.HPF, CF.LPF, CF.HPF1, CF.LPF1):
                continue
            out += CF.biquad_db(t, f0, g, q, s, fg)
        return out

    def fun(v):
        e = actual(v) - target
        e = np.concatenate([e, lam * np.diff(v) * math.sqrt(len(v)), mu * v * math.sqrt(len(v))])
        return e

    lo = np.full(len(bands), bounds[0])
    hi = np.full(len(bands), bounds[1])
    r = least_squares(fun, v0, bounds=(lo, hi), max_nfev=120, verbose=0)
    return r.x


def make_amp(tag, meta, fg_all):
    j = json.loads((ROOT / "amp_fit_16band" / tag / "pure_16band.json").read_text(encoding="utf-8"))
    f = np.asarray(j["curve"]["freq_hz"], float)
    y = np.asarray(j["curve"]["target_db"], float)
    bass = meta["category"] == "bass"
    fg = np.logspace(np.log10(35 if bass else 50), np.log10(7000 if bass else 8000), 700)
    target = interp_target(f, y, fg)
    n = 16
    centers = np.geomspace(fg[0], fg[-1], n)
    q = 1.2
    bands = [(CF.PEAK, float(c), q, 0.71) for c in centers]
    g = fit_gains(fg, target, bands, bounds=(-9.0, 6.0), lam=0.28, mu=0.02)
    words = CF.encode(bands, g)
    fit = CF.decode_db(words, fg)
    err = fit - target
    return {
        "tag": tag, "category": meta["category"], "kind": "amp",
        "centers_hz": [float(x) for x in centers],
        "q": q, "words": [int(x) for x in words],
        "bands": [{"type": "PEAK", "freq_hz": float(c), "gain_db": float(gg), "q": q}
                  for c, gg in zip(centers, g)],
        "accuracy": {"mae_db": float(np.mean(np.abs(err))), "max_db": float(np.max(np.abs(err)))},
        "curve": {"freq_hz": [float(x) for x in fg],
                  "target_db": [float(x) for x in target],
                  "fit_db": [float(x) for x in fit]},
        "target": "1k ref, 1/6 oct, constrained 16-band",
    }


def make_cab(tag, meta, fg_all):
    j = json.loads((ROOT / "peq" / tag / "pure_35band.json").read_text(encoding="utf-8"))
    f = np.asarray(j["curve"]["freq_hz"], float)
    y = np.asarray(j["curve"]["target_db"], float)
    bass = meta["category"] == "bass"
    fg = np.logspace(np.log10(30), np.log10(16000), 760)
    target = interp_target(f, y, fg)
    hpf_hz = 32.0 if bass else 30.0
    lpf_hz = 12000.0 if bass else 16000.0
    n_peak = 33
    peaks = np.geomspace(35 if bass else 40, 11000 if bass else 14000, n_peak)
    bands = [(CF.HPF, hpf_hz, 0.71, 0.71)] + [(CF.PEAK, float(c), 1.0, 0.71) for c in peaks] + [(CF.LPF, lpf_hz, 0.71, 0.71)]
    fixed = (CF.biquad_db(CF.HPF, hpf_hz, 0, 0.71, 0.71, fg)
             + CF.biquad_db(CF.LPF, lpf_hz, 0, 0.71, 0.71, fg))
    peak_target = target - fixed
    g = fit_gains(fg, peak_target, bands[1:-1], bounds=(-12.0, 6.0), lam=0.30, mu=0.02)
    gains = [0.0] + list(g) + [0.0]
    words = CF.encode(bands, gains)
    fit = CF.decode_db(words, fg)
    err = fit - target
    return {
        "tag": tag, "category": meta["category"], "kind": "cab",
        "words": [int(x) for x in words],
        "bands": [{"type": ["PEAK", "LOW", "HIGH", "PASS", "HPF2", "LPF2", "HPF1", "LPF1"][t],
                   "freq_hz": float(f0), "gain_db": float(gg), "q": float(qq)}
                  for (t, f0, qq, ss), gg in zip(bands, gains)],
        "accuracy": {"mae_db": float(np.mean(np.abs(err))), "max_db": float(np.max(np.abs(err)))},
        "curve": {"freq_hz": [float(x) for x in fg],
                  "target_db": [float(x) for x in target],
                  "fit_db": [float(x) for x in fit]},
        "target": "1k ref, 1/6 oct, constrained 35-band (HPF + peaks + LPF)",
    }


def combined_validate():
    rows = []
    for atag, ctag in PAIRS.items():
        a = json.loads((OUT / "amps" / f"{atag}.json").read_text(encoding="utf-8"))
        c = json.loads((OUT / "cabs" / f"{ctag}.json").read_text(encoding="utf-8"))
        fg = np.logspace(np.log10(30), np.log10(16000), 700)
        fa = np.asarray(a["curve"]["freq_hz"]); ca = np.asarray(a["curve"]["fit_db"])
        fc = np.asarray(c["curve"]["freq_hz"]); cc = np.asarray(c["curve"]["fit_db"])
        combo = np.interp(np.log(fg), np.log(fa), ca) + np.interp(np.log(fg), np.log(fc), cc)
        m = (fg >= 30) & (fg <= 200)
        s = combo[m]
        rows.append({"amp": atag, "cab": ctag, "low_ptp_db": float(np.ptp(s)),
                     "low_min_db": float(s.min()), "low_max_db": float(s.max()),
                     "sign_changes_30_200": int(np.sum(np.diff(np.sign(s)) != 0)),
                     "at60": float(combo[np.argmin(abs(fg - 60))]),
                     "at100": float(combo[np.argmin(abs(fg - 100))]),
                     "at1k": float(combo[np.argmin(abs(fg - 1000))])})
    return rows


def main():
    (OUT / "amps").mkdir(parents=True, exist_ok=True)
    (OUT / "cabs").mkdir(parents=True, exist_ok=True)
    fg = np.logspace(np.log10(20), np.log10(20000), 700)
    for tag, meta in HEADS.items():
        print("amp", tag, flush=True)
        obj = make_amp(tag, meta, fg)
        (OUT / "amps" / f"{tag}.json").write_text(json.dumps(obj, ensure_ascii=False, indent=1), encoding="utf-8")
        print("  MAE", round(obj["accuracy"]["mae_db"], 3), flush=True)
    for tag, meta in CABS.items():
        print("cab", tag, flush=True)
        obj = make_cab(tag, meta, fg)
        (OUT / "cabs" / f"{tag}.json").write_text(json.dumps(obj, ensure_ascii=False, indent=1), encoding="utf-8")
        print("  MAE", round(obj["accuracy"]["mae_db"], 3), flush=True)
    rows = combined_validate()
    with open(OUT / "PAIR_VALIDATION.csv", "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        w.writeheader(); w.writerows(rows)
    print("combined pairs")
    for r in rows:
        print(r)


if __name__ == "__main__":
    main()
