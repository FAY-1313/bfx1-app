"""Regenerate src/data/_def/tone25.ts — "v3" voicing (2026-11-30).

Why (see 优化方案 / analysis 2026-11-30):
  * shipped data (TEST_PACKAGE_20261116 "pre_circuit") used the old unconstrained N8 / cab fits
    (Q up to 8, adjacent +12 / -24 dB bands) instead of the documented constrained v2 fit;
  * post-clip EQ (N8 + cab) was a deep smile: +15..+19 dB at 80-150 Hz, +13..+21 dB at 4-6 kHz and
    still +10..+14 dB at 8-10 kHz relative to 1 kHz -> boomy lows, fizzy / harsh top;
  * almost no shaping before the clippers (N1 = 1st-order HPF 33-83 Hz, N4 all 0 dB).

What this script does (pure stdlib, portable, idempotent):
  inputs  : tools/tone25_src/tone25_20261116_pre_circuit.ts   (frozen copy of the previous tone25.ts:
                                                                metadata, N1/N5 "circuit" bands, clip values)
            docs/bfx1_25x25_base/BFX1_25HEADS_25CABS_BASE.json (constrained v2 fit: N8 16 log-spaced peaks,
                                                                cab = HPF + 33 log-spaced peaks + LPF)
  output  : src/data/_def/tone25.ts

  N8   : v2 bands, gains re-fitted to a *shaped* target (rel. 1 kHz):
           below 300 Hz : anything above +LOW_KNEE is compressed (slope LOW_SLOPE)
           above 1.5 kHz: anything above +PRES_KNEE is compressed (slope PRES_SLOPE)
  CAB  : v2 bands, low bump (below 400 Hz) and presence peak (above 1.5 kHz) compressed the same way,
         and the final LPF moved from
         16 k / 12 k down to CAB_LPF_HZ so clipping harmonics are rolled off like a real speaker.
  N1   : pre-clip HPF corner raised by gain class (high-gain x2.4, crunch x1.7, clean x1.5, bass x1.0).
  N4   : inter-stage shelves now used: low shelf (270 Hz) / high shelf (2.77 kHz) cut by gain class.
  N5, clip values (gain / drive / vol / dc), MASTER: unchanged.

Only the gain / frequency bit-fields of existing words are rewritten, so type / Q / S encodings stay
exactly as the firmware-verified v2 package wrote them.

Run:  python3 tools/gen_tone25_v3.py            (writes tone25.ts and prints a per-pair report)
      python3 tools/gen_tone25_v3.py --check    (report only, no write)
"""
from __future__ import annotations

import cmath
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC_TS = ROOT / "tools/tone25_src/tone25_20261116_pre_circuit.ts"
V2_JSON = ROOT / "docs/bfx1_25x25_base/BFX1_25HEADS_25CABS_BASE.json"
CODEC = ROOT / "src/data/peqCodec.ts"
OUT = ROOT / "src/data/_def/tone25.ts"

FS = 48000.0

# ── voicing rules ────────────────────────────────────────────────────────────
N8_LOW = {"guitar": (3.0, 0.40), "bass": (4.0, 0.50)}      # (knee dB, slope) below 300 Hz
N8_PRES = {"guitar": (9.0, 0.50), "bass": (8.0, 0.50)}     # above 1.5 kHz
CAB_LOW = {"guitar": (6.0, 0.35), "bass": (8.0, 0.40)}     # below 400 Hz
CAB_PRES = {"guitar": (6.0, 0.50), "bass": (6.0, 0.50)}    # above 1.5 kHz
CAB_LPF_HZ = {"guitar": 6500.0, "bass": 5500.0}            # 2nd-order, Q 0.71
N1_HPF_SCALE = {40: 2.4, 25: 1.7, 20: 1.5}                 # by gainLimit (guitar); bass = 1.0
N4_CUT = {40: (-3.0, -2.0), 25: (-2.0, 0.0), 20: (0.0, 0.0)}  # (low shelf dB, high shelf dB); bass = (0, 0)

# ── PEQ codec (mirrors src/data/peqCodec.ts) ─────────────────────────────────
_codec = CODEC.read_text(encoding="utf-8")


