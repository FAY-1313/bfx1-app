"""Regenerate src/data/_def/tone25.ts from the BFX1 25+25 package.

Source: BFX1_TEST_PACKAGE_20261116.zip / app_params/pre_circuit/
The package is the circuit pre-EQ variant requested by the user:
  N1 circuit + N4-A + N5 circuit + package N8 + package 35-band cab.
"""
from __future__ import annotations

import json
import re
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CURRENT = ROOT / "src/data/_def/tone25.ts"
PACKAGE = Path(r"C:\Users\FAY\Documents\Qoder\2026-11-15\14a63304\BFX1_TEST_PACKAGE_20261116.zip")
N4LF = Path(r"C:\Users\FAY\Documents\Qoder\2026-11-15\14a63304\n4_lowshelf_100_300_20261116\N4_LOW_100_300_PROPOSED.json")
OUT = CURRENT

# Chinese / English short descriptions shown under each model in the picker.
HEAD_DESC = {
    "g01-us-tight": ("美式高增益，紧致低频与快速瞬态，适合金属节奏。", "American high-gain, tight lows and fast attack; ideal for metal rhythms."),
    "g02-brit-crunch": ("英式 800 中频 crunch，经典摇滚节奏与主音。", "British 800-style crunch; classic rock rhythm and lead."),
    "g03-us-modern": ("现代美式高增益，厚低频与开阔高频。", "Modern American high-gain with big lows and open highs."),
    "g04-brit-chime": ("英式 Class A 清音/轻过载，明亮钟声与压缩感。", "British Class A clean/edge; bright chime and natural compression."),
    "g05-us-boutique": ("美式精品清音与歌唱中频，适合 Blues 与 Fusion。", "Boutique American clean with singing mids; blues and fusion."),
    "g06-us-clean": ("美式 6L6 清音平台，大动态、明亮高频。", "American 6L6 clean platform; wide dynamics and bright top."),
    "g07-us-fusion": ("热改英式高增益，紧凑中频，适合 Fusion/现代 Rock。", "Hot-rodded British high-gain with focused mids; fusion and modern rock."),
    "g08-brit-blues": ("JTM45 风格 Blues breakup，温暖中频。", "JTM45-style blues breakup with warm mids."),
    "g09-brit-class-a": ("EL84 Class A 轻过载，Vox 风格咬字。", "EL84 Class A edge with Vox-style bite."),
    "g10-us-focus": ("现代高增益，聚焦中频与快速瞬态。", "Modern high-gain with focused mids and fast transients."),
    "g11-us-brutal": ("5150 风格高增益，激进中高频，适合重型节奏。", "5150-style high-gain; aggressive upper mids for heavy rhythms."),
    "g12-brit-thick": ("Orange 厚中频，适合 Stoner/Doom/Rock。", "Orange-style thick mids; stoner, doom and rock."),
    "g13-us-ultra": ("超大低频现代高增益，适合低音弦与重型音色。", "Modern high-gain with huge lows; low tunings and heavy tones."),
    "g14-brit-headroom": ("Hiwatt 高 headroom，平坦清音与 Pedal Platform。", "Hiwatt-style high headroom; flat clean and pedal platform."),
    "g15-ger-punch": ("德式紧凑高增益，快速攻击与清晰中频。", "German tight high-gain; fast attack and clear mids."),
    "g16-us-lead": ("5150 II 主音通道，饱和度高、适合 Lead。", "5150 II lead channel; saturated and vocal for lead work."),
    "g17-us-black": ("EVH 风格蓝通道，锋利高增益。", "EVH-style blue channel; sharp and aggressive high-gain."),
    "g18-us-smooth": ("SLO 平滑高增益，歌唱主音。", "SLO-style smooth high-gain; singing lead voice."),
    "g19-ger-four": ("Diezel 通道 2/3，复杂中频与高增益。", "Diezel channels 2/3; complex mids and high-gain."),
    "g20-brit-plexi": ("Plexi 复古 crunch，经典 Rock 根基。", "Vintage Plexi crunch; the classic rock foundation."),
    "b01-us-bass": ("美式大功率贝斯，饱满低频与电子管压缩。", "American high-power bass; full lows and tube compression."),
    "b02-us-bass": ("现代 SVT 前级，灵活均衡与快速响应。", "Modern SVT preamp; flexible EQ and fast response."),
    "b03-us-solid": ("固态贝斯，干净快速与 Hi-Fi 高频。", "Solid-state bass; clean, fast and hi-fi top."),
    "b04-us-vintage": ("复古 Fender 贝斯，温暖低中频。", "Vintage Fender bass; warm low-mids."),
    "b05-brit-bass": ("Orange 电子管贝斯，厚中频与自然压缩。", "Orange valve bass; thick mids and natural compression."),
}
CAB_DESC = {
    "gc01-us-combo": ("美式 1x12 开放背板，温暖中频，适合清音与录音。", "American 1x12 open-back; warm mids for clean and recording."),
    "gc02-us-oversize": ("超大 4x12，低频冲击与现代高增益。", "Oversized 4x12; low-end punch for modern high-gain."),
    "gc03-brit-v30": ("V30 4x12，突出中频与摇滚切割。", "V30 4x12; forward mids and rock cut."),
    "gc04-brit-thick": ("厚实 4x12，低频饱满，适合 Stoner/Rock。", "Thick 4x12; full lows for stoner and rock."),
    "gc05-brit-chime": ("英式 2x12 开放音色，明亮钟声高频。", "British 2x12 open tone; bright chime."),
    "gc06-brit-tall": ("高箱体 4x12，低频深度与舞台投射。", "Tall 4x12; low-end depth and stage projection."),
    "gc07-brit-modern": ("现代英式 4x12，紧致低频与清晰中频。", "Modern British 4x12; tight lows and clear mids."),
    "gc08-us-clean": ("美式 2x12 清音，开放、明亮。", "American 2x12 clean; open and bright."),
    "gc09-brit-thick": ("紧凑 2x12，厚中频，易录音。", "Compact 2x12; thick mids and easy to record."),
    "gc10-us-lead": ("美式主音 4x12，平滑高频与冲击。", "American lead 4x12; smooth top and punch."),
    "gc11-brit-raw": ("粗粝英式 4x12，复古摇滚纹理。", "Raw British 4x12; vintage rock texture."),
    "gc12-ger-xxl": ("德式超大 4x12，低频规模与现代金属。", "German XXL 4x12; huge lows for modern metal."),
    "gc13-us-modern": ("现代美式 2x12，紧致、集中。", "Modern American 2x12; tight and focused."),
    "gc14-brit-blue": ("Blue 喇叭 2x12，温暖清音与 breakup。", "Blue-speaker 2x12; warm clean and breakup."),
    "gc15-us-boutique": ("精品 2x12，歌唱中频，适合 Fusion。", "Boutique 2x12; singing mids for fusion."),
    "gc16-solid-clean": ("固态清音 2x12，平坦、快速。", "Solid-state clean 2x12; flat and fast."),
    "gc17-us-ultra": ("高增益 2x12，低频控制与清晰度。", "High-gain 2x12; controlled lows and clarity."),
    "gc18-us-super": ("美式 4x10，快速低频与清音。", "American 4x10; fast lows and clean tone."),
    "gc19-us-oversize": ("超大 2x12，低频深度与便携性平衡。", "Oversized 2x12; low-end depth with portability."),
    "gc20-brit-green": ("Greenback 4x12，经典摇滚中频与温暖。", "Greenback 4x12; classic rock mids and warmth."),
    "bc01-us-bass": ("Ampeg 8x10，经典贝斯冲击与低频。", "Ampeg 8x10; classic bass punch and low end."),
    "bc02-us-bass": ("紧致 4x10，快速响应与中频。", "Tight 4x10; fast response and midrange."),
    "bc03-us-vintage": ("复古 1x15，温暖低频与圆润。", "Vintage 1x15; warm and round low end."),
    "bc04-us-hifi": ("Hi-Fi 4x10，清晰高频与动态。", "Hi-Fi 4x10; clear top and dynamics."),
    "bc05-us-vintage": ("双 15 复古，深沉低频与宽松感。", "Vintage 2x15; deep, relaxed low end."),
}


