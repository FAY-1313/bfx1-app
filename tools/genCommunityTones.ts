/**
 * 音色社区 · 2026-12 批次（云端 `tones` 集合，控制台导入用）
 *
 *   · 官方账号 `B&F core`（uid = official）：36 条，按箱头型号出 —— 本地库 / 我的音色没用过的 18 个箱头，每个 2 条。
 *   · 第二个账号 `B&F Tone Lab`（uid = bf-tone-lab）：16 条，按 8 个风格出，每个风格 2 条。
 *
 * ★ 用户要求（2026-12-09）：箱头的高 / 中 / 低音、PRESENCE 要按音色调，不要都放在 12 点。
 *   这里每一条都带 `eq`（相对型号 12 点的偏移，dB），脚本末尾会检查「没有哪条四个旋钮全是 0」。
 * ★ 电平规则（用户 2026-11-30 定）：清音档 2ND OD DRIVE 0 / VOLUME 0 dB / MASTER −2 dB；
 *   失真档用型号自带的 VOLUME / MASTER，不另外堆；激励器只用 3 档（少数 5 档）。
 *
 * 运行：npx tsx tools/genCommunityTones.ts [输出目录，默认 .tmp]
 * 输出：community_tones_202612.json（JSON Lines，一行一条，控制台「导入」直接用）
 *      community_users_202612.json（第二个账号的 users 资料）
 */
import * as fs from 'fs';
import * as path from 'path';
import { makePreset, type LocalTone } from '../src/data/localBank2026';
import { TONE25_CABS, TONE25_HEADS } from '../src/data/_def/tone25';
import { TONE_STYLES, MAX_TAGS, MAX_TAG_LEN } from '../src/data/toneStyles';

const OFFICIAL = { uid: 'official', author: 'B&F core', official: true, idPrefix: 'bf2612' };
const LAB = { uid: 'bf-tone-lab', author: 'B&F Tone Lab', official: false, idPrefix: 'lab2612' };

interface Spec {
  who: typeof OFFICIAL | typeof LAB;
  head: string;
  cab: string;
  style: (typeof TONE_STYLES)[number];
  tags: string[];
  desc: string;
  tone: LocalTone;
}

const O = (head: string, cab: string, style: Spec['style'], tags: string[], desc: string, tone: LocalTone): Spec =>
  ({ who: OFFICIAL, head, cab, style, tags, desc, tone });
const L = (head: string, cab: string, style: Spec['style'], tags: string[], desc: string, tone: LocalTone): Spec =>
  ({ who: LAB, head, cab, style, tags, desc, tone });