def _table(name: str) -> list[float]:
    body = re.search(name + r": number\[\] = \[(.*?)\];", _codec, re.S).group(1)
    return [float(x) for x in body.replace("\n", " ").split(",") if x.strip()]


FREQ, QT, ST = _table("PEQ_FREQ_TABLE"), _table("PEQ_Q_TABLE"), _table("PEQ_S_TABLE")


def dec(w: int) -> dict:
    return {"type": w & 7, "fi": (w >> 3) & 0x1FF, "gi": (w >> 12) & 0xFF, "qi": (w >> 20) & 0x7F, "si": (w >> 27) & 0x1F}


def enc(b: dict) -> int:
    return ((b["type"] & 7) | ((b["fi"] & 0x1FF) << 3) | ((b["gi"] & 0xFF) << 12) | ((b["qi"] & 0x7F) << 20) | ((b["si"] & 0x1F) << 27)) & 0xFFFFFFFF


def gi_of(db: float) -> int:
    return max(0, min(180, round((db + 24.0) / 0.2)))


def fi_of(hz: float) -> int:
    return min(range(len(FREQ)), key=lambda i: abs(FREQ[i] - hz))


def coeffs(b: dict):
    t, f0 = b["type"], FREQ[min(b["fi"], len(FREQ) - 1)]
    g = b["gi"] * 0.2 - 24.0
    q = QT[b["qi"]] if b["qi"] < len(QT) else 0.71
    s = ST[b["si"]] if b["si"] < len(ST) else 0.71
    w0 = 2 * math.pi * f0 / FS
    cw, sw = math.cos(w0), math.sin(w0)
    a = 10 ** (g / 40.0)
    if t == 0:
        al = sw / (2 * q)
        return (1 + al * a, -2 * cw, 1 - al * a), (1 + al / a, -2 * cw, 1 - al / a)
    if t in (1, 2):
        al = sw / 2 * math.sqrt(max(1e-9, (a + 1 / a) * (1 / s - 1) + 2))
        r = 2 * math.sqrt(a) * al
        if t == 1:
            return ((a * ((a + 1) - (a - 1) * cw + r), 2 * a * ((a - 1) - (a + 1) * cw), a * ((a + 1) - (a - 1) * cw - r)),
                    ((a + 1) + (a - 1) * cw + r, -2 * ((a - 1) + (a + 1) * cw), (a + 1) + (a - 1) * cw - r))
        return ((a * ((a + 1) + (a - 1) * cw + r), -2 * a * ((a - 1) + (a + 1) * cw), a * ((a + 1) + (a - 1) * cw - r)),
                ((a + 1) - (a - 1) * cw + r, 2 * ((a - 1) - (a + 1) * cw), (a + 1) - (a - 1) * cw - r))
    if t == 4:
        al = sw / (2 * q)
        return ((1 + cw) / 2, -(1 + cw), (1 + cw) / 2), (1 + al, -2 * cw, 1 - al)
    if t == 5:
        al = sw / (2 * q)
        return ((1 - cw) / 2, 1 - cw, (1 - cw) / 2), (1 + al, -2 * cw, 1 - al)
    k = math.tan(w0 / 2)
    if t == 6:
        return (1 / (1 + k), -1 / (1 + k), 0.0), (1.0, (k - 1) / (k + 1), 0.0)
    if t == 7:
        return (k / (1 + k), k / (1 + k), 0.0), (1.0, (k - 1) / (k + 1), 0.0)
    return (1.0, 0.0, 0.0), (1.0, 0.0, 0.0)


def resp(bands: list[dict], f: float) -> float:
    z = cmath.exp(-1j * 2 * math.pi * f / FS)
    h = 1 + 0j
    for b in bands:
        (b0, b1, b2), (a0, a1, a2) = coeffs(b)
        h *= (b0 + b1 * z + b2 * z * z) / (a0 + a1 * z + a2 * z * z)
    return 20 * math.log10(max(abs(h), 1e-9))


def rel(bands, f):
    return resp(bands, f) - resp(bands, 1000.0)


def compress(x: float, knee: float, slope: float) -> float:
    return x if x <= knee else knee + slope * (x - knee)


