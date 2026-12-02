"""Apply simulator-fitted parameters ("v5", 2026-11-30) to the app data files — all 25 heads, 25 cabs, 10 overdrives.

Inputs  : tools/tone25_src/fits/*.json   (copied from ../dsp_sim/fits — produced by fit_head.py / fit_cab_only.py / fit_od.py)
Outputs : src/data/_def/tone25.ts        every head / cab that has a fit is replaced by the fitted values
          src/data/_def/headFits.ts      per-channel head register sets used by the "My Tones" presets
          src/data/_def/od10.ts          PRE EQ / DRIVE / DC OFFSET / POST EQ of the 10 overdrives
          tools/tone25_src/staging_report.json   levels measured in the simulator for every head

Gain-staging rules (user, 2026-11-30), applied here after the fit — the fit decides the EQ and the clipping, these
rules decide where the level sits:
  * CLEAN heads / channels: 2nd-stage VOLUME (reg 81) = 0 dB and 2nd-stage DRIVE (reg 79) = 0. Head-room for the
    post-clip EQ (N8 + cab) is taken BEFORE the 2nd stage, on VOL1 (reg 66).
  * Driven heads: VOLUME is only lowered together with a DRIVE increase. The head-room N8 + cab need (measured in the
    simulator with a real DI guitar, boost step 3) goes to VOLUME; DRIVE is raised to at least the same amount and
    VOL1 lowered by what DRIVE gained, so the level reaching the 2nd clipper is what the fit asked for.
  * MASTER (reg 239): clean heads -2 dB; driven heads -4 dB, louder ones lower, never below -8 dB.

Run with the simulator's python (needs numpy / scipy and ../dsp_sim):
    tools/gen_tone25_v3.py   (rewrites tone25.ts from the v3 rules)   then   tools/apply_fits.py      Idempotent.
"""
from __future__ import annotations

import json
import math
import re
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT.parent / "dsp_sim"))
from bfx_dsp import Assumptions, BfxChain, peq_decode, peq_encode  # noqa: E402
from probes import guitar_test_signal  # noqa: E402

FITS = ROOT / "tools/tone25_src/fits"
TONE = ROOT / "src/data/_def/tone25.ts"
OD = ROOT / "src/data/_def/od10.ts"
HEADFITS = ROOT / "src/data/_def/headFits.ts"
BASE = json.loads((ROOT / "docs/bfx1_25x25_base/BFX1_25HEADS_25CABS_BASE.json").read_text(encoding="utf-8"))
A = Assumptions()

HEAD_FIT = {a["key"]: a["key"] for a in BASE["amps"]}
HEAD_FIT.update({"g01-us-tight": "g01-us-tight@crush", "g06-us-clean": "g06-us-clean@norm"})   # model default = this channel
CHANNELS = ["g01-us-tight@clean", "g01-us-tight@crunch", "g01-us-tight@crush", "g06-us-clean@norm", "g06-us-clean@vibrato"]
CLEAN_CHANNELS = {"g01-us-tight@clean", "g06-us-clean@norm", "g06-us-clean@vibrato"}
CLEAN_HEADS = {a["key"] for a in BASE["amps"] if a["gainLimit"] <= 20}          # the models specified as clean amps
PRIMARY = {a["key"]: a["primaryCabKey"] for a in BASE["amps"]}
CATEGORY = {a["key"]: a["category"] for a in BASE["amps"]}
HEAD_ADDRS = list(range(59, 63)) + [64, 65, 66] + list(range(68, 72)) + list(range(74, 78)) + [79, 80, 81] + list(range(83, 99))
FREQ = [float(x) for x in re.search(r"PEQ_FREQ_TABLE: number\[\] = \[(.*?)\];", (ROOT / "src/data/peqCodec.ts").read_text(encoding="utf-8"), re.S).group(1).replace("\n", " ").split(",") if x.strip()]
RAW_PEAK_DB, BOOST_STEP = -12.0, 3          # guitar peak at the ADC with boost 0; presets run boost step 3
CAB_PEAK_TARGET = -3.0                      # clean heads: peak after the cab (dBFS)
DRIVEN_MARGIN = 1.0                         # driven heads: N8 / cab peak kept this far below full scale


def exists(name: str) -> bool:
    return (FITS / f"{name}.json").exists()


def load(name: str) -> dict:
    return json.loads((FITS / f"{name}.json").read_text(encoding="utf-8"))


