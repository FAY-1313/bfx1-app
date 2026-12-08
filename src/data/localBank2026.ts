import type { LocalPreset } from '../services/localPresets';
import { TONE25_CABS, TONE25_HEADS } from './_def/tone25';
import { OD10_MODELS } from './_def/od10';
import { COMP_MODELS } from './_def/compressorDef';
import { CHORUS_PRESETS, DELAY_PRESETS, REVERB_PRESETS } from './_def/fxPresets';
import { HEAD_CHANNEL_FITS } from './_def/headFits';
import { peqAdjustGain } from './peqCodec';

/**
 * 我的音色库 · 2026-11-16 four-platform bank
 *
 * Four groups, four snapshots each.  A group keeps the same head/cab so group
 * switching is a parameter/FX switch, not a full amp re-model.
 *
 * ★ 2026-11-16（用户拍板，第二版）：
 *   1 组 = **直通四档**；箱头/箱体/效果器全部旁路。
 *          ★ 2026-12-08：1a 全旁路，1b–1d = 压缩器 + 激励器三档音量（1ST OD 四档都关）。
 *   2 组 = US CLEAN 85（美式 2x12 清音平台）
 *   3 组 = BRIT PLEXI 100 + BRIT TALL 4x12（马歇尔箱头/箱体）
 *   4 组 = US BASS 300（贝斯 8x10）
 *   · 2/3 组都是 CLEAN / CHORUS / RHYTHM / LEAD 四档，箱头两级 DRIVE
 *     （reg 64 增益级、reg 79 驱动级）与两级 VOLUME（reg 66 / reg 81）都按档位
 *     显式设置，落在 NAM 拟合的 clip 工作点附近，不做无意义的满量程堆叠。
 *   · 4 组贝斯四档，后两档允许过载踏板，但 DRIVE ≤ 5 dB。
 *
 * Every snapshot contains the chorus/delay/reverb parameter registers even
 * while that module is bypassed.  The switch-packs layer can therefore preload
 * them behind bypass and the next current channel only has to change the
 * bypass bit.
 */

export interface LocalTone {
  name: string;
  /** ★ 2026-11-30：箱头整组寄存器取自某个通道的 NAM 拟合（_def/headFits.ts 的 key）。
   *  给了它就不要再给 gainDb / volDb / driveDb / vol2Db —— 那些值已经在拟合结果里。 */
  headFit?: string;
  gainDb?: number;
  volDb?: number;
  /** 箱头 MASTER（reg 239），dB。不给 = 用该通道 / 型号自带的默认值（清音 −2，失真 −4…−8）。 */
  masterDb?: number;
  gate: number;
  /** 箱头第二级 DRIVE（reg 79）的绝对值，dB。优先于 driveSteps。 */
  driveDb?: number;
  /** Mx 限幅器补偿增益（reg 259），0…12 dB —— 削波后留了余量的音色用它把响度补回来。 */
  limGainDb?: number;
  /** 箱头第二级 DRIVE（reg 79）相对型号原值的增量（"两级"= +4） */
  driveSteps?: number;
  /** 箱头 VOL2（reg 81），dB；288 = 0 dB */
  vol2Db?: number;
  /** 激励器 PGA 档位，归一值 0…1；UI 档位 = round(v×10) = 0…10，3 dB/档 */
  boost?: number;
  od?: string;
  /** 过载踏板 DRIVE（dB） */
  odDriveDb?: number;
  odLevelDb?: number;
  comp?: string;
  /** 压缩器 PEAK REDUCTION 旋钮位置 0…1（LA-2A：reg 8 = 50 − 40n，reg 11 = 5 + 10n）。不给 = 型号默认。 */
  compPeak?: number;
  /** 压缩器补偿增益（reg 13），dB。不给 = 型号默认。 */
  compGainDb?: number;
  /** 箱头面板音色旋钮相对型号 12 点的偏移（dB，±9）：TREBLE 68 / BASS 69 / MID 70 / PRESENCE 71。 */
  eq?: { bass?: number; mid?: number; treble?: number; presence?: number };
  chorus?: string;
  delay?: string;
  reverb?: string;
  reverbMix?: number;
}

export interface LocalGroup {
  headKey: string;
  cabKey: string;
  tones: LocalTone[];
}