def refit(bands: list[dict], target, idx: list[int]) -> float:
    """Adjust the gain of peak bands `idx` so the cascade's rel-1k response hits target(f) at each band centre.
    Returns the worst remaining error (dB) at those centres after quantisation."""
    gains = {i: bands[i]["gi"] * 0.2 - 24.0 for i in idx}
    for _ in range(60):
        for i in idx:
            f = FREQ[bands[i]["fi"]]
            err = target(f) - rel(bands, f)
            gains[i] = max(-18.0, min(12.0, gains[i] + 0.6 * err))
            bands[i]["gi"] = gi_of(gains[i])
    return max(abs(target(FREQ[bands[i]["fi"]]) - rel(bands, FREQ[bands[i]["fi"]])) for i in idx) if idx else 0.0


def shape_n8(v2_bands: list[dict], cat: str) -> tuple[list[dict], float]:
    base = [dict(b) for b in v2_bands]
    ref = [dict(b) for b in v2_bands]
    lk, ls = N8_LOW[cat]
    pk, ps = N8_PRES[cat]

    def target(f: float) -> float:
        r = rel(ref, f)
        if f < 300:
            return compress(r, lk, ls)
        if f > 1500:
            return compress(r, pk, ps)
        return r

    err = refit(base, target, [i for i, b in enumerate(base) if b["type"] == 0])
    return base, err


def shape_cab(v2_bands: list[dict], cat: str) -> tuple[list[dict], float]:
    base = [dict(b) for b in v2_bands]
    ref = [dict(b) for b in v2_bands]
    lk, ls = CAB_LOW[cat]

    pk, ps = CAB_PRES[cat]

    def target(f: float) -> float:
        r = rel(ref, f)
        if f < 400:
            return compress(r, lk, ls)
        if f > 1500:
            return compress(r, pk, ps)
        return r

    idx = [i for i, b in enumerate(base) if b["type"] == 0 and (FREQ[b["fi"]] < 500 or FREQ[b["fi"]] > 1500)]
    err = refit(base, target, idx)
    assert base[-1]["type"] == 5, "last cab band must be the LPF"
    base[-1]["fi"] = fi_of(CAB_LPF_HZ[cat])
    return base, err


# ── load inputs ──────────────────────────────────────────────────────────────
src = SRC_TS.read_text(encoding="utf-8")
v2 = json.loads(V2_JSON.read_text(encoding="utf-8-sig"))
v2_heads = {a["key"]: a for a in v2["amps"]}
v2_cabs = {c["key"]: c for c in v2["cabs"]}


def ints(s: str) -> list[int]:
    return [int(x) for x in re.findall(r"\d+", s)]


head_re = re.compile(
    r'(?P<pre>    key: "(?P<key>[gb]\d\d-[a-z0-9-]+)", code: "[GB]-HEAD-\d+", category: "(?P<cat>guitar|bass)".*?gainLimit: (?P<lim>\d+),.*?\n'
    r'    n1Hz: )(?P<n1hz>[\d.]+)(?P<mid>, n5Hz: [\d.]+, topology: .*?\n    clip: \{[^}]*\},\n)'
    r'    n1: \[(?P<n1>[^\]]*)\],\n    n4: \[(?P<n4>[^\]]*)\],\n    n5: \[(?P<n5>[^\]]*)\],\n    n8: \[(?P<n8>[^\]]*)\],\n'
    r'    baseRegs: \{(?P<regs>[^}]*)\},\n', re.S)
cab_re = re.compile(
    r'(?P<pre>    key: "(?P<key>[gb]c\d\d-[a-z0-9-]+)", code: "[GB]-CAB-\d+", category: "(?P<cat>guitar|bass)".*?\n.*?\n)'
    r'    bands: \[(?P<bands>[^\]]*)\],\n', re.S)

report: list[str] = []
new_cabs: dict[str, list[dict]] = {}
new_heads: dict[str, dict] = {}