def parse_current_meta():
    text = CURRENT.read_text(encoding="utf-8")
    heads = {}
    cabs = {}
    for section, store in (("TONE25_HEADS", heads), ("TONE25_CABS", cabs)):
        start = text.index(section)
        end = text.index("];", start)
        block = text[start:end]
        for obj in re.split(r"\n  \{\n", block)[1:]:
            def s(name):
                m = re.search(name + r':\s*"([^"]*)"', obj)
                return m.group(1) if m else ""
            key = s("key")
            if key:
                store[key] = {
                    "image": s("image"),
                    "knobImage": s("knobImage"),
                }
    return heads, cabs


def words(bands):
    return [int(b["word_uint32"]) for b in bands]


def main():
    with zipfile.ZipFile(PACKAGE) as z:
        p = next(n for n in z.namelist() if "app_params/pre_circuit/" in n and n.endswith(".json"))
        data = json.loads(z.read(p))
    n4_data = json.loads(N4LF.read_text(encoding="utf-8"))
    n4_by_code = {x["code"]: x for x in n4_data["amps"]}
    meta_heads, meta_cabs = parse_current_meta()

    heads = []
    for a in data["amps"]:
        key = a["key"]
        old = meta_heads.get(key, {})
        zh, en = HEAD_DESC.get(key, ("", ""))
        n4 = words(a["n4Bands"])
        n4spec = n4_by_code.get(a["code"])
        if n4spec:
            n4 = words(n4spec["n4Bands"])
        heads.append({
            **{k: a[k] for k in ("key", "code", "category", "display", "power", "sourceTag",
                                "primaryCabKey", "topology", "gainLimit", "n8Mae", "n1Hz", "n5Hz", "clip")},
            "image": old.get("image", ""),
            "knobImage": old.get("knobImage", ""),
            "n1": words(a["n1Bands"]),
            "n4": n4,
            "n5": words(a["n5Bands"]),
            "n8": words(a["n8Bands"]),
            "baseRegs": {
                **{int(k): int(v) for k, v in a["baseRegs"].items()},
                **{68 + i: n4[i] for i in range(min(4, len(n4)))},
            },
            "descZh": zh,
            "descEn": en,
        })

    cabs = []
    for c in data["cabs"]:
        key = c["key"]
        old = meta_cabs.get(key, {})
        zh, en = CAB_DESC.get(key, ("", ""))
        cabs.append({
            **{k: c[k] for k in ("key", "code", "category", "top", "sub", "sourceTag", "mae", "f0Hz")},
            "image": old.get("image", ""),
            "bands": words(c["bands"]),
            "descZh": zh,
            "descEn": en,
        })

    def q(v):
        return json.dumps(v, ensure_ascii=False)

    def arr(v):
        return "[" + ", ".join(str(x) for x in v) + "]"

    def regs(v):
        return "{ " + ", ".join(f"{k}: {v[k]}" for k in sorted(v)) + " }"

    lines = [
        "// AUTO-GENERATED by tools/gen_tone25_package.py — 2026-11-16",
        "// BFX1 25 heads + 25 cabs, PRE_CIRCUIT package (N1 circuit + N4-A + N5 circuit + N8 + 35-band cabs).",
        "",
        "export type Tone25Category = 'guitar' | 'bass';",
        "export const TONE25_AMP_KNOBS = ['GAIN', 'BASS', 'MID', 'TREBLE', 'PRESENCE', 'VOLUME', 'MASTER'] as const;",
        "export interface Tone25HeadSpec {",
        "  key: string; code: string; category: Tone25Category; display: string; power: number;",
        "  sourceTag: string; image: string; knobImage: string; gainLimit: number; primaryCabKey: string;",
        "  n1Hz: number; n5Hz: number; topology: string; n8Mae: number;",
        "  clip: { gain: number; drive: number; vol1: number; vol2: number; dc1: number; dc2: number };",
        "  n1: number[]; n4: number[]; n5: number[]; n8: number[]; baseRegs: Record<number, number>;",
        "  descZh: string; descEn: string;",
        "}",
        "export interface Tone25CabSpec {",
        "  key: string; code: string; category: Tone25Category; top: string; sub: string;",
        "  sourceTag: string; image: string; mae: number; f0Hz: number; bands: number[];",
        "  descZh: string; descEn: string;",
        "}",
        "",
        "export const TONE25_HEADS: Tone25HeadSpec[] = [",
    ]
    for h in heads:
        lines += [
            "  {",
            f'    key: {q(h["key"])}, code: {q(h["code"])}, category: {q(h["category"])}, display: {q(h["display"])}, power: {h["power"]},',
            f'    sourceTag: {q(h["sourceTag"])}, image: {q(h["image"])}, knobImage: {q(h["knobImage"])}, gainLimit: {h["gainLimit"]}, primaryCabKey: {q(h["primaryCabKey"])},',
            f'    n1Hz: {h["n1Hz"]}, n5Hz: {h["n5Hz"]}, topology: {q(h["topology"])}, n8Mae: {h["n8Mae"]},',
            f'    clip: {{ gain: {h["clip"]["gain"]}, drive: {h["clip"]["drive"]}, vol1: {h["clip"]["vol1"]}, vol2: {h["clip"]["vol2"]}, dc1: {h["clip"]["dc1"]}, dc2: {h["clip"]["dc2"]} }},',
            f'    n1: {arr(h["n1"])},',
            f'    n4: {arr(h["n4"])},',
            f'    n5: {arr(h["n5"])},',
            f'    n8: {arr(h["n8"])},',
            f'    baseRegs: {regs(h["baseRegs"])},',
            f'    descZh: {q(h["descZh"])}, descEn: {q(h["descEn"])},',
            "  },",
        ]
    lines += ["];", "", "export const TONE25_CABS: Tone25CabSpec[] = ["]
    for c in cabs:
        lines += [
            "  {",
            f'    key: {q(c["key"])}, code: {q(c["code"])}, category: {q(c["category"])}, top: {q(c["top"])}, sub: {q(c["sub"])},',
            f'    sourceTag: {q(c["sourceTag"])}, image: {q(c["image"])}, mae: {c["mae"]}, f0Hz: {c["f0Hz"]},',
            f'    bands: {arr(c["bands"])},',
            f'    descZh: {q(c["descZh"])}, descEn: {q(c["descEn"])},',
            "  },",
        ]
    lines += ["];", ""]
    OUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"wrote {OUT} ({len(heads)} heads, {len(cabs)} cabs)")


if __name__ == "__main__":
    main()