/* ══════════════════════════════════════════════════════════════════
 * 第 1 组：线材直通（A 组四档）
 *
 * ★★ 2026-11-16 第三次修版（以用户提供的固件文档为准）
 *   来源：`BFX1_频道1_A组_四档开机下发参数.docx`
 *        对应固件 tone_channels_v1.c 的 chf_A1 ~ chf_A4（2026-11-13 构建）。
 *
 *   与旧实现的差别（旧版是错的，用户听到「加载不对」就是这里）：
 *     · A 组开机只下发 **23 帧**（位图选中的 24 个地址，260 被固件跳过），
 *       不是整张 117 条表；箱体段 108–142 不在关键帧内，**不要写**。
 *     · 固件自带的 A2–A4 是 1ST OD 启用（42=0）、靠 45/46/49/56 区分线材听感；
 *       ★ 2026-12-08 起**恢复出厂音色不再这样做**（见下方 A_GROUP_VARIANTS 的说明）。
 *     · 固件自带四档 PGA 激励都是 0 dB（0x10，走 I2C，不在寄存器表里）。
 *     · 253（限幅旁路）：**1 组固定 = 1**，其余组 = 0（换组时必须写）。
 * ══════════════════════════════════════════════════════════════════ */
const A_GROUP_COMMON: Record<number, number> = {
  0: 0x1,        // 噪声门旁路
  1: 0x3,        // 噪声门/输入
  7: 0x1,        // 输入链路旁路位
  44: 0x50A781D6,
  47: 0x50A78AE7,
  50: 0x32,
  51: 0x114,
  53: 0x50A781D6,
  54: 0xC1384430,
  55: 0x50A78A6F,
  57: 0x1,       // DIST（箱头）旁路
  72: 0x1,       // 2ND OD（箱头）旁路
  107: 0x1,      // 箱体开关（关）
  215: 0x1,      // 合唱旁路
  221: 0x1,      // 延迟旁路
  224: 0x1,      // 混响旁路
  239: 0x1F4,    // 总音量 500（固件出厂值）
  253: 0x1,      // ★ 1 组固定：限幅旁路 = 1
  261: 0x32,     // M1 输出 50
};

/* ══════════════════════════════════════════════════════════════════
 * ★★★ 2026-12-08（用户拍板）：第 1 组**不再用 1ST OD 区分音色**。
 *
 *   用户原话：「恢复出厂音色里面，先关闭第一组的 1ST OD，不再使用这组参数来做音色区分。
 *             使用压缩器 + 激励器，做不同音量区分即可，依然是 1A 直通，全部 BYPASS，
 *             其他三个不同的音量搭配即可。」
 *
 *   · 四档的 1ST OD 全部旁路（42 = 1），OD 段系数四档相同（都用原 A1 的值，旁路后不起作用）；
 *   · 1a DIRECT：全旁路，激励 0 dB —— 与之前完全一样；
 *   · 1b / 1c / 1d：压缩器 LA-2A + 激励器，音量逐级 +3 dB（+3 / +6 / +9 dB，用户当天改定）。
 *
 * ★★★ 2026-12-09（用户报障「1 组没有做快切：组内切换和跨组一样慢」）：
 *   上一版三档**只差激励档位**（1 / 2 / 3 档）。激励器是 ES8311 的 PGA，不在固件 117 条频道表里，
 *   于是 1b / 1c / 1d 三张表**一条不差** —— 固件在 E9 提交时按相邻两张表的差异重算快切表，
 *   差异为 0 的这两条边（1b↔1c、1c↔1d）是全 16 档里唯一没有差异的；2–4 组每一对相邻档都有差异，
 *   它们的组内切换都是快的。（固件源码不在手里，「差异为 0 就退回全量」是按现象推的，未经固件方确认。）
 *
 *   现在把音量差放进表里：三档激励器同为 1 档（+3 dB），差的那部分交给压缩器补偿增益（reg 13，1 dB / 格）：
 *       1b = 激励 +3 dB · 压缩增益 2 dB（LA-2A 型号默认）      → +3 dB
 *       1c = 激励 +3 dB · 压缩增益 5 dB（比 1b 多 3 dB）        → +6 dB
 *       1d = 激励 +3 dB · 压缩增益 8 dB（比 1b 多 6 dB）        → +9 dB
 *   相邻档各有 1 条差异（reg 13），1a ↔ 1b / 1d 仍是压缩开关 + 压缩参数那几条。
 *   ⚠️ 改完要重新生成 factoryBank2026.ts：tools/gen_factory_bank.sh
 * ══════════════════════════════════════════════════════════════════ */