def regs_of(name: str) -> dict[int, int]:
    r = {int(k): int(v) for k, v in load(name)["regs"].items()}
    # N1 (pre-clip EQ) must not push the signal above full scale before the GAIN stage. A high shelf of +G dB is
    # exactly a low shelf of -G dB (same corner, same slope) followed by +G dB of gain, so a boosting N1 high shelf
    # is rewritten that way and the G dB go to GAIN (reg 64) - same sound, no boost inside N1.
    if 62 in r and 64 in r:
        d = peq_decode(r[62])
        if d["type"] == 2 and d["db"] > 0.5 and r[64] * 0.5 + d["db"] <= 46.0:
            r[62] = peq_encode(1, d["hz"], -d["db"], d["q"], d["s"])
            r[64] = int(round(r[64] + peq_decode(r[62])["db"] * -2))
    return r


# ── cabs: first from the head fit that owns them as primary cab, then the cab-only fits ─────────────────────────────
cab_bands: dict[str, list[int]] = {}
for head, fit in HEAD_FIT.items():
    cab = PRIMARY[head]
    if cab not in cab_bands and exists(fit):
        r = regs_of(fit)
        if all(a in r for a in range(108, 143)):
            cab_bands[cab] = [r[a] for a in range(108, 143)]
for path in sorted(FITS.glob("cab_*.json")):
    f = json.loads(path.read_text(encoding="utf-8"))
    cab_bands[f["cab"]] = [int(w) for w in f["bands"]]      # a cab-only fit wins over the copy inside a head fit
tone_src = TONE.read_text(encoding="utf-8")


def current_cab(key: str) -> list[int]:
    m = re.search(r'    key: "' + key + r'".*?\n.*?\n    bands: \[([^\]]*)\]', tone_src, re.S)
    return [int(x) for x in m.group(1).split(",")]


# ── gain staging in the simulator ───────────────────────────────────────────────────────────────────────────────────
def simulate(r: dict[int, int], bass: bool):
    x = guitar_test_signal(A.fs, peak_db=RAW_PEAK_DB, bass=bass)
    y, tr = BfxChain(r, boost_step=BOOST_STEP, assume=A).run(x)
    rms = 20 * math.log10(max(float(np.sqrt(np.mean(y ** 2))), 1e-9))
    return rms, tr.peaks


def q(v: float, step: float) -> float:
    return round(v / step) * step


def stage(head: str, regs: dict[int, int], clean: bool) -> tuple[dict[int, int], dict]:
    """Returns the head registers with 66 / 79 / 81 re-staged by the rules above, and the measured levels."""
    bass = CATEGORY[head] == "bass"
    cab = cab_bands.get(PRIMARY[head]) or current_cab(PRIMARY[head])
    r = {57: 0, 72: 0, 107: 0, 239: 500, **{a: regs[a] for a in HEAD_ADDRS}, **{108 + i: w for i, w in enumerate(cab)}}
    vol1, drive = (r[66] - 288) * 0.25, r[79] * 0.5

    def put(v1: float, dr: float, v2: float):
        r[66] = int(max(0, min(288, round(288 + v1 * 4))))
        r[79] = int(max(0, min(92, round(dr * 2))))
        r[81] = int(max(0, min(288, round(288 + v2 * 4))))

    if clean:
        v1, dr, v2 = min(0.0, vol1 + drive), 0.0, 0.0       # DRIVE 0, VOLUME 0 dB; the level into the 2nd stage sits on VOL1
        for _ in range(5):                                   # level before the 2nd stage so the cab output peaks at the target
            put(v1, dr, v2)
            _, pk = simulate(r, bass)
            err = CAB_PEAK_TARGET - max(pk["N8 输出"], pk["箱体输出"])
            room = -6.0 - pk["第二级削波输入"]                  # do not push the 2nd stage into clipping to get there
            step = min(err, room) if err > 0 else err
            step = min(step, -v1)                            # VOL1 tops out at 0 dB
            if abs(step) < 0.2:
                break
            v1 = q(v1 + step, 0.25)
    else:
        PROBE = -40.0                                        # VOLUME far down: nothing after the 2nd clipper saturates,
        put(vol1, drive, PROBE)                              # so the peaks below are the true head-room N8 / the cab need
        _, pk = simulate(r, bass)
        room = max(0.0, math.ceil((max(pk["N8 输出"], pk["箱体输出"]) - PROBE + DRIVEN_MARGIN) * 4) / 4)
        shift = max(0.0, math.ceil((room - drive) * 2) / 2)                       # DRIVE rises to at least the VOLUME cut
        shift = max(shift, math.ceil(max(pk["N4 输出"], pk["N5 输出"], 0.0) * 2) / 2)   # and N4 / N5 stay below full scale
        shift = min(shift, 46.0 - drive)
        v1, dr, v2 = vol1 - shift, drive + shift, -room
    put(v1, dr, v2)
    rms, pk = simulate(r, bass)
    info = {"clean": clean, "vol1_db": (r[66] - 288) * 0.25, "drive_db": r[79] * 0.5, "vol2_db": (r[81] - 288) * 0.25,
            "gain_db": r[64] * 0.5, "rms_master0_db": round(rms, 2), "peaks": {k: round(v, 1) for k, v in pk.items()}}
    return {a: r[a] for a in HEAD_ADDRS}, info


