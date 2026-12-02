/** Prints the "My Tones" seed bank (16 slots) in the same shape as tools/factoryBankDump.ts — input for dsp_sim/level_presets.py and drive_check.py. */
import { buildMyToneBank2026 } from '../src/data/localBank2026';

console.log(JSON.stringify(buildMyToneBank2026().map((p) => ({
  slot: p.slot, name: p.name, nameEn: p.nameEn ?? p.name, playMode: p.playMode, modules: p.modules, subModels: p.subModels,
  boost: (p.knobValues as Record<string, Record<string, number>> | undefined)?.boost?.BOOST ?? null, regs: p.registers,
}))));