/** 1ST OD 段四档共用的 5 条：42 = 1（旁路）+ 原 A1 的系数 */
const A_GROUP_OD_OFF: Record<number, number> = {
  42: 0x1, 45: 0x50A78A6F, 46: 0xC1882540, 49: 0x8, 56: 0x5106EAEA,
};

/** boost = 激励器归一值（0…1，×10 = 档位，3 dB / 档）；comp = 压缩器型号 id；
 *  compGainDb = 压缩器补偿增益（reg 13，0…12 dB），不给 = 型号默认 */
const A_GROUP_VARIANTS: Array<{ name: string; comp?: string; boost?: number; compGainDb?: number }> = [
  { name: 'DIRECT' },
  { name: 'DIRECT +3dB', comp: 'la2a', boost: 0.1 },
  { name: 'DIRECT +6dB', comp: 'la2a', boost: 0.1, compGainDb: 5 },
  { name: 'DIRECT +9dB', comp: 'la2a', boost: 0.1, compGainDb: 8 },
];

function makePassthroughPreset(fwIndex: number, slot: number): LocalPreset {
  const v = A_GROUP_VARIANTS[fwIndex];
  const comp = v.comp ? COMP_MODELS.find((m) => m.id === v.comp) : undefined;
  const boostOn = v.boost !== undefined && v.boost > 0;
  const registers: Record<number, number> = {
    ...A_GROUP_COMMON,
    ...A_GROUP_OD_OFF,
    /* 压缩器：整套型号参数 + 7 = 0（开）；不带压缩的档保持 A_GROUP_COMMON 里的 7 = 1 */
    ...(comp ? { ...comp.regs, 7: 0 } : {}),
    ...(comp && v.compGainDb !== undefined ? { 13: Math.max(0, Math.min(12, Math.round(v.compGainDb))) } : {}),
  };
  return {
    slot,
    name: v.name,
    nameEn: v.name,
    playMode: 'guitar',
    modules: {
      'noise-gate': false,
      boost: boostOn,        // 开 → 载入 / 上传时按 BOOST 档位写 PGA；关 → 0 dB
      compressor: !!comp,
      overdrive: false,      // ★ 2026-12-08：四档 1ST OD 全部旁路
      'amp-head': false,
      cabinet: false,
      chorus: false,
      delay: false,
      reverb: false,
    },
    /* 直通档没有箱头 / 箱体 / 过载型号；带压缩的档记压缩器型号，界面才能显示对的旋钮 */
    subModels: comp ? { compressor: comp.id } : {},
    knobValues: boostOn ? { boost: { BOOST: v.boost as number } } : {},
    registers,
    savedAt: Date.now() - (slot - 1),
  };
}

