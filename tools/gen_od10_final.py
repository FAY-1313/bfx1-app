"""Final 10 OD models: A only, with the approved PRE EQ shapes.

Source-backed targets (Obsidian 08_过载与箱头PreEQ / 10_..._v2):
  TS9/TS808, SD-1, Timmy, Klon, OCD.
No-source models keep their fitted peak/frequency values but use the new
HPF -> peaks -> LPF structure. No high-frequency HPF is introduced.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = Path(r"C:\Users\FAY\Downloads\BFX1_OD_NAM_20261115\analysis\BFX1_OD10_HYBRID_FINAL.json")
OUT = ROOT / "src/data/_def/od10.ts"

DESC = {
    "G-OD-01": ("中频推进的经典过载；适合 Blues、Rock 和作为高增益前的推子。", "Classic mid-forward overdrive; blues, rock and boosting high-gain amps."),
    "G-OD-02": ("动态开放的 Blues 过载；适合低增益 Crunch 与响应型演奏。", "Dynamic, open blues overdrive; low-gain crunch and touch-sensitive playing."),
    "G-OD-03": ("透明中频与高频光泽；适合 Always-on 推子或叠加。", "Transparent mids and top-end gloss; always-on boost or stacking."),
    "G-OD-04": ("高动态 MOSFET 过载；从 Crunch 到高增益都保持颗粒。", "High-dynamics MOSFET overdrive; keeps texture from crunch to high gain."),
    "G-OD-05": ("低增益透明过载；保留拨弦动态，适合 Indie/Blues。", "Low-gain transparent overdrive; preserves picking dynamics for indie and blues."),
    "G-OD-06": ("紧凑中频与咬字；适合 Rock/Metal 节奏与推子。", "Tight mids and bite; rock/metal rhythm and boosting."),
    "G-OD-07": ("四旋钮透明过载，独立低/高架；适合平台化与精细塑形。", "Four-knob transparent overdrive with independent low/high shelves; pedal-platform shaping."),
    "G-OD-08": ("极低增益透明过载；突出触弦细节与动态。", "Very low-gain transparent overdrive; touch detail and dynamics."),
    "B-OD-01": ("贝斯前级 DI 风格；Drive/Bass/Treble/Level，取消 BLEND。", "Bass DI preamp voice; drive, bass, treble and level; BLEND removed."),
    "B-OD-02": ("现代贝斯高增益；取消 BLEND，MID 使用 POST B2 低中频段。", "Modern bass high-gain; BLEND removed, MID uses POST B2 low-mid band."),
}
GROUP = {"G-OD-01":"TS SERIES","G-OD-02":"TRANSPARENT","G-OD-03":"LIGHT OD","G-OD-04":"HEAVY OD","G-OD-05":"TRANSPARENT","G-OD-06":"TS SERIES","G-OD-07":"TRANSPARENT","G-OD-08":"LIGHT OD","B-OD-01":"BASS PRE","B-OD-02":"BASS OD"}
DISPLAY = {"G-OD-01":"TS9","G-OD-02":"BD-2","G-OD-03":"KLON","G-OD-04":"OCD","G-OD-05":"MORNING GLORY","G-OD-06":"SD-1","G-OD-07":"TIMMY","G-OD-08":"LIGHTSPEED","B-OD-01":"SANSAMP","B-OD-02":"B7K"}
ALIASES = {"G-OD-01":["TS808","TS-808","Ibanez TS9"],"G-OD-02":["Boss BD-2","Blues Driver"],"G-OD-03":["Klon Centaur","Centaur"],"G-OD-04":["Fulltone OCD"],"G-OD-05":["JHS Morning Glory"],"G-OD-06":["Boss SD-1","Super OverDrive"],"G-OD-07":["MXR Timmy"],"G-OD-08":["Greer Lightspeed"],"B-OD-01":["Tech21 SansAmp","Bass Driver DI"],"B-OD-02":["Darkglass B7K","B7K Ultra","B&F NAM Darkglass B7K Ultra/B7K Ultra"]}
EQ_REG = {"G-OD-01":{"TONE":56},"G-OD-02":{"TONE":56},"G-OD-03":{"TREBLE":56},"G-OD-04":{"TONE":56},"G-OD-05":{"TONE":56},"G-OD-06":{"TONE":56},"G-OD-07":{"BASS":53,"TREBLE":55},"G-OD-08":{"TONE":56},"B-OD-01":{"BASS":53,"TREBLE":56},"B-OD-02":{"BASS":53,"MID":54,"TREBLE":55}}

# Obsidian fixed words: 44,45,46,47.
FIXED_PRE = {
    "G-OD-01": [0x50A78276, 0x810465D9, 0x50A78937, 0x5107D660],
    "G-OD-06": [0x50A78276, 0x8105A631, 0x50E87660, 0x50A78987],
    "G-OD-07": [0x50A78136, 0x510782A1, 0x50A789F7, 0x5107D708],
    "G-OD-03": [0x50A780B6, 0x8107D311, 0x50A78B4F, 0x51080660],
    "G-OD-04": [0x50A781D6, 0x51082720, 0x510828F0, 0x50A78A47],
}
# For models without an Obsidian repair table: keep fitted peak bands but apply
# the same HPF -> peaks -> LPF structure. These are marked "struct".
STRUCT_PRE = {
    "G-OD-02": (70.2, 5990.0),
    "G-OD-05": (20.1, 16000.0),
    "G-OD-08": (70.2, 5990.0),
    "B-OD-01": (30.1, 16000.0),
    "B-OD-02": (30.1, 16000.0),
}


def q(v):
    return json.dumps(v, ensure_ascii=False)


def parse_freq_table():
    s = (ROOT / "src/data/peqCodec.ts").read_text(encoding="utf-8")
    m = re.search(r"PEQ_FREQ_TABLE[^=]*=\s*\[(.*?)\];", s, re.S)
    return [float(x) for x in m.group(1).replace("\n", "").split(",") if x.strip()]


def freq_index(hz, table):
    return min(range(len(table)), key=lambda i: abs(table[i] - hz))


def peq(type_id, hz, table, gain=120, q_index=16, s_index=10):
    return ((type_id & 7) | (freq_index(hz, table) << 3) | (gain << 12) | (q_index << 20) | (s_index << 27)) & 0xffffffff


def main():
    data = json.loads(SRC.read_text(encoding="utf-8"))
    table = parse_freq_table()
    out = []
    for m in data["models"]:
        code = m["code"]
        pre = [b["word_uint32"] for b in m["pre_eq"]["bands"]]
        post = [b["word_uint32"] for b in m["post_eq"]["bands"]]
        if code in FIXED_PRE:
            pre = FIXED_PRE[code]
            pre_source = "obsidian"
        elif code in STRUCT_PRE:
            hpf, lpf = STRUCT_PRE[code]
            pre = [peq(6, hpf, table), pre[1], pre[2], peq(7, lpf, table)]
            pre_source = "struct"
        else:
            pre_source = "unchanged"

        base = {42: 0, 43: 0, 48: 0, 52: 0}
        for i, w in enumerate(pre):
            base[44 + i] = w
        for i, w in enumerate(post):
            base[53 + i] = w
        base[49] = int(m["drive"]["value"])
        base[50] = int(m["dc_offset"]["value"])
        base[51] = int(m["level"]["value"])

        knobs, defaults = [], {}
        for k in m["real_knobs"]:
            name = k["name"]
            if name == "BLEND":
                continue
            knobs.append(name)
            role = k["bfx1_mapping"].get("role")
            if role == "drive":
                defaults[name] = round(int(m["drive"]["value"]) / 92, 6)
            elif role == "level":
                defaults[name] = round((int(m["level"]["value"]) - 248) / 40, 6)
            else:
                defaults[name] = round(float(k.get("norm", 0.5)), 6)
        if code == "B-OD-02":
            knobs = ["DRIVE", "BASS", "MID", "TREBLE", "LEVEL"]
            defaults["MID"] = 0.5

        out.append({
            "key": f"od10-{code.lower()}", "code": code, "name": DISPLAY[code], "display": DISPLAY[code],
            "category": m["category"], "group": GROUP[code], "variant": "A",
            "aliases": [f"od10-{code.lower()}", code, DISPLAY[code], *ALIASES.get(code, [])],
            "knobs": knobs, "defaults": defaults, "eqRegs": EQ_REG[code], "baseRegs": base,
            "descZh": DESC[code][0], "descEn": DESC[code][1], "preSource": pre_source,
        })

    lines = [
        "// AUTO-GENERATED by tools/gen_od10_final.py — 2026-11-16",
        "// 10 final OD models, A only. PRE: Obsidian-backed HPF/LowShelf/LPF/Peak",
        "// for TS/SD/Timmy/Klon/OCD; structurally normalized HPF/LPF for the other 5.",
        "// BLEND removed. B7K MID = POST B2 / register 54.",
        "",
        "export type Od10Category = 'guitar' | 'bass';",
        "export type Od10Variant = 'A';",
        "export type Od10PreSource = 'obsidian' | 'struct' | 'unchanged';",
        "export interface Od10Spec {",
        "  key: string; code: string; name: string; display: string; category: Od10Category;",
        "  group: string; variant: Od10Variant; aliases: string[]; knobs: string[];",
        "  defaults: Record<string, number>; eqRegs: Record<string, number>;",
        "  baseRegs: Record<number, number>; descZh: string; descEn: string;",
        "  preSource: Od10PreSource;",
        "}",
        "",
        "export const OD10_MODELS: Od10Spec[] = [",
    ]
    for x in out:
        lines += [
            "  {",
            f'    key: {q(x["key"])}, code: {q(x["code"])}, name: {q(x["name"])}, display: {q(x["display"])}, category: {q(x["category"])},',
            f'    group: {q(x["group"])}, variant: "A", aliases: {q(x["aliases"])},',
            f'    knobs: {q(x["knobs"])},',
            f'    defaults: {q(x["defaults"])},',
            f'    eqRegs: {q(x["eqRegs"])},',
            f'    baseRegs: {{ {", ".join(f"{k}: {x["baseRegs"][k]}" for k in sorted(x["baseRegs"]))} }},',
            f'    descZh: {q(x["descZh"])}, descEn: {q(x["descEn"])}, preSource: {q(x["preSource"])},',
            "  },",
        ]
    lines += ["];", ""]
    OUT.write_text("\n".join(lines), encoding="utf-8")
    print("wrote", OUT, len(out), "models")


if __name__ == "__main__":
    main()