const SPECS: Spec[] = [
  /* ───────── 官方：BRIT CRUNCH 100 ───────── */
  O('g02-brit-crunch', 'gc07-brit-modern', '摇滚', ['英式', '节奏', '4x12'],
    '英式 800 路线的摇滚节奏：中频往前推，低频收一点，和弦颗粒清楚。',
    { name: 'BRIT 800 RHYTHM', eq: { bass: -1, mid: 4, treble: 2, presence: 3 }, gate: 0.40, boost: 0.3, limGainDb: 0, reverb: 'reverb-room', reverbMix: 8 }),
  O('g02-brit-crunch', 'gc03-brit-v30', '摇滚', ['英式', '主音', 'TS9'],
    '前面加 TS9 推一把的主音：低频让位，中频更厚，带模拟延迟和厅堂混响。',
    { name: 'BRIT 800 LEAD', eq: { bass: -3, mid: 5, treble: 1, presence: 2 }, gate: 0.40, boost: 0.3, limGainDb: 2, od: 'od10-g-od-01', odDriveDb: 20, odLevelDb: -0.5, delay: 'delay-analog', reverb: 'reverb-hall', reverbMix: 12 }),

  /* ───────── 官方：US MODERN 100 ───────── */
  O('g03-us-modern', 'gc19-us-oversize', '金属', ['美式', '高增益', '音墙'],
    '现代美式高增益音墙：中频挖一点，低频和高频撑开，适合大和弦。',
    { name: 'MODERN WALL', eq: { bass: 3, mid: -4, treble: 3, presence: 2 }, gate: 0.80, boost: 0.3, limGainDb: 0 }),
  O('g03-us-modern', 'gc02-us-oversize', '金属', ['美式', '闷音', 'SD-1'],
    'SD-1 在前面收紧低频：低音旋钮往回关，PRESENCE 打开，闷音更利落。',
    { name: 'MODERN CHUG', eq: { bass: -3, mid: 1, treble: 2, presence: 4 }, gate: 0.90, boost: 0.3, limGainDb: 0, od: 'od10-g-od-06', odDriveDb: 8, odLevelDb: -0.5 }),

  /* ───────── 官方：US BOUTIQUE 50 ───────── */
  O('g05-us-boutique', 'gc15-us-boutique', '布鲁斯', ['精品', '主音', '歌唱感'],
    '精品箱头的歌唱中频：高音收一点、中频加足，带压缩、模拟延迟和板式混响。',
    { name: 'BOUTIQUE SING', eq: { bass: -1, mid: 5, treble: -2, presence: 1 }, gate: 0.30, boost: 0.3, limGainDb: 2, comp: 'la2a', delay: 'delay-analog', reverb: 'reverb-plate', reverbMix: 14 }),
  O('g05-us-boutique', 'gc15-us-boutique', '清音', ['精品', '清音', '弹簧混响'],
    '把增益关小得到的精品清音：中频稍收，高音和 PRESENCE 提亮，弹簧混响。',
    { name: 'BOUTIQUE CLEAN', eq: { bass: 2, mid: -2, treble: 3, presence: 2 }, gainDb: 16, volDb: -10, driveDb: 0, vol2Db: 0, masterDb: -2, gate: 0.20, boost: 0.3, limGainDb: 2, comp: 'la2a', reverb: 'reverb-spring', reverbMix: 16 }),

  /* ───────── 官方：US FUSION 50 ───────── */
  O('g07-us-fusion', 'gc01-us-combo', '摇滚', ['Fusion', '过载', '1x12'],
    '热改路线的紧凑过载：低频收、中频加，PRESENCE 略关避免刺耳。',
    { name: 'FUSION DRIVE', eq: { bass: -2, mid: 3, treble: 1, presence: -1 }, gate: 0.50, boost: 0.3, limGainDb: 0, delay: 'delay-digital', reverb: 'reverb-plate', reverbMix: 12 }),
  O('g07-us-fusion', 'gc15-us-boutique', '失真', ['Fusion', '主音', 'KLON'],
    'KLON 垫在前面的顺滑主音：高音和 PRESENCE 往回收，中频饱满。',
    { name: 'FUSION SMOOTH', eq: { bass: 1, mid: 4, treble: -3, presence: -2 }, gate: 0.45, boost: 0.3, limGainDb: 2, od: 'od10-g-od-03', odDriveDb: 6, odLevelDb: -0.5, delay: 'delay-analog', reverb: 'reverb-hall', reverbMix: 14 }),

  /* ───────── 官方：BRIT BLUES 45 ───────── */
  O('g08-brit-blues', 'gc20-brit-green', '布鲁斯', ['英式', 'Breakup', 'Greenback'],
    '老英式箱头的自然破音：低频和中频加一点厚度，弹簧混响。',
    { name: 'BLUES BREAKUP', eq: { bass: 2, mid: 3, treble: -1, presence: 2 }, gate: 0.25, boost: 0.3, limGainDb: 0, reverb: 'reverb-spring', reverbMix: 18 }),
  O('g08-brit-blues', 'gc20-brit-green', '布鲁斯', ['英式', 'BD-2', 'Slapback'],
    'BD-2 叠在破音上的开放 Blues：高音提亮，低频让一点，短延迟。',
    { name: 'BLUES DRIVER', eq: { bass: -1, mid: 2, treble: 3, presence: 1 }, gate: 0.30, boost: 0.3, limGainDb: 0, od: 'od10-g-od-02', odDriveDb: 12, odLevelDb: -3, delay: 'delay-slapback', reverb: 'reverb-room', reverbMix: 12 }),

  /* ───────── 官方：BRIT CLASS A 15 ───────── */
  O('g09-brit-class-a', 'gc05-brit-chime', '清音', ['Class A', 'Jangle', '2x12'],
    'EL84 的清脆扫弦：低频收、高音和 PRESENCE 打开，CS-2 压缩把音头压齐。',
    { name: 'CLASS A JANGLE', eq: { bass: -2, mid: -1, treble: 4, presence: 3 }, gainDb: 17, volDb: -6, gate: 0.20, boost: 0.3, limGainDb: 2, comp: 'cs2', reverb: 'reverb-spring', reverbMix: 15 }),
  O('g09-brit-class-a', 'gc05-brit-chime', '摇滚', ['Class A', '轻过载', 'Indie'],
    '推到破音边缘的英式咬字：中频加、PRESENCE 关一点，Morning Glory 补动态。',
    { name: 'CLASS A EDGE', eq: { bass: 1, mid: 3, treble: 2, presence: -2 }, gate: 0.30, boost: 0.3, limGainDb: 0, od: 'od10-g-od-05', odDriveDb: 10, odLevelDb: -3, delay: 'delay-slapback', reverb: 'reverb-room', reverbMix: 10 }),

  /* ───────── 官方：US FOCUS 50 ───────── */
  O('g10-us-focus', 'gc13-us-modern', '金属', ['现代', '节奏', '2x12'],
    '聚焦型现代高增益节奏：中频略挖，低频和 PRESENCE 提起来。',
    { name: 'FOCUS RHYTHM', eq: { bass: 2, mid: -2, treble: 2, presence: 3 }, gate: 0.80, boost: 0.3, limGainDb: 0 }),
  O('g10-us-focus', 'gc13-us-modern', '失真', ['现代', '主音', 'TS9'],
    'TS9 推出来的现代主音：中频加足，高音略收，数字延迟加厅堂混响。',
    { name: 'FOCUS LEAD', eq: { bass: -1, mid: 4, treble: -1, presence: 1 }, gate: 0.50, boost: 0.3, limGainDb: 2, od: 'od10-g-od-01', odDriveDb: 14, odLevelDb: -0.5, delay: 'delay-digital', reverb: 'reverb-hall', reverbMix: 14 }),

  /* ───────── 官方：US BRUTAL 120 ───────── */
  O('g11-us-brutal', 'gc10-us-lead', '金属', ['美式', '重型节奏', '4x12'],
    '重型节奏：低频加、中频挖，高音提一点保住拨弦的咬劲。',
    { name: 'BRUTAL RHYTHM', eq: { bass: 3, mid: -3, treble: 2, presence: 1 }, gate: 0.90, boost: 0.3, limGainDb: 0 }),
  O('g11-us-brutal', 'gc03-brit-v30', '金属', ['美式', 'TS 推子', 'V30'],
    '经典「TS 推子 + 高增益」：过载 DRIVE 很小、只收低频；箱头低音往回关，高频打开。',
    { name: 'BRUTAL BOOSTED', eq: { bass: -2, mid: 2, treble: 3, presence: 2 }, gate: 0.95, boost: 0.3, limGainDb: 0, od: 'od10-g-od-01', odDriveDb: 4, odLevelDb: -0.5 }),

  /* ───────── 官方：BRIT THICK 30 ───────── */
  O('g12-brit-thick', 'gc04-brit-thick', '失真', ['Stoner', '厚中频', '4x12'],
    'Stoner / Doom 的厚重失真：低频和中频加足，高音与 PRESENCE 往回关。',
    { name: 'THICK STONER', eq: { bass: 5, mid: 3, treble: -3, presence: -2 }, gate: 0.50, boost: 0.3, limGainDb: 0, reverb: 'reverb-room', reverbMix: 8 }),
  O('g12-brit-thick', 'gc09-brit-thick', '摇滚', ['英式', 'Crunch', '2x12'],
    '把增益关小 8 dB 的摇滚 Crunch：中频突出，高音略开。',
    { name: 'THICK CRUNCH', eq: { bass: 1, mid: 4, treble: 2, presence: 1 }, gainDb: 34, gate: 0.40, boost: 0.3, limGainDb: 2, reverb: 'reverb-plate', reverbMix: 10 }),

  /* ───────── 官方：US ULTRA 120 ───────── */
  O('g13-us-ultra', 'gc17-us-ultra', '金属', ['降弦', '高增益', '2x12'],
    '降弦用：这台箱头低频本来就大，所以低音往回关，把高音和 PRESENCE 打开求清晰。',
    { name: 'ULTRA LOW TUNE', eq: { bass: -3, mid: 2, treble: 3, presence: 3 }, gate: 0.90, boost: 0.3, limGainDb: 0 }),
  O('g13-us-ultra', 'gc12-ger-xxl', '失真', ['Doom', '厚重', '4x12'],
    '慢速 Doom：低频加足，中频和高音收一点，少量厅堂混响。',
    { name: 'ULTRA DOOM', eq: { bass: 4, mid: -2, treble: -2, presence: -1 }, gate: 0.60, boost: 0.3, limGainDb: 0, reverb: 'reverb-hall', reverbMix: 10 }),

  /* ───────── 官方：BRIT HEADROOM 100 ───────── */
  O('g14-brit-headroom', 'gc06-brit-tall', '清音', ['大动态', '清音', '板式混响'],
    '高 headroom 的英式清音：低频和高音略加，中频稍收，LA-2A 压缩加板式混响。',
    { name: 'HEADROOM CLEAN', eq: { bass: 2, mid: -1, treble: 3, presence: 2 }, gate: 0.20, boost: 0.3, limGainDb: 3, comp: 'la2a', reverb: 'reverb-plate', reverbMix: 14 }),
  O('g14-brit-headroom', 'gc06-brit-tall', '摇滚', ['踏板平台', 'OCD', '过载'],
    '清音箱头当踏板平台：OCD 出过载，箱头中频加一点、PRESENCE 略关。',
    { name: 'HEADROOM PLATFORM', eq: { bass: 1, mid: 2, treble: 1, presence: -1 }, volDb: -14, masterDb: -2, gate: 0.40, boost: 0.5, limGainDb: 2, od: 'od10-g-od-04', odDriveDb: 16, odLevelDb: -8, delay: 'delay-analog', reverb: 'reverb-room', reverbMix: 10 }),

  /* ───────── 官方：US LEAD 120 ───────── */
  O('g16-us-lead', 'gc03-brit-v30', '失真', ['主音', '高饱和', 'V30'],
    '高饱和主音通道：中频加足，低频让一点，数字延迟加厅堂混响。',
    { name: 'LEAD 120 SOLO', eq: { bass: -1, mid: 4, treble: 1, presence: 2 }, gate: 0.50, boost: 0.3, limGainDb: 2, delay: 'delay-digital', reverb: 'reverb-hall', reverbMix: 14 }),
  O('g16-us-lead', 'gc10-us-lead', '金属', ['节奏', '高增益', '4x12'],
    '同一通道做节奏：中频挖一点，低频、高音、PRESENCE 都提起来。',
    { name: 'LEAD 120 RHYTHM', eq: { bass: 2, mid: -2, treble: 3, presence: 2 }, gate: 0.90, boost: 0.3, limGainDb: 0 }),

  /* ───────── 官方：US BLACK 100 ───────── */
  O('g17-us-black', 'gc11-brit-raw', '摇滚', ['Hot Rod', '硬摇滚', '4x12'],
    '把增益关小得到的 Hot Rod 硬摇滚：中频和高音往上加，板式混响。',
    { name: 'BLACK HOT ROD', eq: { bass: 1, mid: 3, treble: 3, presence: 2 }, gainDb: 38, gate: 0.50, boost: 0.3, limGainDb: 2, reverb: 'reverb-plate', reverbMix: 10 }),
  O('g17-us-black', 'gc12-ger-xxl', '金属', ['Djent', 'SD-1', '紧致'],
    'Djent 路线：SD-1 收低频，箱头低音往回关、中频和 PRESENCE 打开，噪声门开大。',
    { name: 'BLACK DJENT', eq: { bass: -3, mid: 3, treble: 2, presence: 4 }, gate: 0.95, boost: 0.3, limGainDb: 0, od: 'od10-g-od-06', odDriveDb: 4, odLevelDb: -0.5 }),

  /* ───────── 官方：US SMOOTH 100 ───────── */
  O('g18-us-smooth', 'gc02-us-oversize', '失真', ['顺滑', '主音', '延迟'],
    '顺滑的歌唱主音：高音和 PRESENCE 往回收，中频加，模拟延迟加厅堂混响。',
    { name: 'SMOOTH LEAD', eq: { bass: 1, mid: 3, treble: -2, presence: -1 }, gate: 0.45, boost: 0.3, limGainDb: 2, delay: 'delay-analog', reverb: 'reverb-hall', reverbMix: 16 }),
  O('g18-us-smooth', 'gc20-brit-green', '摇滚', ['Crunch', 'Greenback', '节奏'],
    '把增益关小 10 dB 的 Crunch 节奏：四个旋钮都略加，PRESENCE 多开一点。',
    { name: 'SMOOTH CRUNCH', eq: { bass: 2, mid: 2, treble: 2, presence: 3 }, gainDb: 32, gate: 0.40, boost: 0.3, limGainDb: 2, reverb: 'reverb-room', reverbMix: 10 }),

  /* ───────── 官方：GER FOUR 100 ───────── */
  O('g19-ger-four', 'gc07-brit-modern', '金属', ['德式', '节奏', '4x12'],
    '德式高增益节奏：低频和高音加一点，PRESENCE 打开，中频保留。',
    { name: 'GER FOUR RHYTHM', eq: { bass: 2, mid: 1, treble: 2, presence: 3 }, gate: 0.85, boost: 0.3, limGainDb: 0 }),
  O('g19-ger-four', 'gc07-brit-modern', '氛围', ['德式', '氛围主音', '长混响'],
    '氛围主音：低频和高频都收，中频加，Dimension 合唱、数字延迟和长混响。',
    { name: 'GER FOUR AIR LEAD', eq: { bass: -2, mid: 3, treble: -1, presence: -2 }, gate: 0.45, boost: 0.3, limGainDb: 2, chorus: 'chorus-dimension', delay: 'delay-digital', reverb: 'reverb-ambient', reverbMix: 30 }),

  /* ───────── 官方：US SOLID 800（贝斯） ───────── */
  O('b03-us-solid', 'bc04-us-hifi', '贝斯', ['Slap', '固态', '4x10'],
    'Slap 用的微笑曲线：低频和高音加、中频挖，压缩把音头压齐。',
    { name: 'SOLID SLAP', eq: { bass: 4, mid: -4, treble: 4, presence: 2 }, gate: 0.20, boost: 0.3, limGainDb: 0, comp: 'bassist' }),
  O('b03-us-solid', 'bc02-us-bass', '贝斯', ['指弹', '固态', '中频'],
    '指弹：中频往前推，高音和 PRESENCE 收一点，线条更圆。',
    { name: 'SOLID FINGER', eq: { bass: 2, mid: 3, treble: -2, presence: -1 }, gate: 0.20, boost: 0.3, limGainDb: 0, comp: 'bassist' }),

  /* ───────── 官方：US VINTAGE 100（贝斯） ───────── */
  O('b04-us-vintage', 'bc03-us-vintage', '贝斯', ['复古', 'Motown', '1x15'],
    '复古闷厚的老式贝斯：低频加足，高音和 PRESENCE 关掉一大截。',
    { name: 'VINTAGE MOTOWN', eq: { bass: 4, mid: 1, treble: -5, presence: -4 }, gate: 0.20, boost: 0.3, limGainDb: 0, comp: 'bassist' }),
  O('b04-us-vintage', 'bc05-us-vintage', '贝斯', ['拨片', 'SansAmp', '2x15'],
    '拨片贝斯：SansAmp 加一点颗粒，中频和高音提起来。',
    { name: 'VINTAGE PICK', eq: { bass: 1, mid: 3, treble: 3, presence: 1 }, gate: 0.26, boost: 0.3, limGainDb: 0, comp: 'bassist', od: 'od10-b-od-01', odDriveDb: 6, odLevelDb: -10 }),

  /* ───────── 官方：BRIT BASS 200（贝斯） ───────── */
  O('b05-brit-bass', 'bc01-us-bass', '贝斯', ['英式', '摇滚', '8x10'],
    '英式电子管贝斯的摇滚音色：低频和中频加足，PRESENCE 略关。',
    { name: 'BRIT BASS ROCK', eq: { bass: 3, mid: 4, treble: 1, presence: -1 }, gate: 0.22, boost: 0.3, limGainDb: 0, comp: 'bassist' }),
  O('b05-brit-bass', 'bc03-us-vintage', '贝斯', ['英式', 'B7K', '失真贝斯'],
    'B7K 出来的失真贝斯：中频挖一点，高音和 PRESENCE 加出金属感。',
    { name: 'BRIT BASS GRIND', eq: { bass: 2, mid: -2, treble: 3, presence: 2 }, gate: 0.30, boost: 0.3, limGainDb: 0, comp: 'bassist', od: 'od10-b-od-02', odDriveDb: 20, odLevelDb: -8, reverb: 'reverb-room', reverbMix: 6 }),

  /* ═════════ B&F Tone Lab：按风格 ═════════ */
  L('g06-us-clean', 'gc18-us-super', '清音', ['Funk', '切音', '4x10'],
    'Funk 切音：低频和中频收，高音、PRESENCE 打开，CS-2 压缩。',
    { name: 'GLASSY FUNK', headFit: 'g06-us-clean@norm', eq: { bass: -3, mid: -2, treble: 4, presence: 3 }, gate: 0.20, boost: 0.3, limGainDb: 4, comp: 'cs2', reverb: 'reverb-room', reverbMix: 8 }),
  L('g14-brit-headroom', 'gc16-solid-clean', '清音', ['Neo Soul', '合唱', '暖清音'],
    'Neo Soul 暖清音：高音和 PRESENCE 往回关，低频、中频略加，Dimension 合唱。',
    { name: 'NEO SOUL CHORUS', eq: { bass: 2, mid: 2, treble: -2, presence: -3 }, gate: 0.20, boost: 0.3, limGainDb: 3, comp: 'la2a', chorus: 'chorus-dimension', reverb: 'reverb-plate', reverbMix: 16 }),

  L('g06-us-clean', 'gc01-us-combo', '布鲁斯', ['Texas', 'TS9', '弹簧混响'],
    '德州 Blues：美式清音箱头 + TS9，低频、中频、高音都略加，弹簧混响。',
    { name: 'TEXAS BLUES', headFit: 'g06-us-clean@norm', eq: { bass: 2, mid: 3, treble: 2, presence: 1 }, volDb: -9, masterDb: -2, gate: 0.40, boost: 0.5, limGainDb: 2, od: 'od10-g-od-01', odDriveDb: 30, odLevelDb: -10, reverb: 'reverb-spring', reverbMix: 16 }),
  L('g08-brit-blues', 'gc20-brit-green', '布鲁斯', ['Woman Tone', '慢歌', '主音'],
    '慢歌主音：高音和 PRESENCE 关下来，中频加足，模拟延迟加板式混响。',
    { name: 'SLOW BLUES LEAD', eq: { bass: 1, mid: 5, treble: -3, presence: -2 }, gate: 0.30, boost: 0.3, limGainDb: 2, delay: 'delay-analog', reverb: 'reverb-plate', reverbMix: 14 }),

  L('g20-brit-plexi', 'gc20-brit-green', '摇滚', ['Plexi', '经典摇滚', 'Greenback'],
    '经典摇滚：低频略收，中频、高音、PRESENCE 往上加。',
    { name: 'CLASSIC ROCK', eq: { bass: -1, mid: 4, treble: 3, presence: 2 }, gate: 0.40, boost: 0.3, limGainDb: 0, reverb: 'reverb-room', reverbMix: 8 }),
  L('g04-brit-chime', 'gc05-brit-chime', '摇滚', ['Britpop', 'Chime', 'Slapback'],
    'Britpop 扫弦：高音加、PRESENCE 关一点（相当于拧 CUT），短延迟。',
    { name: 'BRITPOP CHIME', eq: { bass: 1, mid: 2, treble: 3, presence: -2 }, gate: 0.35, boost: 0.3, limGainDb: 0, delay: 'delay-slapback', reverb: 'reverb-room', reverbMix: 10 }),

  L('g01-us-tight', 'gc02-us-oversize', '金属', ['Thrash', 'Scoop', 'SD-1'],
    'Thrash 节奏：中频挖深，高音和 PRESENCE 打开，SD-1 收低频。',
    { name: 'THRASH SCOOP', headFit: 'g01-us-tight@crush', eq: { bass: -2, mid: -4, treble: 4, presence: 3 }, gate: 0.90, boost: 0.3, limGainDb: 0, od: 'od10-g-od-06', odDriveDb: 4, odLevelDb: -0.5 }),
  L('g15-ger-punch', 'gc17-us-ultra', '金属', ['降弦', '现代金属', '2x12'],
    '现代降弦节奏：四个旋钮都加一点，PRESENCE 开得最多。',
    { name: 'MODERN DROP', eq: { bass: 2, mid: 2, treble: 2, presence: 4 }, gate: 0.90, boost: 0.3, limGainDb: 0 }),

  L('g12-brit-thick', 'gc04-brit-thick', '失真', ['Fuzz 感', 'OCD', '音墙'],
    'OCD 叠在厚箱头上的粗糙音墙：低频加、中频挖，PRESENCE 关一点。',
    { name: 'FUZZY WALL', eq: { bass: 4, mid: -3, treble: 2, presence: -2 }, gate: 0.60, boost: 0.3, limGainDb: 0, od: 'od10-g-od-04', odDriveDb: 20, odLevelDb: -3 }),
  L('g03-us-modern', 'gc11-brit-raw', '失真', ['Grunge', '合唱', '节奏'],
    'Grunge 节奏：增益关小一档，低频加、PRESENCE 关下来，带 CE-2 合唱。',
    { name: 'GRUNGE RHYTHM', eq: { bass: 3, mid: -2, treble: 1, presence: -3 }, gainDb: 34, gate: 0.50, boost: 0.3, limGainDb: 2, chorus: 'chorus-ce2', reverb: 'reverb-room', reverbMix: 8 }),

  L('g06-us-clean', 'gc16-solid-clean', '原声', ['仿原声', '扫弦', '清音'],
    '电吉他模拟原声扫弦的质感：低频和中频大幅收，高音、PRESENCE 打开，压缩加小房间混响。',
    { name: 'ACOUSTIC STRUM', headFit: 'g06-us-clean@vibrato', eq: { bass: -4, mid: -5, treble: 5, presence: 4 }, gate: 0.20, boost: 0.3, limGainDb: 4, comp: 'cs2', reverb: 'reverb-room', reverbMix: 12 }),
  L('g14-brit-headroom', 'gc18-us-super', '原声', ['仿原声', '指弹', '厅堂混响'],
    '电吉他模拟原声指弹：中频挖、低频和高音加，LA-2A 压缩加厅堂混响。',
    { name: 'ACOUSTIC FINGER', eq: { bass: 2, mid: -4, treble: 4, presence: 2 }, gate: 0.20, boost: 0.3, limGainDb: 3, comp: 'la2a', reverb: 'reverb-hall', reverbMix: 18 }),

  L('b01-us-bass', 'bc01-us-bass', '贝斯', ['摇滚', '拨片', '8x10'],
    '摇滚拨片贝斯：SansAmp 加颗粒，中频往前推。',
    { name: 'ROCK PICK BASS', eq: { bass: 2, mid: 3, treble: 2, presence: 1 }, gate: 0.26, boost: 0.3, limGainDb: 0, comp: 'bassist', od: 'od10-b-od-01', odDriveDb: 8, odLevelDb: -10 }),
  L('b02-us-bass', 'bc05-us-vintage', '贝斯', ['Dub', '超低频', '2x15'],
    'Dub / Reggae 的闷低频：低音加足，高音和 PRESENCE 基本关掉。',
    { name: 'DUB SUB BASS', eq: { bass: 6, mid: -3, treble: -6, presence: -5 }, gate: 0.20, boost: 0.3, limGainDb: 0, comp: 'bassist' }),

  L('g06-us-clean', 'gc08-us-clean', '氛围', ['Shimmer', 'Pad', '长混响'],
    '铺底用的氛围清音：低频收、高频略亮，合唱 + 数字延迟 + 长混响。',
    { name: 'SHIMMER PAD', headFit: 'g06-us-clean@norm', eq: { bass: -2, mid: -1, treble: 3, presence: 2 }, gate: 0.20, boost: 0.3, limGainDb: 4, comp: 'la2a', chorus: 'chorus-dimension', delay: 'delay-digital', reverb: 'reverb-ambient', reverbMix: 45 }),
  L('g09-brit-class-a', 'gc14-brit-blue', '氛围', ['Post Rock', '延迟', '破音边缘'],
    'Post Rock 的破音边缘：高音和 PRESENCE 关下来，低频、中频略加，模拟延迟加长混响。',
    { name: 'POST ROCK SWELL', eq: { bass: 2, mid: 2, treble: -2, presence: -3 }, gate: 0.30, boost: 0.3, limGainDb: 0, delay: 'delay-analog', reverb: 'reverb-ambient', reverbMix: 38 }),
];