const GROUPS: LocalGroup[] = [
  /* ★★ 2026-11-30 v5（用户：重做「恢复默认音色」，且不能和「我的音色」重复）
     恢复默认音色 = 1 组线材直通（上面的 A 组四档，不动）+ 下面三组。
     这三组的型号（US TIGHT / BRIT PLEXI / US BASS 300）在「我的音色」里都不出现。
     箱头、箱体都是 NAM / IR 拟合值；电平规则与「我的音色」相同：
       清音档 2ND OD DRIVE 0、VOLUME 0 dB、MASTER −2；失真档用型号自带的 DRIVE / VOLUME / MASTER。
     ⚠️ 改完这里要重新生成 factoryBank2026.ts：tools/gen_factory_bank.sh */
  /* ── 第 2 组：US TIGHT 100（Mesa Badlander 三个通道）+ 4x12 US OVERSIZE —— ★ 2026-11-30 v8（用户）：与「我的音色」的 US CLEAN 组对换位置 ── */
  {
    headKey: 'g01-us-tight',
    cabKey: 'gc02-us-oversize',
    tones: [
      { name: 'TIGHT CLEAN', headFit: 'g01-us-tight@clean', limGainDb: 2, boost: 0.3, gate: 0.20, comp: 'la2a', reverb: 'reverb-room', reverbMix: 10 },
      { name: 'TIGHT CRUNCH', headFit: 'g01-us-tight@crunch', limGainDb: 0, boost: 0.3, gate: 0.22, reverb: 'reverb-room', reverbMix: 10 },
      /* ★ 2026-11-30 v7：这两档照用户自己调的预设（截图读数）：
           RHYTHM = 不开过载，激励 5 档 + LA-2A，BASS / TREBLE / PRESENCE 提、VOLUME −10；
           LEAD   = 激励 3 档 + TS9（DRIVE 19 dB、LEVEL 开到顶），MID 挖 6 dB，延迟 + 弹簧混响。 */
      { name: 'TIGHT RHYTHM', headFit: 'g01-us-tight@crush', volDb: -10, masterDb: -9.5, eq: { bass: 6, treble: 6, presence: 5 }, limGainDb: 0, boost: 0.5, gate: 0.90, comp: 'la2a', compPeak: 0.5, compGainDb: 6, reverb: 'reverb-spring', reverbMix: 12 },
      { name: 'TIGHT LEAD', headFit: 'g01-us-tight@crush', eq: { bass: 6, mid: -6, treble: 6, presence: 5.5 }, limGainDb: 0, boost: 0.3, gate: 0.30, od: 'od10-g-od-01', odDriveDb: 19, odLevelDb: -0.5, delay: 'delay-analog', reverb: 'reverb-spring', reverbMix: 12 },
    ],
  },
  /* ── 第 3 组：BRIT PLEXI 100（Marshall 1959）+ 4x12 BRIT TALL ──
     CLEAN / CRUNCH 是把 GAIN 关小得到的：2ND OD DRIVE 0、VOLUME 0 dB；RHYTHM / LEAD 用型号默认值。 */
  {
    headKey: 'g20-brit-plexi',
    cabKey: 'gc06-brit-tall',
    tones: [
      { name: 'PLEXI CLEAN', gainDb: 10, volDb: -10, driveDb: 0, vol2Db: 0, masterDb: -2, limGainDb: 0, boost: 0.3, gate: 0.20, comp: 'la2a', reverb: 'reverb-room', reverbMix: 10 },
      { name: 'PLEXI CRUNCH', gainDb: 34, volDb: -24, driveDb: 0, vol2Db: 0, masterDb: -4, limGainDb: 0, boost: 0.5, gate: 0.40, reverb: 'reverb-room', reverbMix: 10 },
      { name: 'PLEXI RHYTHM', limGainDb: 0, boost: 0.5, gate: 0.90, comp: 'la2a', compPeak: 0.5, compGainDb: 6, reverb: 'reverb-room', reverbMix: 10 },
      { name: 'PLEXI LEAD', limGainDb: 0, boost: 0.3, gate: 0.30, od: 'od10-g-od-03', odDriveDb: 19, odLevelDb: -0.5, delay: 'delay-digital', reverb: 'reverb-hall', reverbMix: 14 },
    ],
  },
  /* ── 第 4 组：US BASS 300（Ampeg SVT-CL）+ 8x10 US BASS ──
     清音箱头，四档都用型号默认电平；后两档的过载 DRIVE 不超过 5 dB（用户 2026-11-16 定）。 */
  {
    headKey: 'b01-us-bass',
    cabKey: 'bc01-us-bass',
    tones: [
      { name: 'BASS CLEAN', limGainDb: 0, boost: 0.3, gate: 0.20, comp: 'bassist' },
      { name: 'BASS ROUND', gainDb: 14, limGainDb: 0, boost: 0.3, gate: 0.22, comp: 'bassist' },
      { name: 'BASS BRIGHT', limGainDb: 0, boost: 0.3, gate: 0.26, comp: 'bassist', od: 'od10-b-od-01', odDriveDb: 3, odLevelDb: -10, reverb: 'reverb-room', reverbMix: 6 },
      { name: 'BASS DRIVE', limGainDb: 0, boost: 0.3, gate: 0.30, comp: 'bassist', od: 'od10-b-od-02', odDriveDb: 5, odLevelDb: -8, reverb: 'reverb-room', reverbMix: 6 },
    ],
  },
];

