# -*- coding: utf-8 -*-
"""Generate BFX1 25+25 fixed-model base parameters.

Sources:
  - amp N8: reports/AMP_16BAND.json (A set, multi-level NAM fit)
  - cab 35: peq/<tag>/pure_35band.json (representative IR fit)
  - N4: per-model tonestack table below (type + frequency + Q/S), not one preset
  - N1/N5: per-model HPF/LPF cut table below
"""
import csv
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(r"C:\Users\FAY\Downloads\效果器箱头箱体开发\t3k_20_20261115")
APP = Path(r"C:\Users\FAY\Downloads\APK开发\bfx1app\01_app")
OUT_TS = APP / "src" / "data" / "_def" / "tone25.ts"
DOC = APP / "docs" / "bfx1_25x25_base"

PEQ_TS = (APP / "src" / "data" / "peqCodec.ts").read_text(encoding="utf-8")
FREQS = [float(x) for x in re.search(r"PEQ_FREQ_TABLE[^=]*=\s*\[(.*?)\];", PEQ_TS, re.S).group(1).replace("\n", "").split(",") if x.strip()]
QS = [float(x) for x in re.search(r"PEQ_Q_TABLE[^=]*=\s*\[(.*?)\];", PEQ_TS, re.S).group(1).replace("\n", "").split(",") if x.strip()]
SS = [float(x) for x in re.search(r"PEQ_S_TABLE[^=]*=\s*\[(.*?)\];", PEQ_TS, re.S).group(1).replace("\n", "").split(",") if x.strip()]
assert len(FREQS) > 300 and len(QS) > 90 and len(SS) > 20

TYPES = {"P": 0, "LS": 1, "HS": 2, "HPF": 4, "LPF": 5, "HPF1": 6, "LPF1": 7}
TYPE_NAME = {0: "PEAK", 1: "LOW", 2: "HIGH", 4: "HPF2", 5: "LPF2", 6: "HPF1", 7: "LPF1"}
GAIN_ZERO = 120


def nearest(table, value):
    return min(range(len(table)), key=lambda i: abs(table[i] - value))


def word(typ, hz, gain=0.0, q=0.71, s=0.71):
    g = max(0, min(180, round(GAIN_ZERO + gain / 0.2)))
    return (TYPES[typ] | (nearest(FREQS, hz) << 3) | (g << 12)
            | (nearest(QS, q) << 20) | (nearest(SS, s) << 27)) & 0xFFFFFFFF


def decode(w):
    typ = w & 7
    fi = (w >> 3) & 0x1FF
    gi = (w >> 12) & 0xFF
    qi = (w >> 20) & 0x7F
    si = (w >> 27) & 0x1F
    is_shelf = typ in (1, 2)
    return {
        "type": TYPE_NAME.get(typ, str(typ)),
        "type_id": typ,
        "freq_hz": FREQS[fi] if fi < len(FREQS) else 0,
        "gain_db": round(-24 + gi * 0.2, 1),
        "q": None if is_shelf else (QS[qi] if qi < len(QS) else 0),
        "s": (SS[si] if si < len(SS) else 0) if is_shelf else None,
        "word_uint32": int(w),
        "word_hex": "0x%08X" % int(w),
    }


FLAT = word("P", 1000, 0.0, 1.0, 0.71)


def n1_words(hz):
    return [word("HPF", hz, 0.0, 0.71, 0.71), FLAT, FLAT, FLAT]


def n5_words(hz):
    return [FLAT, FLAT, FLAT, word("LPF", hz, 0.0, 0.71, 0.71)]


def n4_words(bands):
    out = []
    for typ, hz, qs in bands:
        out.append(word(typ, hz, 0.0, qs, qs))
    return out


