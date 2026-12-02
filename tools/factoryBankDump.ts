/** Prints the "restore default tones" bank (16 slots) in the FactoryPreset shape used by src/data/factoryBank2026.ts.
 *  Source of truth: GROUPS + the cable group in src/data/localBank2026.ts.  Run through tools/gen_factory_bank.sh. */
import { buildLocalBank2026Seeds } from '../src/data/localBank2026';

console.log(JSON.stringify(buildLocalBank2026Seeds().map((p) => ({
  slot: p.slot, name: p.name, nameEn: p.nameEn ?? p.name, playMode: p.playMode, modules: p.modules, subModels: p.subModels,
  boost: (p.knobValues as Record<string, Record<string, number>> | undefined)?.boost?.BOOST ?? null, regs: p.registers,
}))));