const CHORUS_SAFE: Record<number, number> = { 216: 20, 217: 4, 218: 5, 219: 2, 220: 2 };
const DELAY_SAFE: Record<number, number> = { 222: 33, 223: 230 };
const REVERB_SAFE: Record<number, number> = { 225: 5, 226: 12, 227: 106, 228: 95, 229: 0 };   // 227 与 reverb-room 新值一致
const CAB_FIXED: Record<number, number> = { 253: 0, 254: 47, 255: 1, 256: 150, 257: 40, 258: 12, 259: 0 };

function cabRegs(cabKey: string): Record<number, number> {
  const cab = TONE25_CABS.find((c) => c.key === cabKey) ?? TONE25_CABS[0];
  const out: Record<number, number> = { 107: 0 };
  for (let i = 0; i < Math.min(35, cab.bands.length); i++) out[108 + i] = cab.bands[i];
  return { ...out, ...CAB_FIXED };
}

/** ★ 2026-12-09：导出给 tools/genCommunityTones.ts 用（社区音色与本地库同一套造表规则）。 */
export function makePreset(group: LocalGroup, tone: LocalTone, slot: number, savedAt: number): LocalPreset {
  const head = TONE25_HEADS.find((h) => h.key === group.headKey) ?? TONE25_HEADS[0];
  const od = tone.od ? OD10_MODELS.find((m) => m.key === tone.od) : undefined;
  const comp = tone.comp ? COMP_MODELS.find((m) => m.id === tone.comp) : undefined;
  const chorus = tone.chorus ? CHORUS_PRESETS.find((p) => p.key === tone.chorus) : undefined;
  const delay = tone.delay ? DELAY_PRESETS.find((p) => p.key === tone.delay) : undefined;
  const reverb = tone.reverb ? REVERB_PRESETS.find((p) => p.key === tone.reverb) : undefined;

  const registers: Record<number, number> = {
    ...head.baseRegs,
    ...cabRegs(group.cabKey),
    0: 0,
    1: Math.max(0, Math.min(100, Math.round(tone.gate * 10) * 10)),
    3: 50,
    261: 50,
    /* ★ 2026-11-16：253（限幅旁路）与组号绑定 —— 第 2/3/4 组必须写 0；
       第 1 组那四档在 makePassthroughPreset 里写 1。 */
    253: 0,
  };
  const lim = head.gainLimit;
  /* ★ 2026-11-30：有通道拟合时，箱头 59–98 整组用拟合值（含 GAIN / VOL1 / DRIVE / VOL2）。 */
  const fit = tone.headFit ? HEAD_CHANNEL_FITS[tone.headFit] : undefined;
  if (fit) Object.assign(registers, fit.regs);
  if (tone.gainDb !== undefined) registers[64] = Math.max(0, Math.min(92, Math.round(tone.gainDb * 2)));
  if (tone.volDb !== undefined) registers[66] = Math.max(166, Math.min(288, Math.round(288 + tone.volDb * 4)));
  registers[239] = tone.masterDb !== undefined
    ? Math.max(100, Math.min(500, Math.round(500 + tone.masterDb * 10)))
    : (fit?.masterReg ?? head.baseRegs[239] ?? 500);
  /* 限幅器（只对给了 limGainDb 的档 —— 即「我的音色」；出厂冻结库不动）：
     启动 0.1 ms、拐点 6 dB（原 0.2 ms / 12 dB），补偿增益按档位给 */
  if (tone.limGainDb !== undefined) {
    registers[255] = 0;
    registers[258] = 6;
    registers[259] = Math.max(0, Math.min(12, Math.round(tone.limGainDb)));
  }
  /* ★ 2026-11-16：箱头有**两级 DRIVE / 两级 VOLUME** —— DRIVE(79) 与 VOL2(81)
     以前一直沿用型号原值，导致"失真度不够 / 后级音量跟不上"。
     现在按档位显式设置：DRIVE 在型号原值上 +0/2/4/6，VOL2 直接给 dB。 */
  if (tone.driveDb !== undefined) {
    registers[79] = Math.max(0, Math.min(92, Math.round(tone.driveDb * 2)));
  } else if (tone.driveSteps) {
    registers[79] = Math.max(0, Math.min(46, (head.baseRegs[79] ?? 0) + tone.driveSteps));
  }
  if (tone.vol2Db !== undefined) {
    /* ★ 2026-11-30：VOL2 下限从 −10 dB 放到 −24 dB —— 它要给 N8 + 箱体的峰值增益留余量（协议允许到 −72）。 */
    registers[81] = Math.max(192, Math.min(288, Math.round(288 + tone.vol2Db * 4)));
  }

  if (tone.eq) {
    const EQ_ADDR = { treble: 68, bass: 69, mid: 70, presence: 71 } as const;
    for (const k of Object.keys(EQ_ADDR) as Array<keyof typeof EQ_ADDR>) {
      const d = tone.eq[k];
      const base = registers[EQ_ADDR[k]];
      if (d && typeof base === 'number') registers[EQ_ADDR[k]] = peqAdjustGain(base, Math.max(-9, Math.min(9, d)));
    }
  }

  if (od) {
    Object.assign(registers, od.baseRegs);
    registers[42] = 0;
    registers[49] = Math.max(0, Math.min(92, Math.round((tone.odDriveDb ?? (od.baseRegs[49] ?? 40) / 2) * 2)));
    /* ★ 2026-11-30 v7：LEVEL 只用旋钮能到的范围（−10…0 dB = reg 248…288），否则 UI 显示不出来 */
    registers[51] = Math.max(248, Math.min(288, Math.round(288 + (tone.odLevelDb ?? -3) * 4)));
  } else {
    registers[42] = 1;
  }

  if (comp) {
    Object.assign(registers, comp.regs);
    registers[7] = 0;
    if (tone.compPeak !== undefined) {
      const n = Math.max(0, Math.min(1, tone.compPeak));
      registers[8] = Math.round(50 - 40 * n);
      registers[11] = Math.round(5 + 10 * n);
    }
    if (tone.compGainDb !== undefined) registers[13] = Math.max(0, Math.min(12, Math.round(tone.compGainDb)));
  } else {
    registers[7] = 1;
  }

  /* 即使模块关闭也带上参数：换组时 switchPacks 会在 bypass 状态下预加载，
     下次在当前频道开启效果时只翻 bypass 位。 */
  Object.assign(registers, CHORUS_SAFE, DELAY_SAFE, REVERB_SAFE);
  if (chorus) Object.assign(registers, chorus.regs);
  registers[215] = chorus ? 0 : 1;

  if (delay) Object.assign(registers, delay.regs);
  registers[221] = delay ? 0 : 1;

  if (reverb) Object.assign(registers, reverb.regs);
  registers[224] = reverb ? 0 : 1;
  if (tone.reverbMix !== undefined) registers[229] = Math.max(0, Math.min(100, Math.round(tone.reverbMix)));

  const modules: Record<string, boolean> = {
    'noise-gate': true,
    /* ★ 2026-11-16：激励器进入预设存储。boost 走 PGA I2C，没有寄存器；
       模块开关必须为 true，载入路径才会 writePGA(round(BOOST×10))，
       否则会按旧逻辑写 0 dB。 */
    boost: tone.boost !== undefined && tone.boost > 0,
    compressor: !!comp,
    overdrive: !!od,
    dist: false,
    'amp-head': true,
    cabinet: true,
    chorus: !!chorus,
    delay: !!delay,
    reverb: !!reverb,
  };

  const subModels: Record<string, string> = {
    'amp-head': head.key,
    cabinet: group.cabKey,
    compressor: comp?.id ?? '',
    overdrive: od?.key ?? '',
    chorus: chorus?.key ?? '',
    delay: delay?.key ?? '',
    reverb: reverb?.key ?? '',
  };

  return {
    slot,
    name: tone.name,
    nameEn: tone.name,
    playMode: head.category,
    modules,
    subModels,
    knobValues: {
      'noise-gate': { THRESHOLD: tone.gate },
      'amp-head': {
        GAIN: (registers[64] ?? 0) / (lim * 2),
        VOLUME: ((registers[66] ?? 216) - 166) / 122,
        MASTER: ((registers[239] ?? 500) - 100) / 400,
      },
      /* ★ 2026-11-16：激励器档位随预设保存（0…1 归一，UI 显示 0…10 档）。
         没有这一项时，载入会按「老音色无 boost」写 PGA 0 dB。 */
      ...(tone.boost !== undefined ? { boost: { BOOST: tone.boost } } : {}),
    },
    registers,
    savedAt,
  };
}