# type, hz, Q/S.  Address order: 68 TREBLE, 69 BASS, 70 MID, 71 PRESENCE.
HEADS = [
    dict(key="g01-us-tight", code="G-HEAD-01", cat="guitar", display="US TIGHT 100", power=100,
         tag="amp-01", img="amp-01-us-tight", knob="k01-mesa-dome", cls="HIGH-GAIN", gain=40,
         n1=60, n5=7000,
         n4=[("HS", 3000, .71), ("LS", 99, .71), ("P", 650, .89), ("P", 3500, .89)],
         topo="Mesa high-gain front panel / FMV-style, modern presence",
         clip=(12, 12, -4, -1, .02, .01)),
    dict(key="g02-brit-crunch", code="G-HEAD-02", cat="guitar", display="BRIT CRUNCH 100", power=100,
         tag="amp-02", img="amp-02-brit-crunch", knob="k02-marshall-barrel", cls="CRUNCH", gain=25,
         n1=70, n5=6500,
         n4=[("HS", 3000, .71), ("LS", 99, .71), ("P", 500, .71), ("P", 3000, .89)],
         topo="Marshall JCM800 FMV / 33k slope",
         clip=(10, 8, -5, -1.5, .03, .01)),
    dict(key="g03-us-modern", code="G-HEAD-03", cat="guitar", display="US MODERN 100", power=100,
         tag="amp-03", img="amp-03-us-modern", knob="k01-mesa-dome", cls="HIGH-GAIN", gain=40,
         n1=70, n5=6000,
         n4=[("HS", 3000, .71), ("LS", 99, .71), ("P", 749, .89), ("P", 3500, .89)],
         topo="Mesa Dual Rectifier FMV / modern high-gain",
         clip=(12, 12, -4, -1, .02, .01)),
    dict(key="g04-brit-chime", code="G-HEAD-04", cat="guitar", display="BRIT CHIME 30", power=30,
         tag="amp-04", img="amp-04-brit-chime", knob="k04-vox-tophat", cls="CLEAN", gain=20,
         n1=50, n5=7500,
         n4=[("HS", 3500, .71), ("LS", 99, .71), ("P", 794, .71), ("HS", 3500, .71)],
         topo="Vox AC30 Top Boost / interactive cut",
         clip=(4, 2, -6, -2, .05, .02)),
    dict(key="g05-us-boutique", code="G-HEAD-05", cat="guitar", display="US BOUTIQUE 50", power=50,
         tag="amp-05", img="amp-05-us-boutique", knob="k05-brushed-aluminum", cls="CRUNCH", gain=25,
         n1=60, n5=7000,
         n4=[("HS", 3170, .71), ("LS", 99, .71), ("P", 595, .89), ("P", 4000, .89)],
         topo="Dumble ODS / 100k slope, singing mids",
         clip=(8, 6, -5, -1.5, .04, .01)),
    dict(key="g06-us-clean", code="G-HEAD-06", cat="guitar", display="US CLEAN 85", power=85,
         tag="amp-06", img="amp-06-us-clean", knob="k03-fender-skirt", cls="CLEAN", gain=20,
         n1=45, n5=8000,
         n4=[("HS", 3000, .71), ("LS", 99, .71), ("P", 454, .71), ("P", 3170, .89)],
         topo="Fender Twin AB763 / 100k slope, bright cap",
         clip=(3, 0, -5, -1, .02, 0)),
    dict(key="g07-us-fusion", code="G-HEAD-07", cat="guitar", display="US FUSION 50", power=50,
         tag="amp-07", img="amp-07-us-fusion", knob="k05-brushed-aluminum", cls="HIGH-GAIN", gain=40,
         n1=60, n5=7000,
         n4=[("HS", 3500, .71), ("LS", 99, .71), ("P", 650, .89), ("P", 3500, .89)],
         topo="BadCat Lynx / hot-rodded British",
         clip=(11, 10, -4, -1, .03, .01)),
    dict(key="g08-brit-blues", code="G-HEAD-08", cat="guitar", display="BRIT BLUES 45", power=45,
         tag="amp-08", img="amp-08-brit-blues", knob="k02-marshall-barrel", cls="CRUNCH", gain=25,
         n1=60, n5=6500,
         n4=[("HS", 3000, .71), ("LS", 99, .71), ("P", 500, .71), ("P", 3000, .89)],
         topo="Marshall JTM45 / 5F6-A tone stack",
         clip=(9, 7, -5, -1.5, .03, .01)),
    dict(key="g09-brit-class-a", code="G-HEAD-09", cat="guitar", display="BRIT CLASS A 15", power=15,
         tag="amp-09", img="amp-09-brit-class-a", knob="k04-vox-tophat", cls="CLEAN", gain=20,
         n1=50, n5=7500,
         n4=[("HS", 3170, .71), ("LS", 95, .71), ("P", 794, .89), ("HS", 5990, .71)],
         topo="Vox AC15 Top Boost / EL84 cut",
         clip=(4, 2, -7, -2, .06, .02)),
    dict(key="g10-us-focus", code="G-HEAD-10", cat="guitar", display="US FOCUS 50", power=50,
         tag="amp-10", img="amp-10-us-focus", knob="k06-black-knurled", cls="HIGH-GAIN", gain=40,
         n1=65, n5=6500,
         n4=[("HS", 3000, .71), ("LS", 99, .71), ("P", 650, .89), ("P", 3500, .89)],
         topo="PRS Archon / focused high-gain",
         clip=(12, 10, -4, -1, .03, .01)),
    dict(key="g11-us-brutal", code="G-HEAD-11", cat="guitar", display="US BRUTAL 120", power=120,
         tag="amp-11", img="amp-11-us-brutal", knob="k06-black-knurled", cls="HIGH-GAIN", gain=40,
         n1=80, n5=5500,
         n4=[("HS", 3170, .71), ("LS", 99, .71), ("P", 650, .71), ("P", 3500, .89)],
         topo="Peavey 6505+ / 39k slope, aggressive upper mid",
         clip=(14, 12, -4, -1, .02, .01)),
    dict(key="g12-brit-thick", code="G-HEAD-12", cat="guitar", display="BRIT THICK 30", power=30,
         tag="amp-13", img="amp-12-brit-thick", knob="k07-orange-black", cls="CRUNCH", gain=25,
         n1=75, n5=6000,
         n4=[("HS", 3000, .71), ("LS", 109, .71), ("P", 694, .89), ("P", 3500, .89)],
         topo="Orange AD30 / thick British mids",
         clip=(9, 7, -5, -1.5, .03, .01)),
    dict(key="g13-us-ultra", code="G-HEAD-13", cat="guitar", display="US ULTRA 120", power=120,
         tag="amp-14", img="amp-13-us-ultra", knob="k01-mesa-dome", cls="HIGH-GAIN", gain=40,
         n1=70, n5=6000,
         n4=[("HS", 3000, .71), ("LS", 99, .71), ("P", 500, .71), ("P", 3500, .89)],
         topo="Bogner Uberschall / huge low end",
         clip=(14, 12, -4, -1, .02, .01)),
    dict(key="g14-brit-headroom", code="G-HEAD-14", cat="guitar", display="BRIT HEADROOM 100", power=100,
         tag="amp-15", img="amp-14-brit-headroom", knob="k09-chrome-knurled", cls="CLEAN", gain=20,
         n1=45, n5=7000,
         n4=[("HS", 4000, .71), ("LS", 120, .71), ("P", 1190, .89), ("P", 3500, .89)],
         topo="Hiwatt DR103 / flat, high headroom",
         clip=(2, 1, -4, -1, .01, 0)),
    dict(key="g15-ger-punch", code="G-HEAD-15", cat="guitar", display="GER PUNCH 20", power=20,
         tag="amp-16", img="amp-15-ger-punch", knob="k09-chrome-knurled", cls="HIGH-GAIN", gain=40,
         n1=70, n5=6000,
         n4=[("HS", 3000, .71), ("LS", 99, .71), ("P", 650, .71), ("P", 3500, .89)],
         topo="ENGL Ironball / tight German high-gain",
         clip=(12, 10, -4, -1, .03, .01)),
    dict(key="g16-us-lead", code="G-HEAD-16", cat="guitar", display="US LEAD 120", power=120,
         tag="amp-17", img="amp-16-us-lead", knob="k06-black-knurled", cls="HIGH-GAIN", gain=40,
         n1=80, n5=5800,
         n4=[("HS", 3170, .71), ("LS", 99, .71), ("P", 650, .71), ("P", 3500, .89)],
         topo="Peavey 5150 II / lead channel",
         clip=(13, 11, -4, -1, .02, .01)),
    dict(key="g17-us-black", code="G-HEAD-17", cat="guitar", display="US BLACK 100", power=100,
         tag="amp-18", img="amp-17-us-black", knob="k10-evh-stealth", cls="HIGH-GAIN", gain=40,
         n1=80, n5=5500,
         n4=[("HS", 3000, .71), ("LS", 99, .71), ("P", 650, .71), ("P", 3500, .89)],
         topo="EVH 5150III Stealth / blue channel",
         clip=(13, 12, -4, -1, .02, .01)),
    dict(key="g18-us-smooth", code="G-HEAD-18", cat="guitar", display="US SMOOTH 100", power=100,
         tag="amp-19", img="amp-18-us-smooth", knob="k09-chrome-knurled", cls="HIGH-GAIN", gain=40,
         n1=70, n5=6000,
         n4=[("HS", 3000, .71), ("LS", 99, .71), ("P", 650, .89), ("P", 3500, .89)],
         topo="Soldano SLO-100 / smooth lead",
         clip=(12, 10, -4, -1, .03, .01)),
    dict(key="g19-ger-four", code="G-HEAD-19", cat="guitar", display="GER FOUR 100", power=100,
         tag="amp-20", img="amp-19-ger-four", knob="k09-chrome-knurled", cls="HIGH-GAIN", gain=40,
         n1=70, n5=5500,
         n4=[("HS", 3000, .71), ("LS", 99, .71), ("P", 650, .89), ("P", 3500, .89)],
         topo="Diezel VH4 / channel 2-3",
         clip=(12, 10, -4, -1, .03, .01)),
    dict(key="g20-brit-plexi", code="G-HEAD-20", cat="guitar", display="BRIT PLEXI 100", power=100,
         tag="amp-21", img="amp-20-brit-plexi", knob="k02-marshall-barrel", cls="CRUNCH", gain=25,
         n1=60, n5=7000,
         n4=[("HS", 3000, .71), ("LS", 99, .71), ("P", 500, .71), ("HS", 3000, .71)],
         topo="Marshall 1959HW Plexi / 5F6-A tone stack",
         clip=(8, 6, -4, -1, .03, .01)),
    dict(key="b01-us-bass", code="B-HEAD-01", cat="bass", display="US BASS 300", power=300,
         tag="amp-12", img="amp-21-us-bass-300", knob="k08-ampeg-chrome-skirt", cls="BASS", gain=20,
         n1=35, n5=6000,
         n4=[("HS", 3000, .71), ("LS", 80, .71), ("P", 500, .71), ("P", 2500, .89)],
         topo="Ampeg SVT-CL / 250p treble, 100n bass",
         clip=(6, 4, -4, -1.5, .02, .01)),
    dict(key="b02-us-bass", code="B-HEAD-02", cat="bass", display="US BASS 1200", power=1200,
         tag="bass-amp-02", img="amp-22-us-bass-1200", knob="k08-ampeg-chrome-skirt", cls="BASS", gain=20,
         n1=35, n5=6000,
         n4=[("HS", 3000, .71), ("LS", 80, .71), ("P", 500, .71), ("P", 2500, .89)],
         topo="Ampeg SVT-4 PRO / tube preamp voicing",
         clip=(6, 4, -4, -1.5, .02, .01)),
    dict(key="b03-us-solid", code="B-HEAD-03", cat="bass", display="US SOLID 800", power=800,
         tag="bass-amp-03", img="amp-23-us-solid-800", knob="k06-black-knurled", cls="BASS", gain=20,
         n1=40, n5=7000,
         n4=[("HS", 4000, .71), ("LS", 80, .71), ("P", 800, .71), ("P", 4000, .89)],
         topo="GK RB800 / active solid-state tone",
         clip=(5, 3, -4, -1.5, .01, 0)),
    dict(key="b04-us-vintage", code="B-HEAD-04", cat="bass", display="US VINTAGE 100", power=100,
         tag="bass-amp-04", img="amp-24-us-vintage-100", knob="k03-fender-skirt", cls="BASS", gain=20,
         n1=35, n5=6000,
         n4=[("HS", 3000, .71), ("LS", 80, .71), ("P", 600, .71), ("P", 3000, .89)],
         topo="Fender Bassman 100T / vintage channel",
         clip=(5, 3, -4, -1.5, .02, .01)),
    dict(key="b05-brit-bass", code="B-HEAD-05", cat="bass", display="BRIT BASS 200", power=200,
         tag="bass-amp-05", img="amp-25-brit-bass-200", knob="k07-orange-black", cls="BASS", gain=20,
         n1=40, n5=5500,
         n4=[("HS", 3000, .71), ("LS", 100, .71), ("P", 700, .71), ("P", 3500, .89)],
         topo="Orange AD200B / valve bass, thick mids",
         clip=(7, 5, -4, -1.5, .03, .01)),
]

