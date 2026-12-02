/** Prints every amp head's default registers together with its primary cab (bands at 108…) — input for dsp_sim/chain_test.py. */
import { TONE25_CABS, TONE25_HEADS } from '../src/data/_def/tone25';

console.log(JSON.stringify(TONE25_HEADS.map((h) => {
  const cab = TONE25_CABS.find((c) => c.key === h.primaryCabKey) ?? TONE25_CABS[0];
  const regs: Record<number, number> = { ...h.baseRegs, 107: 0 };
  cab.bands.slice(0, 35).forEach((b, i) => { regs[108 + i] = b; });
  return { key: h.key, display: h.display, category: h.category, cab: cab.key, gainLimit: h.gainLimit, regs };
})));