staged: dict[str, tuple[dict[int, int], dict]] = {}
names = {h: f for h, f in HEAD_FIT.items() if exists(f)}
for ch in CHANNELS:
    if exists(ch):
        names[ch] = ch
for name, fit in names.items():
    head = name.split("@")[0]
    clean = (name in CLEAN_CHANNELS) if "@" in name else ((fit in CLEAN_CHANNELS) if "@" in fit else head in CLEAN_HEADS)
    staged[name] = stage(head, regs_of(fit), clean)

# MASTER: clean -2 dB; driven: the quietest driven head of its category gets -4 dB, louder ones go down to -8 dB
for cat in ("guitar", "bass"):
    driven = [n for n, (_, i) in staged.items() if not i["clean"] and CATEGORY[n.split("@")[0]] == cat]
    ref = min((staged[n][1]["rms_master0_db"] for n in driven), default=0.0)
    for n, (_, i) in staged.items():
        if CATEGORY[n.split("@")[0]] != cat:
            continue
        i["master_db"] = -2.0 if i["clean"] else max(-8.0, min(-4.0, q(-4.0 - (i["rms_master0_db"] - ref), 0.5)))
        i["master_reg"] = int(round(500 + i["master_db"] * 10))
        i["rms_out_db"] = round(i["rms_master0_db"] + i["master_db"], 2)

# ── tone25.ts ────────────────────────────────────────────────────────────────────────────────────────────────────────
src = tone_src
arr = lambda ws: "[" + ", ".join(str(w) for w in ws) + "]"
done_heads = []
for key in HEAD_FIT:
    if key not in staged:
        continue
    r, info = staged[key]
    m = re.search(r'(    key: "' + key + r'".*?gainLimit: )(\d+)(.*?\n    n1Hz: )([\d.]+)(, n5Hz: [\d.]+, topology: .*?\n    clip: )\{[^}]*\}(,\n)'
                  r'    n1: \[[^\]]*\],\n    n4: \[[^\]]*\],\n    n5: \[[^\]]*\],\n    n8: \[[^\]]*\],\n    baseRegs: \{([^}]*)\},\n', src, re.S)
    assert m, key
    base = {int(a): int(b) for a, b in re.findall(r"(\d+): (\d+)", m.group(7))}
    for a in HEAD_ADDRS:
        base[a] = r[a]
    base[239] = info["master_reg"]
    gain_db = r[64] * 0.5
    limit = max(int(m.group(2)), int(math.ceil(gain_db)))          # the GAIN knob must reach the fitted value
    hz = FREQ[(r[59] >> 3) & 0x1FF]
    clip = "{ gain: %g, drive: %g, vol1: %g, vol2: %g, dc1: %g, dc2: %g }" % (
        gain_db, r[79] * 0.5, (r[66] - 288) * 0.25, (r[81] - 288) * 0.25, (r[65] - 50) / 100, (r[80] - 50) / 100)
    new = (m.group(1) + str(limit) + m.group(3) + (f"{hz:g}") + m.group(5) + clip + m.group(6)
           + f"    n1: {arr([r[a] for a in range(59, 63)])},\n    n4: {arr([r[a] for a in range(68, 72)])},\n"
           + f"    n5: {arr([r[a] for a in range(74, 78)])},\n    n8: {arr([r[a] for a in range(83, 99)])},\n"
           + "    baseRegs: { " + ", ".join(f"{a}: {base[a]}" for a in sorted(base)) + " },\n")
    src = src[:m.start()] + new + src[m.end():]
    done_heads.append(key)
for key, bands in cab_bands.items():
    m = re.search(r'(    key: "' + key + r'".*?\n.*?\n    bands: )\[[^\]]*\]', src, re.S)
    assert m, key
    src = src[:m.start()] + m.group(1) + arr(bands) + src[m.end():]
if "apply_fits.py" not in src.split("\n")[0]:
    src = src.replace("(v3 voicing;", "+ tools/apply_fits.py (heads fitted to NAM captures, cabs to IRs, gain staging by rule;", 1)
TONE.write_text(src, encoding="utf-8")