# 逐型号 N4 修正（type, hz, Q/S）。不是通用四段：
# 被动 FMV / Baxandall / 主动 EQ 的拐点、Q/S 与 presence 接法不同，全部按型号分开。
N4_TUNED = {
    "g01-us-tight": [("HS", 2800, .71), ("LS", 82, .89), ("P", 720, .89), ("P", 3800, 1.00)],
    "g02-brit-crunch": [("HS", 3200, .71), ("LS", 110, .71), ("P", 550, .71), ("P", 3500, .89)],
    "g03-us-modern": [("HS", 2500, .71), ("LS", 75, .89), ("P", 850, 1.00), ("P", 4000, .89)],
    "g04-brit-chime": [("HS", 3800, .71), ("LS", 95, .71), ("P", 900, .71), ("HS", 4200, .71)],
    "g05-us-boutique": [("HS", 3300, .71), ("LS", 120, .71), ("P", 620, .89), ("P", 4500, 1.00)],
    "g06-us-clean": [("HS", 2900, .71), ("LS", 90, .71), ("P", 420, .59), ("P", 3100, .89)],
    "g07-us-fusion": [("HS", 3600, .71), ("LS", 105, .71), ("P", 700, 1.00), ("P", 3900, .89)],
    "g08-brit-blues": [("HS", 3000, .71), ("LS", 130, .71), ("P", 450, .71), ("P", 3200, .89)],
    "g09-brit-class-a": [("HS", 3400, .71), ("LS", 85, .71), ("P", 880, .89), ("HS", 5800, .71)],
    "g10-us-focus": [("HS", 3100, .71), ("LS", 100, .71), ("P", 780, 1.00), ("P", 4000, 1.00)],
    "g11-us-brutal": [("HS", 3400, .71), ("LS", 70, .71), ("P", 620, .89), ("P", 3700, .71)],
    "g12-brit-thick": [("HS", 2800, .71), ("LS", 140, .71), ("P", 750, .89), ("P", 3300, 1.00)],
    "g13-us-ultra": [("HS", 2700, .71), ("LS", 65, .71), ("P", 480, .89), ("P", 3600, 1.00)],
    "g14-brit-headroom": [("HS", 4200, .71), ("LS", 115, .71), ("P", 1250, .89), ("HS", 3800, .71)],
    "g15-ger-punch": [("HS", 3300, .71), ("LS", 90, .71), ("P", 680, 1.00), ("P", 4200, .89)],
    "g16-us-lead": [("HS", 3500, .71), ("LS", 80, .71), ("P", 600, .89), ("P", 3600, 1.00)],
    "g17-us-black": [("HS", 3150, .71), ("LS", 95, .71), ("P", 720, .89), ("P", 4100, 1.00)],
    "g18-us-smooth": [("HS", 3000, .71), ("LS", 105, .71), ("P", 560, .71), ("HS", 3400, .71)],
    "g19-ger-four": [("HS", 2850, .71), ("LS", 85, .71), ("P", 820, 1.00), ("P", 3900, .89)],
    "g20-brit-plexi": [("HS", 3200, .71), ("LS", 125, .71), ("P", 470, .71), ("HS", 3100, .71)],
    "b01-us-bass": [("HS", 3000, .71), ("LS", 60, .71), ("P", 450, .89), ("P", 2800, .89)],
    "b02-us-bass": [("HS", 3300, .71), ("LS", 70, .71), ("P", 550, .89), ("P", 3200, .89)],
    "b03-us-solid": [("HS", 4200, .71), ("LS", 75, .71), ("P", 900, 1.00), ("P", 4500, .89)],
    "b04-us-vintage": [("HS", 3100, .71), ("LS", 90, .71), ("P", 650, .89), ("P", 3600, .89)],
    "b05-brit-bass": [("HS", 2900, .71), ("LS", 110, .71), ("P", 720, .89), ("P", 3400, 1.00)],
}