/* ── 生成 ── */
const outDir = path.resolve(process.argv[2] || '.tmp');
const base = Date.parse('2026-12-08T17:00:00.000Z');
const fmt = (n: number) => (n > 0 ? `+${n}` : `${n}`).replace('-', '−');
const seq: Record<string, number> = {};
const names = new Set<string>();
const lines: string[] = [];
const report: string[] = [];

/* 官方和 Tone Lab 交错排（列表按 createdAt 倒序），不让同一作者连着一大片 */
const off = SPECS.filter((s) => s.who === OFFICIAL);
const lab = SPECS.filter((s) => s.who === LAB);
const ordered: Spec[] = [];
for (let i = 0, j = 0; i < off.length || j < lab.length;) {
  if (i < off.length) ordered.push(off[i++]);
  if (i < off.length) ordered.push(off[i++]);
  if (j < lab.length) ordered.push(lab[j++]);
}

ordered.forEach((s, i) => {
  const head = TONE25_HEADS.find((h) => h.key === s.head);
  const cab = TONE25_CABS.find((c) => c.key === s.cab);
  if (!head) throw new Error(`没有这个箱头：${s.head}`);
  if (!cab) throw new Error(`没有这个箱体：${s.cab}`);
  if (cab.category !== head.category) throw new Error(`${s.tone.name}: 箱头 / 箱体类别不一致`);
  if (!(TONE_STYLES as readonly string[]).includes(s.style)) throw new Error(`${s.tone.name}: 风格不在枚举内`);
  if (names.has(s.tone.name)) throw new Error(`重名：${s.tone.name}`);
  names.add(s.tone.name);
  const eq = s.tone.eq ?? {};
  const eqv = [eq.bass ?? 0, eq.mid ?? 0, eq.treble ?? 0, eq.presence ?? 0];
  if (eqv.every((v) => v === 0)) throw new Error(`${s.tone.name}: 音色旋钮全在 12 点`);
  if (eqv.some((v) => Math.abs(v) > 6)) throw new Error(`${s.tone.name}: 旋钮偏移超过 ±6 dB`);
  const tags = s.tags.slice(0, MAX_TAGS);
  for (const t of tags) if (t.length > MAX_TAG_LEN) throw new Error(`${s.tone.name}: 标签太长 ${t}`);

  const at = base - i * 7 * 60_000;
  const data = makePreset({ headKey: s.head, cabKey: s.cab, tones: [] }, s.tone, 0, at);
  /* 核对旋钮真的写进了寄存器（与型号 12 点不同） */
  const moved = [68, 69, 70, 71].filter((a) => data.registers[a] !== head.baseRegs[a] || s.tone.headFit).length;
  if (moved === 0) throw new Error(`${s.tone.name}: 68–71 没有变化`);

  const k = `${s.who.idPrefix}-${s.head.split('-')[0]}`;
  seq[k] = (seq[k] ?? 0) + 1;
  const iso = new Date(at).toISOString();
  const knob = `箱头旋钮：BASS ${fmt(eqv[0])} · MID ${fmt(eqv[1])} · TREBLE ${fmt(eqv[2])} · PRESENCE ${fmt(eqv[3])}（dB，相对 12 点）。`;
  const doc = {
    _id: `${k}-${seq[k]}`,
    uid: s.who.uid,
    author: s.who.author,
    name: s.tone.name,
    description: `${s.desc}${knob}箱头 ${head.display} · 箱体 ${cab.top} ${cab.sub}。`,
    style: s.style,
    tags,
    category: head.category,
    official: s.who.official,
    kind: 'single',
    data,
    trialCount: 0,
    favCount: 0,
    downloads: 0,
    createdAt: iso,
    updatedAt: iso,
  };
  lines.push(JSON.stringify(doc));
  report.push(`${doc._id.padEnd(16)} ${s.who.author.padEnd(13)} ${s.style} ${s.tone.name.padEnd(20)} ${head.display.padEnd(18)} B${fmt(eqv[0])} M${fmt(eqv[1])} T${fmt(eqv[2])} P${fmt(eqv[3])}  regs=${Object.keys(data.registers).length}`);
});

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'community_tones_202612.json'), lines.join('\n') + '\n', 'utf8');
const now = new Date(base).toISOString();
fs.writeFileSync(path.join(outDir, 'community_users_202612.json'), JSON.stringify({
  _id: 'user-bf-tone-lab', uid: LAB.uid, name: LAB.author, nickname: LAB.author, avatar: '',
  bio: 'B&F 音色实验室：按风格做的参考音色，欢迎拿去改。', created_at: now, updated_at: now,
}) + '\n', 'utf8');
console.log(report.join('\n'));
const byStyle: Record<string, number> = {};
for (const s of SPECS) byStyle[s.style] = (byStyle[s.style] ?? 0) + 1;
console.log(`\n共 ${lines.length} 条：官方 ${off.length}，Tone Lab ${lab.length}；风格分布 ${JSON.stringify(byStyle)}`);
console.log(`已写入 ${outDir}`);
