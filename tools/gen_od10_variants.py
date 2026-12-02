"""Generate A/B/C reference variants for the 10 new 1st-OD models.

A = current new model (new PRE + new POST)
B = legacy/original model (legacy PRE + legacy POST), retained as a comparison reference
C = legacy PRE + current POST (drive/DC/level follow B)

The B source for Lightspeed is the legacy BD-2 because there is no legacy
Lightspeed capture in the app data. B7K is remapped from the legacy DIST block
(59-62/68-71, drive 64, DC 65, level 66) into the 1st-OD block (44-47/53-56,
49/50/51).
"""
from __future__ import annotations

import json
import re
from pathlib import Path

SRC = Path(r"C:\Users\FAY\Downloads\BFX1_OD_NAM_20261115\analysis\BFX1_OD10_HYBRID_FINAL.json")
PRESET = Path(__file__).resolve().parents[1] / "src/data/presetData.ts"
OUT = Path(__file__).resolve().parents[1] / "src/data/_def/od10.ts"

# Legacy source keys. Timmy is hardcoded below; Lightspeed uses BD-2 as its
# nearest legacy transparent reference because the old app had no Lightspeed.
SOURCE = {
    "G-OD-01": ("B&F NAM Ibanez TS9/Ibanez TS9", "旧 TS9"),
    "G-OD-02": ("B&F NAM Boss BD-2/Boss BD-2", "旧 BD-2"),
    "G-OD-03": ("B&F NAM Klon Centaur/Klon Centaur", "旧 Klon"),
    "G-OD-04": ("B&F NAM Fulltone OCD/Fulltone OCD", "旧 OCD"),
    "G-OD-05": ("B&F NAM JHS Morning Glory/JHS Morning Glory", "旧 Morning Glory"),
    "G-OD-06": ("B&F NAM Boss SD-1/Boss SD-1", "旧 SD-1"),
    "G-OD-07": ("__timmy__", "旧 Timmy"),
    "G-OD-08": ("B&F NAM Boss BD-2/Boss BD-2", "旧 BD-2（无旧 Lightspeed 捕获）"),
    "B-OD-01": ("B&F NAM Tech21 SansAmp/Tech21 SansAmp", "旧 SansAmp"),
    "B-OD-02": ("B&F NAM Darkglass B7K Ultra/Darkglass B7K Ultra", "旧 B7K DIST"),
}

TIMMY = {
    42: 0, 44: 1353154662, 45: 1353155904, 46: 1353156480, 47: 1353157351,
    49: 26, 50: 50, 51: 284, 53: 1353155233, 54: 1362625584, 55: 1353136874, 56: 1353156192,
}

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

GROUP = {
    "G-OD-01": "TS SERIES", "G-OD-02": "TRANSPARENT", "G-OD-03": "LIGHT OD",
    "G-OD-04": "HEAVY OD", "G-OD-05": "TRANSPARENT", "G-OD-06": "TS SERIES",
    "G-OD-07": "TRANSPARENT", "G-OD-08": "LIGHT OD",
    "B-OD-01": "BASS PRE", "B-OD-02": "BASS OD",
}
DISPLAY = {
    "G-OD-01": "TS9", "G-OD-02": "BD-2", "G-OD-03": "KLON", "G-OD-04": "OCD",
    "G-OD-05": "MORNING GLORY", "G-OD-06": "SD-1", "G-OD-07": "TIMMY",
    "G-OD-08": "LIGHTSPEED", "B-OD-01": "SANSAMP", "B-OD-02": "B7K",
}
ALIASES = {
    "G-OD-01": ["TS808", "TS-808", "Ibanez TS9"],
    "G-OD-02": ["Boss BD-2", "Blues Driver"],
    "G-OD-03": ["Klon Centaur", "Centaur"],
    "G-OD-04": ["Fulltone OCD"],
    "G-OD-05": ["JHS Morning Glory"],
    "G-OD-06": ["Boss SD-1", "Super OverDrive"],
    "G-OD-07": ["MXR Timmy"],
    "G-OD-08": ["Greer Lightspeed"],
    "B-OD-01": ["Tech21 SansAmp", "Bass Driver DI"],
    "B-OD-02": ["Darkglass B7K", "B7K Ultra", "B&F NAM Darkglass B7K Ultra/B7K Ultra"],
}
EQ_REG = {
    "G-OD-01": {"TONE": 56}, "G-OD-02": {"TONE": 56}, "G-OD-03": {"TREBLE": 56},
    "G-OD-04": {"TONE": 56}, "G-OD-05": {"TONE": 56}, "G-OD-06": {"TONE": 56},
    "G-OD-07": {"BASS": 53, "TREBLE": 55}, "G-OD-08": {"TONE": 56},
    "B-OD-01": {"BASS": 53, "TREBLE": 56},
    "B-OD-02": {"BASS": 53, "MID": 54, "TREBLE": 55},
}


