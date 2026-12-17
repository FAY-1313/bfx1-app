import { EB_WRITE_MS } from '../config/writeTiming';
import { bleManager } from './bleService';
import {
  type LocalPreset, markBankSlotUploaded, markChannelClean, markChannelDirty,
  markPresetUserSlot, savePresetLocal,
} from './localPresets';
import { buildUploadTable, pgaValueForUpload, TONE_TABLE_ORDER, withSwitchPlan } from './toneUpload';

export interface ToneWrite {
  preset: LocalPreset; // 目标硬件槽位与本次发送的音色快照
  sourceSlot?: number; // 仅本地库上传时记录来源
}

const pause = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const gap = Math.max(10, EB_WRITE_MS);

/** 固件协议 2026-12-09。E8 → 117 条 FULL → 独立 PGA → E9。
 *  设备确认前不动预设模板。中途断线后即使同一设备重连也不能接着写半张表。 */
export async function persistToneChannel(
  { preset, sourceSlot }: ToneWrite, link: number,
): Promise<'ok' | 'send' | 'fail' | 'unknown' | 'local' | 'invalid'> {
  const { slot, modules, knobValues } = preset;
  const regs = withSwitchPlan(preset.registers ?? {}, modules);
  const table = buildUploadTable(regs, slot);
  if (!Number.isInteger(slot) || slot < 1 || slot > 16 ||
      TONE_TABLE_ORDER.some(addr => !Number.isFinite(table[addr]))) return 'invalid';

  const connected = () => bleManager.connected && bleManager.linkRevision === link;
  const writeEB = async (type: number, addr: number, value: number) => {
    const send = () => connected() && bleManager.writeToneEB(slot, type, addr, value).catch(() => false);
    if (!(await send())) {
      await pause(40);
      if (!(await send())) return false;
    }
    await pause(gap);
    return true;
  };

  markChannelDirty(slot);
  if (!connected() || !(await bleManager.clearToneTable(slot, 0).catch(() => false))) return 'send';
  await pause(gap);
  for (const addr of TONE_TABLE_ORDER) {
    if (!(await writeEB(0, addr, table[addr]))) return 'send';
  }
  const pga = pgaValueForUpload(knobValues?.boost?.BOOST, modules);
  if (!(await writeEB(3, 0, pga)) || !connected()) return 'send';

  const commit = await bleManager.commitTone(slot, 1);
  if (commit !== 'ok') return commit;
  if (!savePresetLocal(preset)) return 'local';
  markPresetUserSlot(slot);
  if (sourceSlot !== undefined) markBankSlotUploaded(sourceSlot, regs);
  markChannelClean(slot);
  await pause(60);
  return 'ok';
}