CUT_TUNED = {
    "g01-us-tight": (62, 6900), "g02-brit-crunch": (72, 6400), "g03-us-modern": (68, 6100),
    "g04-brit-chime": (48, 7600), "g05-us-boutique": (55, 7200), "g06-us-clean": (42, 8200),
    "g07-us-fusion": (66, 6800), "g08-brit-blues": (58, 6600), "g09-brit-class-a": (52, 7400),
    "g10-us-focus": (64, 6600), "g11-us-brutal": (82, 5400), "g12-brit-thick": (76, 5900),
    "g13-us-ultra": (72, 6050), "g14-brit-headroom": (43, 7100), "g15-ger-punch": (74, 6250),
    "g16-us-lead": (78, 5750), "g17-us-black": (84, 5480), "g18-us-smooth": (68, 6150),
    "g19-ger-four": (73, 5450), "g20-brit-plexi": (62, 7050),
    "b01-us-bass": (34, 6100), "b02-us-bass": (36, 5950), "b03-us-solid": (42, 6900),
    "b04-us-vintage": (33, 6200), "b05-brit-bass": (38, 5550),
}

PRIMARY_CAB_KEYS = {
    "g01-us-tight": "gc02-us-oversize", "g02-brit-crunch": "gc07-brit-modern",
    "g03-us-modern": "gc19-us-oversize", "g04-brit-chime": "gc14-brit-blue",
    "g05-us-boutique": "gc15-us-boutique", "g06-us-clean": "gc08-us-clean",
    "g07-us-fusion": "gc01-us-combo", "g08-brit-blues": "gc20-brit-green",
    "g09-brit-class-a": "gc05-brit-chime", "g10-us-focus": "gc13-us-modern",
    "g11-us-brutal": "gc10-us-lead", "g12-brit-thick": "gc04-brit-thick",
    "g13-us-ultra": "gc17-us-ultra", "g14-brit-headroom": "gc06-brit-tall",
    "g15-ger-punch": "gc12-ger-xxl", "g16-us-lead": "gc03-brit-v30",
    "g17-us-black": "gc11-brit-raw", "g18-us-smooth": "gc02-us-oversize",
    "g19-ger-four": "gc07-brit-modern", "g20-brit-plexi": "gc06-brit-tall",
    "b01-us-bass": "bc01-us-bass", "b02-us-bass": "bc02-us-bass",
    "b03-us-solid": "bc04-us-hifi", "b04-us-vintage": "bc05-us-vintage",
    "b05-brit-bass": "bc03-us-vintage",
}