def parse_preset_entry(text: str, key: str) -> tuple[dict[int, int], dict[str, float]]:
    marker = f'"{key}"'
    i = text.index(marker)
    j = text.find("\n\"", i + len(marker) + 2)
    block = text[i:j if j != -1 else i + 8000]
    ma = re.search(r"allRegs:\s*\{([^}]*)\}", block)
    mk = re.search(r"knobs:\s*\{([^}]*)\}", block)
    if not ma:
        raise RuntimeError(f"allRegs not found for {key}")
    regs = {int(k): int(v, 0) for k, v in re.findall(r"(\d+):\s*(0x[0-9a-fA-F]+|\d+)", ma.group(1))}
    knobs: dict[str, float] = {}
    if mk:
        for name, val in re.findall(r"'([^']+)':\s*([0-9.]+)", mk.group(1)):
            knobs[name] = float(val)
    return regs, knobs


def clamp01(v: float) -> float:
    return max(0.0, min(1.0, v))


def main():
    data = json.loads(SRC.read_text(encoding="utf-8"))
    preset_text = PRESET.read_text(encoding="utf-8")
    out = []

    for m in data["models"]:
        code = m["code"]
        pre = [b["word_uint32"] for b in m["pre_eq"]["bands"]]
        post = [b["word_uint32"] for b in m["post_eq"]["bands"]]
        a_base = {42: 0, 43: 0, 48: 0, 52: 0}
        for i, w in enumerate(pre):
            a_base[44 + i] = w
        for i, w in enumerate(post):
            a_base[53 + i] = w
        a_base[49] = int(m["drive"]["value"])
        a_base[50] = int(m["dc_offset"]["value"])
        a_base[51] = int(m["level"]["value"])

        knobs = []
        a_defaults = {}
        for k in m["real_knobs"]:
            name = k["name"]
            if name == "BLEND":
                continue
            knobs.append(name)
            role = k["bfx1_mapping"].get("role")
            if role == "drive":
                a_defaults[name] = round(int(m["drive"]["value"]) / 92, 6)
            elif role == "level":
                a_defaults[name] = round((int(m["level"]["value"]) - 248) / 40, 6)
            else:
                a_defaults[name] = round(float(k.get("norm", 0.5)), 6)
        if code == "B-OD-02":
            knobs = ["DRIVE", "BASS", "MID", "TREBLE", "LEVEL"]
            a_defaults["MID"] = 0.5

        source_key, source_label = SOURCE[code]
        if source_key == "__timmy__":
            old = dict(TIMMY)
            old_knobs = {}
        else:
            old, old_knobs = parse_preset_entry(preset_text, source_key)

        # Legacy source -> 1st OD block.
        b_base = {42: 0, 43: 0, 48: 0, 52: 0}
        if code == "B-OD-02":
            for i in range(4):
                b_base[44 + i] = old[59 + i]
                b_base[53 + i] = old[68 + i]
            b_base[49] = old[64]
            b_base[50] = old[65]
            b_base[51] = old[66]
        else:
            for i in range(4):
                b_base[44 + i] = old[44 + i]
                b_base[53 + i] = old[53 + i]
            b_base[49] = old[49]
            b_base[50] = old[50]
            b_base[51] = old[51]

        b_level_min, b_level_max = 0, 288
        b_defaults = {}
        for label in knobs:
            if label in ("DRIVE", "GAIN"):
                b_defaults[label] = round(b_base[49] / 92, 6)
            elif label in ("LEVEL", "VOLUME", "OUTPUT"):
                # Legacy captures can sit below the current 248..288 UI range.
                # B/C expose the full legacy range so the old level is reachable.
                b_defaults[label] = round(clamp01((b_base[51] - b_level_min) / (b_level_max - b_level_min)), 6)
            else:
                v = old_knobs.get(label)
                # No legacy knob trace (e.g. Timmy's legacy model only stored
                # reg values): keep a neutral reference position.
                b_defaults[label] = round(clamp01(v if v is not None else 0.5), 6)

        c_base = {42: 0, 43: 0, 48: 0, 52: 0}
        for i in range(4):
            c_base[44 + i] = b_base[44 + i]
            c_base[53 + i] = a_base[53 + i]
        c_base[49] = b_base[49]
        c_base[50] = b_base[50]
        c_base[51] = b_base[51]
        c_defaults = {}
        for label in knobs:
            if label in ("DRIVE", "GAIN"):
                c_defaults[label] = b_defaults[label]
            elif label in ("LEVEL", "VOLUME", "OUTPUT"):
                c_defaults[label] = b_defaults[label]
            else:
                c_defaults[label] = a_defaults.get(label, 0.5)

        base_spec = {
            "key": f"od10-{code.lower()}",
            "code": code,
            "name": DISPLAY[code],
            "display": DISPLAY[code],
            "category": m["category"],
            "group": GROUP[code],
            "knobs": knobs,
            "eqRegs": EQ_REG[code],
            "descZh": DESC[code][0],
            "descEn": DESC[code][1],
        }
        base_aliases = [f"od10-{code.lower()}", code, DISPLAY[code], *ALIASES.get(code, [])]

        out.append({
            **base_spec,
            "variant": "A",
            "aliases": base_aliases,
            "defaults": a_defaults,
            "baseRegs": a_base,
        })
        out.append({
            **base_spec,
            "key": f"od10-{code.lower()}-b",
            "name": f"{DISPLAY[code]} B",
            "display": f"{DISPLAY[code]} B",
            "variant": "B",
            "aliases": [*base_aliases, f"od10-{code.lower()}-b", f"{DISPLAY[code]}B", f"{DISPLAY[code]} B"],
            "defaults": b_defaults,
            "levelRange": [b_level_min, b_level_max],
            "baseRegs": b_base,
            "descZh": f"参考 B：{source_label} 的 PRE + POST；保持旧版 DRIVE/DC/LEVEL，用于与 A 对比。",
            "descEn": f"Reference B: legacy {source_label} PRE + POST; legacy drive/DC/level, for A/B comparison.",
        })
        out.append({
            **base_spec,
            "key": f"od10-{code.lower()}-c",
            "name": f"{DISPLAY[code]} C",
            "display": f"{DISPLAY[code]} C",
            "variant": "C",
            "aliases": [*base_aliases, f"od10-{code.lower()}-c", f"{DISPLAY[code]}C", f"{DISPLAY[code]} C"],
            "defaults": c_defaults,
            "levelRange": [b_level_min, b_level_max],
            "baseRegs": c_base,
            "descZh": f"参考 C：{source_label} 的 PRE + 当前 A 的 POST；DRIVE/DC/LEVEL 沿用 B，用于对比 POST EQ。",
            "descEn": f"Reference C: legacy {source_label} PRE + current A POST; drive/DC/level follow B, for POST-EQ comparison.",
        })

    def q(v):
        return json.dumps(v, ensure_ascii=False)

    lines = [
        "// AUTO-GENERATED by tools/gen_od10_variants.py — 2026-11-16",
        "// 10 models × A/B/C: A current new, B legacy, C legacy PRE + current POST.",
        "// BLEND is intentionally removed. B7K MID is POST B2 / register 54.",
        "",
        "export type Od10Category = 'guitar' | 'bass';",
        "export type Od10Variant = 'A' | 'B' | 'C';",
        "export interface Od10Spec {",
        "  key: string; code: string; name: string; display: string; category: Od10Category;",
        "  group: string; variant: Od10Variant; aliases: string[]; knobs: string[];",
        "  defaults: Record<string, number>; eqRegs: Record<string, number>; levelRange?: [number, number];",
        "  baseRegs: Record<number, number>; descZh: string; descEn: string;",
        "}",
        "",
        "export const OD10_MODELS: Od10Spec[] = [",
    ]
    for x in out:
        lines += [
            "  {",
            f'    key: {q(x["key"])}, code: {q(x["code"])}, name: {q(x["name"])}, display: {q(x["display"])}, category: {q(x["category"])},',
            f'    group: {q(x["group"])}, variant: {q(x["variant"])}, aliases: {q(x["aliases"])},',
            f'    knobs: {q(x["knobs"])},',
            f'    defaults: {q(x["defaults"])},',
            f'    eqRegs: {q(x["eqRegs"])},',
            *([f'    levelRange: {q(x["levelRange"])},'] if x.get("levelRange") else []),
            f'    baseRegs: {{ {", ".join(f"{k}: {x["baseRegs"][k]}" for k in sorted(x["baseRegs"]))} }},',
            f'    descZh: {q(x["descZh"])}, descEn: {q(x["descEn"])},',
            "  },",
        ]
    lines += ["];", ""]
    OUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"wrote {OUT} ({len(out)} models; A/B/C)")


if __name__ == "__main__":
    main()