/** Build the 16 local-bank seeds: group 1 = firmware cable passthrough, then three amp groups. */
export function buildLocalBank2026Seeds(): LocalPreset[] {
  const out: LocalPreset[] = [];
  let slot = 1;
  /* 1 组（1–4）= 固件 1a–1d 线材直通 */
  for (let i = 0; i < 4; i++) {
    out.push(makePassthroughPreset(i, slot));
    slot++;
  }
  /* 2–4 组（5–16）= 三套箱头平台 × 四档 */
  for (const group of GROUPS) {
    for (const tone of group.tones) {
      out.push(makePreset(group, tone, slot, Date.now() - (slot - 1)));
      slot++;
    }
  }
  return out;
}

/* ═══════════════════════════════════════════════════════════════════
   ★ 2026-11-17（v4.24 用户拍板）：「我的音色库」新 16 档
   —— 与出厂默认 16 档完全不同，另选 4 套平台：12 吉他 + 4 贝斯。
   出厂默认已冻结到 factoryBank2026.ts（旧的 US CLEAN / PLEXI / BASS300 等），
   这里的新音色只影响 App 库显示/保存，不影响「恢复出厂音色」按钮。
   ═══════════════════════════════════════════════════════════════════ */
const MY_GROUPS: LocalGroup[] = [
  /* ★★ 2026-11-30 v5：四组的箱头、箱体全部是 NAM / IR 拟合值，电平按用户规则走：
       · 清音档：2ND OD（第二级）DRIVE 0、VOLUME 0 dB，余量放在 VOL1；MASTER −2 dB。
       · 失真档：VOLUME 只跟着 DRIVE 一起动（型号 / 通道自带），MASTER −4…−8 dB（型号 / 通道自带）。
     所以大多数档不再写 gain / vol / drive / master —— 直接用型号或通道的默认值。
     激励器统一 3 档；限幅器补偿增益（limGainDb）只用来把清音档的响度往失真档靠。 */
  /* 1 组：US CLEAN 85（Fender Twin 两个通道）+ 2x12 US CLEAN —— ★ 2026-11-30 v8（用户）：与出厂默认的 US TIGHT 组对换位置 */
  {
    headKey: 'g06-us-clean',
    cabKey: 'gc08-us-clean',
    tones: [
      { name: 'US CLEAN', headFit: 'g06-us-clean@norm', limGainDb: 4, boost: 0.3, gate: 0.20, comp: 'la2a', reverb: 'reverb-room', reverbMix: 10 },
      { name: 'US CHORUS', headFit: 'g06-us-clean@vibrato', limGainDb: 4, boost: 0.3, gate: 0.20, comp: 'la2a', chorus: 'chorus-ce2', reverb: 'reverb-room', reverbMix: 12 },
      { name: 'US CRUNCH', headFit: 'g06-us-clean@norm', volDb: -9, masterDb: -2, limGainDb: 2, boost: 0.5, gate: 0.40, od: 'od10-g-od-02', odDriveDb: 30, odLevelDb: -10, reverb: 'reverb-room', reverbMix: 10 },
      { name: 'US LEAD', headFit: 'g06-us-clean@norm', volDb: -9, masterDb: -2, limGainDb: 0, boost: 0.5, gate: 0.50, od: 'od10-g-od-01', odDriveDb: 40, odLevelDb: -10, delay: 'delay-analog', reverb: 'reverb-hall', reverbMix: 14 },
    ],
  },
  /* 2 组：BRIT CHIME 30（Vox AC30 Top Boost）+ 2x12 BRIT BLUE —— 清音箱头：2ND OD DRIVE 0、VOLUME 0 dB、MASTER −2。
     CLEAN / CHORUS 把 GAIN 关小 12 dB（少一点破音），CRUNCH / LEAD 用型号默认 GAIN。 */
  {
    headKey: 'g04-brit-chime',
    cabKey: 'gc14-brit-blue',
    tones: [
      { name: 'CHIME CLEAN', gainDb: 28, volDb: -13, limGainDb: 2, boost: 0.3, gate: 0.20, comp: 'la2a', reverb: 'reverb-room', reverbMix: 10 },
      { name: 'CHIME CHORUS', gainDb: 28, volDb: -13, limGainDb: 2, boost: 0.3, gate: 0.20, comp: 'la2a', chorus: 'chorus-ce1', reverb: 'reverb-room', reverbMix: 12 },
      { name: 'CHIME CRUNCH', limGainDb: 0, boost: 0.5, gate: 0.40, comp: 'la2a', compPeak: 0.5, compGainDb: 6, reverb: 'reverb-room', reverbMix: 10 },
      { name: 'CHIME LEAD', limGainDb: 0, boost: 0.5, gate: 0.40, od: 'od10-g-od-01', odDriveDb: 24, odLevelDb: -0.5, delay: 'delay-analog', reverb: 'reverb-hall', reverbMix: 14 },
    ],
  },
  /* 3 组：GER PUNCH 20（ENGL Ironball）+ 4x12 GER XXL。
     CLEAN / EDGE 是把 GAIN 关小得到的清音档 → 按清音规则：DRIVE 0、VOLUME 0 dB、MASTER −2。 */
  {
    headKey: 'g15-ger-punch',
    cabKey: 'gc12-ger-xxl',
    tones: [
      { name: 'PUNCH CLEAN', eq: { bass: 9, treble: 6, presence: 6 }, gainDb: 12, volDb: -14, driveDb: 0, vol2Db: 0, masterDb: -2, limGainDb: 0, boost: 0.3, gate: 0.20, comp: 'la2a', reverb: 'reverb-room', reverbMix: 10 },
      { name: 'PUNCH EDGE', eq: { bass: 7, treble: 4, presence: 4 }, gainDb: 24, volDb: -19, driveDb: 0, vol2Db: 0, masterDb: -2, limGainDb: 0, boost: 0.3, gate: 0.22, comp: 'cs2', chorus: 'chorus-ce2', reverb: 'reverb-room', reverbMix: 11 },
      { name: 'PUNCH RHYTHM', limGainDb: 0, boost: 0.5, gate: 0.90, comp: 'la2a', compPeak: 0.5, compGainDb: 6, reverb: 'reverb-room', reverbMix: 10 },
      { name: 'PUNCH LEAD', limGainDb: 2, boost: 0.3, gate: 0.30, od: 'od10-g-od-06', odDriveDb: 19, odLevelDb: -0.5, delay: 'delay-digital', reverb: 'reverb-hall', reverbMix: 14 },
    ],
  },
  /* 4 组：US BASS 1200（Ampeg SVT-4 PRO）+ 4x10 US BASS —— 清音箱头，四档都用型号默认电平 */
  {
    headKey: 'b02-us-bass',
    cabKey: 'bc02-us-bass',
    tones: [
      { name: 'BASS 1200 CLEAN', limGainDb: 0, boost: 0.3, gate: 0.20, comp: 'bassist' },
      { name: 'BASS 1200 ROUND', limGainDb: 0, boost: 0.3, gate: 0.22, comp: 'bassist', chorus: 'chorus-ce2' },
      { name: 'BASS 1200 BRIGHT', limGainDb: 0, boost: 0.3, gate: 0.26, comp: 'bassist', od: 'od10-b-od-01', odDriveDb: 6, odLevelDb: -10, reverb: 'reverb-room', reverbMix: 6 },
      { name: 'BASS 1200 DRIVE', limGainDb: 0, boost: 0.3, gate: 0.30, comp: 'bassist', od: 'od10-b-od-02', odDriveDb: 20, odLevelDb: -8, reverb: 'reverb-room', reverbMix: 6 },
    ],
  },
];

/** 新「我的音色库」16 档：4 组 × 4 档（12 吉他 + 4 贝斯），与出厂默认不重复。 */
export function buildMyToneBank2026(): LocalPreset[] {
  const out: LocalPreset[] = [];
  let slot = 1;
  for (const group of MY_GROUPS) {
    for (const tone of group.tones) {
      out.push(makePreset(group, tone, slot, Date.now() - (slot - 1)));
      slot++;
    }
  }
  return out;
}
