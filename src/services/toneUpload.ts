/** 16 频道共用参数表。E8 清表后发送全部 117 个地址，PGA 单独写入。 */
import { pgaLevelToValue } from './protocol/frames';
import { stripForbidden, switchPlan } from '../data/passThrough';
import { FW_BANK } from '../data/firmwareBank';

/** 不参与上传/比对（运行态或带外存储） */
export const UPLOAD_SKIP = new Set<number>([2, 253, 260]);

export interface RegDiff {
  addr: number;
  /** App 认为应该是多少（一定有） */
  app: number;
  /** 设备回读值；null = 设备整表里没有这一条（等于丢了） */
  hw: number | null;
}

/* ★★★ 2026-12-09（固件文档《APP_恢复出厂音色_协议与流程_20261209》附录 A）：
 *   **117 条地址的固定顺序**（index = 固件关键帧位图的 bit 位）。上传一律按这个顺序发。
 *   以前这张表是从 FW_BANK[0] 的键推出来的（顺序不可靠，还混进了表外的 253），
 *   现在以固件文档为准写死。260 在表内（可发，固件不下发）；253 不在表内（EB 写它会被忽略）。 */
export const TONE_TABLE_ORDER: readonly number[] = [
  1, 239, 8, 9, 10, 11, 12, 13, 44, 45, 46, 47, 49, 50, 51, 53, 54, 55, 56,
  59, 60, 61, 62, 64, 65, 66, 68, 69, 70, 71, 74, 75, 76, 77, 79, 80, 81,
  83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98,
  108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125,
  126, 127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142,
  216, 217, 218, 219, 220, 222, 223, 225, 226, 227, 228, 229,
  254, 255, 256, 257, 258, 259, 260, 261,
  0, 7, 42, 57, 215, 221, 224, 72, 107,
];
const TONE_TABLE_INDEX: ReadonlyMap<number, number> = new Map(TONE_TABLE_ORDER.map((a, i) => [a, i]));
/* isToneTableAddr 的口径保持不变：117 条 + 253。
   253 虽不在固件表里，但本地库切格（EA 直写）一直靠它带限幅旁路，这里不能把它筛掉；
   上传表由固定地址清单生成，不含 253。 */
const TONE_TABLE_ADDRS: ReadonlySet<number> = new Set([...TONE_TABLE_ORDER, 253]);

/** 按固件附录 A 的 index 排序（表外地址排最后，正常不会出现） */
export function orderToneTable(addrs: number[]): number[] {
  return [...addrs].sort((x, y) => (TONE_TABLE_INDEX.get(x) ?? 999) - (TONE_TABLE_INDEX.get(y) ?? 999));
}

/** 地址是否属于固件 117 条音色表（表外地址固件会静默拒收） */
export function isToneTableAddr(a: number): boolean {
  return TONE_TABLE_ADDRS.has(a);
}

/** 统一处理旁通开关及运行态地址，保留旧线材档原有的 42。 */
export function withSwitchPlan(
  regs: Record<number, number>, modules?: Record<string, boolean>,
): Record<number, number> {
  const out = stripForbidden({ ...regs });
  delete out[2];
  delete out[260];
  return { ...out, ...switchPlan(modules) };
}

/** 载入界面、保存本地和上传使用相同的 A1 缺省值。保留旁通模块的实际值。
 *  只选表内地址，排除运行时静音 260。253 的写入由固件切档处理。 */
export function editableToneRegisters(registers: Record<number, number>): Record<number, number> {
  const base = FW_BANK[0].registers;
  const out: Record<number, number> = {};
  for (const addr of TONE_TABLE_ORDER) {
    if (addr === 260) continue;
    out[addr] = registers[addr] ?? base[addr];
  }
  return out;
}

export function buildUploadTable(
  registers: Record<number, number>,
  _slot: number,
  _boost?: number,
  _modules?: Record<string, boolean>,
): Record<number, number> {
  return { ...editableToneRegisters(registers), 260: 0 };
}

export function pgaValueForUpload(
  boost: number | undefined,
  modules?: Record<string, boolean>,
): number {
  return pgaLevelToValue(modules?.boost ? (boost ?? 0) * 10 : 0);
}

/** 参与比对的地址集合（去掉 2 / 253 / 260） */
export function comparableAddrs(table: Record<number, number>): number[] {
  return Object.keys(table)
    .map(Number)
    .filter((a) => !UPLOAD_SKIP.has(a))
    .sort((a, b) => a - b);
}

/** 逐条比对；设备没回这一条 → 记为 hw=null（丢帧/被拒收） */
export function diffTable(
  expected: Record<number, number>,
  hw: Map<number, number>,
): RegDiff[] {
  const out: RegDiff[] = [];
  for (const a of comparableAddrs(expected)) {
    const app = (expected[a] >>> 0);
    const got = hw.get(a);
    if (got === undefined) {
      out.push({ addr: a, app, hw: null });
    } else if ((got >>> 0) !== app) {
      out.push({ addr: a, app, hw: got >>> 0 });
    }
  }
  return out;
}

/** 给用户看的一句话（每条一行） */
export function describeDiff(d: RegDiff): string {
  const hex = (v: number | null) => (v === null ? '缺失' : `0x${v.toString(16).toUpperCase()}`);
  return `寄存器 ${d.addr}：App ${hex(d.app)} / 硬件 ${hex(d.hw)}`;
}