# ── headFits.ts ──────────────────────────────────────────────────────────────────────────────────────────────────────
L = ["// AUTO-GENERATED by tools/apply_fits.py — 2026-11-30. Do not edit by hand.",
     "// Amp-head register sets fitted in the offline DSP simulator against NAM captures (one per amp channel).",
     "// Addresses: N1 59-62, GAIN 64, DC1 65, VOL1 66, N4 68-71, N5 74-77, DRIVE 79, DC2 80, VOL2 81, N8 83-98.",
     "// Clean channels: DRIVE 0 / VOL2 0 dB, head-room on VOL1. Driven channels: VOL2 = head-room for N8 + cab, DRIVE >= that.",
     "// masterReg = the MASTER (reg 239) that goes with the channel: clean -2 dB, driven -4 ... -8 dB.",
     "",
     "export interface HeadChannelFit { capture: string; compRmsDb: number; clean: boolean; masterReg: number; regs: Record<number, number> }",
     "",
     "export const HEAD_CHANNEL_FITS: Record<string, HeadChannelFit> = {"]
for ch in CHANNELS:
    if ch not in staged:
        continue
    f = load(ch)
    r, info = staged[ch]
    L.append(f'  "{ch}": {{ capture: {json.dumps(f["nam"])}, compRmsDb: {f["scores"]["comp_rms_after"]:.2f}, clean: {"true" if info["clean"] else "false"}, masterReg: {info["master_reg"]},')
    L.append("    regs: { " + ", ".join(f"{a}: {r[a]}" for a in HEAD_ADDRS) + " } },")
L += ["};", ""]
HEADFITS.write_text("\n".join(L), encoding="utf-8")

# ── od10.ts ──────────────────────────────────────────────────────────────────────────────────────────────────────────
od = OD.read_text(encoding="utf-8")
n_od = 0
for path in sorted(FITS.glob("od10-*.json")):
    f = json.loads(path.read_text(encoding="utf-8"))
    r = {int(k): int(v) for k, v in f["regs"].items()}
    knobs = f["knobs"]
    post = [r[53], r[54], r[55], r[56]]           # fit layout: low shelf, peak 400, peak 1.6k, high shelf
    if knobs.get("TREBLE") == 55:                  # this pedal's TREBLE knob lives on 55: put the high shelf there
        post = [post[0], post[1], post[3], post[2]]
    m = re.search(r'(key: "' + f["key"] + r'".*?defaults: \{)([^}]*)(\}.*?baseRegs: \{)([^}]*)(\})', od, re.S)
    assert m, f["key"]
    base = {int(a): int(b) for a, b in re.findall(r"(\d+): (\d+)", m.group(4))}
    for i in range(4):
        base[44 + i] = r[44 + i]
        base[53 + i] = post[i]
    base[49], base[50] = r[49], r[50]
    defaults = dict(re.findall(r'"(\w+)": ([\d.]+)', m.group(2)))
    for name in ("DRIVE", "GAIN"):
        if name in defaults:
            defaults[name] = f"{r[49] / 92:.6f}"
    od = (od[:m.start()] + m.group(1) + ", ".join(f'"{k}": {v}' for k, v in defaults.items()) + m.group(3)
          + " " + ", ".join(f"{a}: {base[a]}" for a in sorted(base)) + " " + m.group(5) + od[m.end():])
    n_od += 1
note = "// ★ 2026-11-30 v4 pilot: PRE EQ (44-47), DRIVE (49), DC OFFSET (50) and POST EQ (53-56) of all 10 models re-fitted\n//   in the offline DSP simulator against NAM captures of the real pedals (tools/apply_fits.py). VOLUME (51) unchanged.\n"
if "v4 pilot" not in od:
    od = od.replace("export type Od10Category", note + "\nexport type Od10Category", 1)
OD.write_text(od, encoding="utf-8")

(ROOT / "tools/tone25_src/staging_report.json").write_text(json.dumps({n: i for n, (_, i) in staged.items()}, ensure_ascii=False, indent=1), encoding="utf-8")
print(f"tone25.ts: {len(done_heads)} heads, {len(cab_bands)} cabs | headFits.ts: {sum(1 for c in CHANNELS if c in staged)} channels | od10.ts: {n_od} models")
print("型号                    类型  GAIN  VOL1  DRIVE  VOL2  MASTER  输出RMS  N8峰  箱体峰  二级输入峰")
for n, (_, i) in staged.items():
    p = i["peaks"]
    print(f"{n:22s} {'清音' if i['clean'] else '失真'} {i['gain_db']:5.1f} {i['vol1_db']:6.2f} {i['drive_db']:5.1f} {i['vol2_db']:6.2f} {i['master_db']:6.1f} {i['rms_out_db']:7.1f} {p['N8 输出']:6.1f} {p['箱体输出']:6.1f} {p['第二级削波输入']:6.1f}")