CABS = [
    dict(key="gc01-us-combo", code="G-CAB-01", cat="guitar", top="1x12", sub="US COMBO", tag="cab-01", img="cab-01-us-combo"),
    dict(key="gc02-us-oversize", code="G-CAB-02", cat="guitar", top="4x12", sub="US OVERSIZE", tag="cab-02", img="cab-02-us-oversize"),
    dict(key="gc03-brit-v30", code="G-CAB-03", cat="guitar", top="4x12", sub="BRIT V30", tag="cab-03", img="cab-03-brit-v30"),
    dict(key="gc04-brit-thick", code="G-CAB-04", cat="guitar", top="4x12", sub="BRIT THICK", tag="cab-04", img="cab-04-brit-thick"),
    dict(key="gc05-brit-chime", code="G-CAB-05", cat="guitar", top="2x12", sub="BRIT CHIME", tag="cab-05", img="cab-05-brit-chime"),
    dict(key="gc06-brit-tall", code="G-CAB-06", cat="guitar", top="4x12", sub="BRIT TALL", tag="cab-07", img="cab-06-brit-tall"),
    dict(key="gc07-brit-modern", code="G-CAB-07", cat="guitar", top="4x12", sub="BRIT MODERN", tag="cab-08", img="cab-07-brit-modern"),
    dict(key="gc08-us-clean", code="G-CAB-08", cat="guitar", top="2x12", sub="US CLEAN", tag="cab-09", img="cab-08-us-clean"),
    dict(key="gc09-brit-thick", code="G-CAB-09", cat="guitar", top="2x12", sub="BRIT THICK", tag="cab-10", img="cab-09-brit-thick"),
    dict(key="gc10-us-lead", code="G-CAB-10", cat="guitar", top="4x12", sub="US LEAD", tag="cab-11", img="cab-10-us-lead"),
    dict(key="gc11-brit-raw", code="G-CAB-11", cat="guitar", top="4x12", sub="BRIT RAW", tag="cab-13", img="cab-11-brit-raw"),
    dict(key="gc12-ger-xxl", code="G-CAB-12", cat="guitar", top="4x12", sub="GER XXL", tag="cab-14", img="cab-12-ger-xxl"),
    dict(key="gc13-us-modern", code="G-CAB-13", cat="guitar", top="2x12", sub="US MODERN", tag="cab-15", img="cab-13-us-modern"),
    dict(key="gc14-brit-blue", code="G-CAB-14", cat="guitar", top="2x12", sub="BRIT BLUE", tag="cab-17", img="cab-14-brit-blue"),
    dict(key="gc15-us-boutique", code="G-CAB-15", cat="guitar", top="2x12", sub="US BOUTIQUE", tag="cab-18", img="cab-15-us-boutique"),
    dict(key="gc16-solid-clean", code="G-CAB-16", cat="guitar", top="2x12", sub="SOLID CLEAN", tag="cab-19", img="cab-16-solid-clean"),
    dict(key="gc17-us-ultra", code="G-CAB-17", cat="guitar", top="2x12", sub="US ULTRA", tag="cab-20", img="cab-17-us-ultra"),
    dict(key="gc18-us-super", code="G-CAB-18", cat="guitar", top="4x10", sub="US SUPER", tag="cab-21", img="cab-18-us-super"),
    dict(key="gc19-us-oversize", code="G-CAB-19", cat="guitar", top="2x12", sub="US OVERSIZE", tag="cab-22", img="cab-19-us-oversize"),
    dict(key="gc20-brit-green", code="G-CAB-20", cat="guitar", top="4x12", sub="BRIT GREEN", tag="cab-23", img="cab-20-brit-green"),
    dict(key="bc01-us-bass", code="B-CAB-01", cat="bass", top="8x10", sub="US BASS", tag="cab-06", img="cab-21-us-bass"),
    dict(key="bc02-us-bass", code="B-CAB-02", cat="bass", top="4x10", sub="US BASS", tag="cab-12", img="cab-22-us-bass"),
    dict(key="bc03-us-vintage", code="B-CAB-03", cat="bass", top="1x15", sub="US VINTAGE", tag="cab-16", img="cab-23-us-vintage"),
    dict(key="bc04-us-hifi", code="B-CAB-04", cat="bass", top="4x10", sub="US HIFI", tag="bass-cab-04", img="cab-24-us-hifi"),
    dict(key="bc05-us-vintage", code="B-CAB-05", cat="bass", top="2x15", sub="US VINTAGE", tag="bass-cab-05", img="cab-25-us-vintage"),
]