def gen_cab(m: re.Match) -> str:
    key, cat = m["key"], m["cat"]
    v2b = [dec(b["word_uint32"]) for b in v2_cabs[key]["bands"]]
    bands, err = shape_cab(v2b, cat)
    new_cabs[key] = bands
    assert err < 1.0, (key, err)
    return m["pre"] + "    bands: [" + ", ".join(str(enc(b)) for b in bands) + "],\n"


def gen_head(m: re.Match) -> str:
    key, cat, lim = m["key"], m["cat"], int(m["lim"])
    n1 = [dec(w) for w in ints(m["n1"])]
    n4 = [dec(w) for w in ints(m["n4"])]
    n5 = ints(m["n5"])
    regs = {int(a): int(b) for a, b in re.findall(r"(\d+): (\d+)", m["regs"])}

    # N1: raise the pre-clip HPF corner
    assert n1[0]["type"] == 6, key
    scale = 1.0 if cat == "bass" else N1_HPF_SCALE[lim]
    old_hz = FREQ[n1[0]["fi"]]
    n1[0]["fi"] = fi_of(old_hz * scale)
    new_hz = FREQ[n1[0]["fi"]]

    # N4: inter-stage shelves (band order in the package: HS 2.77k, LS 270, PK 694, PK 3.78k)
    assert n4[0]["type"] == 2 and n4[1]["type"] == 1, key
    ls_db, hs_db = (0.0, 0.0) if cat == "bass" else N4_CUT[lim]
    n4[1]["gi"], n4[0]["gi"] = gi_of(ls_db), gi_of(hs_db)

    # N8: constrained v2 fit, shaped
    n8, err = shape_n8([dec(b["word_uint32"]) for b in v2_heads[key]["n8Bands"]], cat)
    assert err < 1.0, (key, err)

    w1, w4, w8 = [enc(b) for b in n1], [enc(b) for b in n4], [enc(b) for b in n8]
    for i, w in enumerate(w1):
        regs[59 + i] = w
    for i, w in enumerate(w4):
        regs[68 + i] = w
    for i, w in enumerate(w8):
        regs[83 + i] = w
    new_heads[key] = {"n1": n1, "n4": n4, "n5": [dec(w) for w in n5], "n8": n8, "cat": cat, "lim": lim,
                      "hpf": (old_hz, new_hz), "cab": re.search(r'primaryCabKey: "([^"]+)"', m["pre"]).group(1)}
    arr = lambda ws: "[" + ", ".join(str(w) for w in ws) + "]"
    reg_txt = ", ".join(f"{a}: {regs[a]}" for a in sorted(regs))
    hz_txt = str(int(round(new_hz))) if new_hz >= 100 else (f"{new_hz:g}")
    return (m["pre"] + hz_txt + m["mid"]
            + f"    n1: {arr(w1)},\n    n4: {arr(w4)},\n    n5: {arr(n5)},\n    n8: {arr(w8)},\n"
            + "    baseRegs: { " + reg_txt + " },\n")


out, nh = head_re.subn(gen_head, src)
out, nc = cab_re.subn(gen_cab, out)
assert (nh, nc) == (25, 25), (nh, nc)
out = out.replace(
    "// AUTO-GENERATED by tools/gen_tone25_package.py — 2026-11-16",
    "// AUTO-GENERATED by tools/gen_tone25_v3.py — 2026-11-30 (v3 voicing; previous data frozen in tools/tone25_src/)", 1)
assert "gen_tone25_v3.py" in out

PTS = [80, 100, 150, 400, 1000, 2500, 4000, 6000, 8000, 10000]
print("post-clip (N8+CAB) rel 1 kHz, primary pairs      " + " ".join(f"{p:>6}" for p in PTS) + " | N1 HPF      N1@100Hz")
for key, h in new_heads.items():
    chain = h["n8"] + new_cabs[h["cab"]]
    print(f"{key:18s}+ {h['cab']:17s}" + " ".join(f"{rel(chain, p):+6.1f}" for p in PTS)
          + f" | {h['hpf'][0]:5.1f}->{h['hpf'][1]:5.1f}  {rel(h['n1'], 100):+5.1f}")

if "--check" not in sys.argv:
    OUT.write_text(out, encoding="utf-8")
    print(f"\nwrote {OUT.relative_to(ROOT)}")