def load_json(path):
    if not path.exists():
        raise FileNotFoundError(path)
    return json.loads(path.read_text(encoding="utf-8"))


def main():
    amp_fit = load_json(ROOT / "reports" / "AMP_16BAND.json")
    heads = []
    for h0 in HEADS:
        h = dict(h0)
        if h["key"] in N4_TUNED:
            h["n4"] = N4_TUNED[h["key"]]
        if h["key"] in CUT_TUNED:
            h["n1"], h["n5"] = CUT_TUNED[h["key"]]
        fit = json.load(open(ROOT / "reports" / "refit25" / "amps" / (h["tag"] + ".json"), encoding="utf-8"))
        n8 = fit["words"]
        assert len(n8) == 16, (h["tag"], len(n8))
        gain, drive, vol1, vol2, dc1, dc2 = h["clip"]
        regs = {}
        for i, w in enumerate(n1_words(h["n1"])):
            regs[59 + i] = w
        for i, w in enumerate(n4_words(h["n4"])):
            regs[68 + i] = w
        for i, w in enumerate(n5_words(h["n5"])):
            regs[74 + i] = w
        for i, w in enumerate(n8):
            regs[83 + i] = w
        regs[57] = 0
        regs[64] = max(0, min(100, round(gain * 2)))
        regs[65] = 50 + round(dc1 * 100)
        regs[66] = round(288 + vol1 / .25)
        regs[72] = 0
        regs[79] = max(0, min(100, round(drive * 2)))
        regs[80] = 50 + round(dc2 * 100)
        regs[81] = round(288 + vol2 / .25)
        regs[239] = 500
        heads.append(dict(
            h, image=f"/assets/tone25/amps/{h['img']}.webp",
            knobImage=f"/assets/tone25/knobs/{h['knob']}.webp",
            primaryCabKey=PRIMARY_CAB_KEYS[h["key"]],
            sourceTag=h["tag"], n8Mae=round(fit["accuracy"]["mae_db"], 3),
            n1words=n1_words(h["n1"]), n4words=n4_words(h["n4"]), n5words=n5_words(h["n5"]),
            n8words=n8, baseRegs=regs,
            clipObj=dict(gain=gain, drive=drive, vol1=vol1, vol2=vol2, dc1=dc1, dc2=dc2),
        ))

    cabs = []
    for c in CABS:
        pq = load_json(ROOT / "peq" / c["tag"] / "pure_35band.json")
        cf = load_json(ROOT / "reports" / "refit25" / "cabs" / (c["tag"] + ".json"))
        bands = cf["words"]
        assert len(bands) == 35, (c["tag"], len(bands))
        cabs.append(dict(c, image=f"/assets/tone25/cabs/{c['img']}.webp",
                         sourceTag=c["tag"],
                         bands=bands, mae=round(cf["accuracy"]["mae_db"], 3),
                         f0=round(pq.get("resonance", {}).get("f0_hz", 0), 1)))

    # ── TS ──
    L = []
    L.append("// AUTO-GENERATED by tools/gen_tone25.py — 2026-11-15")
    L.append("// BFX1 25 heads + 25 cabs. N8 = multi-level NAM A fit; cab = representative IR 35-band fit.")
    L.append("")
    L.append("export type Tone25Category = 'guitar' | 'bass';")
    L.append("export const TONE25_AMP_KNOBS = ['GAIN', 'BASS', 'MID', 'TREBLE', 'PRESENCE', 'VOLUME', 'MASTER'] as const;")
    L.append("export interface Tone25HeadSpec {")
    L.append("  key: string; code: string; category: Tone25Category; display: string; power: number;")
    L.append("  sourceTag: string; image: string; knobImage: string; gainLimit: number; primaryCabKey: string;")
    L.append("  n1Hz: number; n5Hz: number; topology: string; n8Mae: number;")
    L.append("  clip: { gain: number; drive: number; vol1: number; vol2: number; dc1: number; dc2: number };")
    L.append("  n1: number[]; n4: number[]; n5: number[]; n8: number[]; baseRegs: Record<number, number>;")
    L.append("}")
    L.append("export interface Tone25CabSpec {")
    L.append("  key: string; code: string; category: Tone25Category; top: string; sub: string;")
    L.append("  sourceTag: string; image: string; mae: number; f0Hz: number; bands: number[];")
    L.append("}")
    L.append("")
    L.append("export const TONE25_HEADS: Tone25HeadSpec[] = [")
    for h in heads:
        clip = h["clipObj"]
        L.append("  {")
        L.append(f'    key: "{h["key"]}", code: "{h["code"]}", category: "{h["cat"]}", display: "{h["display"]}", power: {h["power"]},')
        L.append(f'    sourceTag: "{h["sourceTag"]}", image: "{h["image"]}", knobImage: "{h["knobImage"]}", gainLimit: {h["gain"]}, primaryCabKey: "{h["primaryCabKey"]}",')
        L.append(f'    n1Hz: {h["n1"]}, n5Hz: {h["n5"]}, topology: "{h["topo"]}", n8Mae: {h["n8Mae"]},')
        L.append("    clip: { gain: %s, drive: %s, vol1: %s, vol2: %s, dc1: %s, dc2: %s }," % (
            clip["gain"], clip["drive"], clip["vol1"], clip["vol2"], clip["dc1"], clip["dc2"]))
        L.append("    n1: [%s]," % ", ".join(str(x) for x in h["n1words"]))
        L.append("    n4: [%s]," % ", ".join(str(x) for x in h["n4words"]))
        L.append("    n5: [%s]," % ", ".join(str(x) for x in h["n5words"]))
        L.append("    n8: [%s]," % ", ".join(str(x) for x in h["n8words"]))
        L.append("    baseRegs: { %s }," % ", ".join(f"{k}: {v}" for k, v in sorted(h["baseRegs"].items())))
        L.append("  },")
    L.append("];")
    L.append("")
    L.append("export const TONE25_CABS: Tone25CabSpec[] = [")
    for c in cabs:
        L.append("  {")
        L.append(f'    key: "{c["key"]}", code: "{c["code"]}", category: "{c["cat"]}", top: "{c["top"]}", sub: "{c["sub"]}",')
        L.append(f'    sourceTag: "{c["sourceTag"]}", image: "{c["image"]}", mae: {c["mae"]}, f0Hz: {c["f0"]},')
        L.append("    bands: [%s]," % ", ".join(str(x) for x in c["bands"]))
        L.append("  },")
    L.append("];")
    L.append("")
    OUT_TS.parent.mkdir(parents=True, exist_ok=True)
    OUT_TS.write_text("\n".join(L), encoding="utf-8")

    # ── review docs ──
    DOC.mkdir(parents=True, exist_ok=True)
    full = {"generated": "2026-11-15", "amps": [], "cabs": []}
    for h in heads:
        full["amps"].append({
            "key": h["key"], "code": h["code"], "display": h["display"], "power": h["power"],
            "category": h["cat"], "sourceTag": h["sourceTag"], "primaryCabKey": h["primaryCabKey"], "topology": h["topo"],
            "gainLimit": h["gain"], "n8Mae": h["n8Mae"],
            "n1Hz": h["n1"], "n5Hz": h["n5"],
            "clip": h["clipObj"],
            "n1Bands": [decode(w) for w in h["n1words"]],
            "n4Bands": [decode(w) for w in h["n4words"]],
            "n5Bands": [decode(w) for w in h["n5words"]],
            "n8Bands": [decode(w) for w in h["n8words"]],
            "baseRegs": {str(k): v for k, v in sorted(h["baseRegs"].items())},
        })
    for c in cabs:
        full["cabs"].append({
            "key": c["key"], "code": c["code"], "top": c["top"], "sub": c["sub"],
            "category": c["cat"], "sourceTag": c["sourceTag"], "mae": c["mae"], "f0Hz": c["f0"],
            "bands": [decode(w) for w in c["bands"]],
        })
    (DOC / "BFX1_25HEADS_25CABS_BASE.json").write_text(
        json.dumps(full, ensure_ascii=False, indent=1), encoding="utf-8")

    with open(DOC / "BFX1_25HEADS_BASE.csv", "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh)
        w.writerow(["code", "key", "display", "power", "category", "gain_limit_db", "n1_hpf_hz", "n5_lpf_hz",
                    "bass_type", "bass_hz", "mid_type", "mid_hz", "treble_type", "treble_hz",
                    "presence_type", "presence_hz", "n8_mae_db"])
        for h in heads:
            n4 = [decode(x) for x in h["n4words"]]
            w.writerow([h["code"], h["key"], h["display"], h["power"], h["cat"], h["gain"], h["n1"], h["n5"],
                        n4[1]["type"], n4[1]["freq_hz"], n4[2]["type"], n4[2]["freq_hz"],
                        n4[0]["type"], n4[0]["freq_hz"], n4[3]["type"], n4[3]["freq_hz"], h["n8Mae"]])
    with open(DOC / "BFX1_25HEADS_N8_BANDS.csv", "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh)
        w.writerow(["code", "key", "band", "type", "freq_hz", "gain_db", "q", "s", "word_hex"])
        for h in heads:
            for i, b in enumerate([decode(x) for x in h["n8words"]], 1):
                w.writerow([h["code"], h["key"], i, b["type"], b["freq_hz"], b["gain_db"], b["q"], b["s"], b["word_hex"]])
    with open(DOC / "BFX1_25CABS_BASE.csv", "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh)
        w.writerow(["code", "key", "config", "name", "category", "f0_hz", "mae_db"])
        for c in cabs:
            w.writerow([c["code"], c["key"], c["top"], c["sub"], c["cat"], c["f0"], c["mae"]])
    with open(DOC / "BFX1_25CABS_35BANDS.csv", "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh)
        w.writerow(["code", "key", "band", "type", "freq_hz", "gain_db", "q", "s", "word_hex"])
        for c in cabs:
            for i, b in enumerate([decode(x) for x in c["bands"]], 1):
                w.writerow([c["code"], c["key"], i, b["type"], b["freq_hz"], b["gain_db"], b["q"], b["s"], b["word_hex"]])

    print("wrote", OUT_TS)
    print("heads", len(heads), "cabs", len(cabs))
    print("doc", DOC)


if __name__ == "__main__":
    main()
