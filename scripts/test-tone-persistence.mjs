// Run from 01_app with node --test scripts/test-tone-persistence.mjs. No BLE or flash access.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { buildSync } from 'esbuild';

const output = buildSync({
  stdin: { resolveDir: process.cwd(), contents: `
    export { bleManager, buildFrameSub, pgaLevelToValue } from './src/services/bleService';
    export { buildLocalBank2026Seeds } from './src/data/localBank2026';
    export { buildBuiltinPresets } from './src/data/builtinPresets';
    export { getPresetTemplate } from './src/services/toneTemplate';
    export { buildFactoryBank2026 } from './src/data/factoryBank2026';
    export { persistToneChannel } from './src/services/tonePersistence';
    export { getPresetLocal, getDirtyChannels, savePresetLocal, getPresetUserSlots } from './src/services/localPresets';
    export * from './src/services/toneUpload';
  ` },
  write: false, bundle: true, format: 'esm', define: { 'import.meta.env.DEV': 'false' },
});
const store = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: key => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, value),
  removeItem: key => store.delete(key),
} });
const app = await import('data:text/javascript;base64,' + Buffer.from(output.outputFiles[0].contents).toString('base64'));

test('v4.43 factory command bytes, including every PGA and bypass switch', () => {
  const frames = [];
  const tones = app.buildFactoryBank2026();
  assert.equal(tones.length, 16);
  for (const { slot, registers, modules, knobValues } of tones) {
    const source = app.withSwitchPlan(registers, modules);
    const table = app.buildUploadTable(source, slot);
    assert.equal(Object.keys(table).length, 117);
    frames.push(app.buildFrameSub(0xe8, slot, 0, 0));
    for (const addr of app.TONE_TABLE_ORDER) frames.push(app.buildFrameSub(0xeb, slot, addr, table[addr]));
    frames.push(app.buildFrameSub(0xeb, 0x60 + slot, 0, app.pgaValueForUpload(knobValues?.boost?.BOOST, modules)));
    frames.push(app.buildFrameSub(0xe9, slot, 1, 0));
  }
  // v4.43 APK reference: preserve the original 1a DSP table and every byte of groups 2–4.
  const digest = rows => createHash('sha256').update(JSON.stringify(rows)).digest('hex');
  assert.equal(digest(frames.slice(1, 118)), '558095ba91457d8ec3773d6c3c009968d27f3115cf0af29fd61f96083996aef6');
  assert.equal(digest(frames.slice(4 * 120)), '910bd1aa3b346240cb0fd1f8bb6040072c648c9486ca99405a201ead410f5ff8');
});

test('1a–1d use the original DIRECT DSP table with only PGA +3/+6/+9/+12 dB', () => {
  store.clear();
  const factory = app.buildFactoryBank2026().slice(0, 4);
  const seeds = app.buildLocalBank2026Seeds();
  const builtin = app.buildBuiltinPresets();
  const direct = app.buildUploadTable(app.withSwitchPlan(factory[0].registers, factory[0].modules), 1);
  for (const a of [0, 7, 42, 57, 72, 107, 215, 221, 224]) assert.equal(direct[a], 1);
  for (const [i, tone] of factory.entries()) {
    const slot = i + 1;
    for (const p of [tone, seeds[i], builtin[i], app.getPresetTemplate(slot)]) {
      assert.equal(p.slot, slot);
      assert.equal(p.name, `DIRECT +${slot * 3}dB`);
      assert.deepEqual(Object.keys(p.modules).filter(k => p.modules[k]), ['boost']);
      assert.deepEqual(p.subModels, {});
      assert.equal(p.registers[253], 1);
      assert.deepEqual(p.registers, factory[0].registers);
      assert.deepEqual(app.buildUploadTable(app.withSwitchPlan(p.registers, p.modules), slot), direct);
      assert.equal(p.knobValues.boost.BOOST, slot / 10);
      assert.equal(app.pgaValueForUpload(p.knobValues.boost.BOOST, p.modules), [0x11, 0x12, 0x13, 0x14][i]);
    }
  }
  // Updating the app must not replace an existing device template.
  app.savePresetLocal({ ...factory[0], name: 'Custom', knobValues: { boost: { BOOST: 0.6 } } });
  assert.equal(app.getPresetTemplate(1).name, 'Custom');
  assert.equal(app.getPresetTemplate(1).knobValues.boost.BOOST, 0.6);
  store.clear();
});

test('PGA uses the same 0x10–0x17 range for preview and upload', () => {
  for (const n of [-1, 0, 1, 3, 5, 7, 8, 9, 10]) {
    const v = 16 + Math.min(7, Math.max(0, n));
    assert.equal(app.pgaLevelToValue(n), v);
    assert.equal(app.pgaValueForUpload(n / 10, { boost: true }), v);
    assert.equal(app.pgaValueForUpload(n / 10, { boost: false }), 16);
  }
});

function simulatedPeer(reply, read = null) {
  const ble = new app.bleManager.constructor();
  ble._connectedDeviceId = 'test';
  const sent = [];
  ble.readRaw = async () => read;
  ble._writeToneFrame = async (cmd, ch) => {
    assert.equal(ch, 1);
    sent.push(cmd);
    return reply(cmd, data => ble._dispatchNotify(data), sent.length) !== false;
  };
  return { ble, sent };
}

const E9 = 0xe9, E7 = 0xe7;
test('E7 rejects a late EF notification for another channel', async () => {
  const { ble, sent } = simulatedPeer((cmd, emit) => {
    if (cmd === E7) emit([0xef, 3, 2]);
  });
  assert.equal(await ble.commitTone(1), 'unknown');
  assert.deepEqual(sent, [E9, E7]);
});

test('E9, E7, and F2 all reject mismatched code/ch frames', async () => {
  const { ble } = simulatedPeer((cmd, emit) => emit([3, 2]), [3, 2]);
  assert.equal(await ble.commitTone(1), 'unknown');
});

test('correct channel works after unrelated notifications, including short frames', async () => {
  for (const frame of [[0xef, 3, 1], [3, 1], [3]]) {
    const { ble, sent } = simulatedPeer((cmd, emit) => {
      emit([0xef, 4, 2]);
      emit([4, 2]);
      emit(frame);
    });
    assert.equal(await ble.commitTone(1), 'ok');
    assert.deepEqual(sent, [E9]);
  }
});

test('04 retries only E9 and returns failure after three attempts', async () => {
  const { ble, sent } = simulatedPeer((cmd, emit) => emit([0xef, 4, 1]));
  assert.equal(await ble.commitTone(1), 'fail');
  assert.deepEqual(sent, [E9, E9, E9]);
});

test('05 from E7 retries E9, and a matching 03 then confirms', async () => {
  const { ble, sent } = simulatedPeer((cmd, emit, n) => {
    if (cmd === E7) emit([0xef, 5, 1]);
    if (n === 3) emit([0xef, 3, 1]);
  });
  assert.equal(await ble.commitTone(1), 'ok');
  assert.deepEqual(sent, [E9, E7, E9]);
});

test('F2 fallback honors channel and E9 write failure cannot report success', async () => {
  const { ble } = simulatedPeer(() => {}, [0xef, 3, 1]);
  assert.equal(await ble.commitTone(1), 'ok');
  const failed = simulatedPeer(() => false);
  assert.equal(await failed.ble.commitTone(1), 'send');
});

test('all 16 templates round-trip without resets, including bypassed parameters', () => {
  for (const p of app.buildFactoryBank2026()) {
    const source = app.withSwitchPlan(p.registers, p.modules);
    const saved = app.editableToneRegisters(source);
    assert.equal(Object.keys(saved).length, 116);
    for (const a of [2, 3, 43, 48, 52, 253, 260]) assert.equal(saved[a], undefined);
    assert.deepEqual(app.buildUploadTable(saved, p.slot), app.buildUploadTable(source, p.slot));
    if (p.slot === 1) {
      assert.deepEqual([saved[215], saved[221], saved[224], saved[222], saved[223]], [1, 1, 1, 11, 100]);
      saved[223] = 400;
      assert.equal(app.buildUploadTable(saved, 1)[223], 400);
      assert.equal(source[223], undefined);
    }
    if (p.slot === 13) assert.equal(saved[229], 0);
  }
});

test('duplicate bare receipt must not switch the active channel', async () => {
  const { ble } = simulatedPeer((cmd, emit) => emit([3]));
  const channels = [];
  ble.onChannelPush(ch => channels.push(ch));
  assert.equal(await ble.commitTone(1), 'ok');
  ble._dispatchNotify([3]);
  ble._dispatchNotify([0xee, 4]);
  assert.deepEqual(channels, [4]);
});

test('a disconnect cancels an in-flight E9 and does not start E7', async () => {
  const { ble, sent } = simulatedPeer(() => {});
  const result = ble.commitTone(1);
  ble.setDemoMode(true);
  assert.equal(await result, 'send');
  assert.deepEqual(sent, [E9]);
});

test('only a confirmed commit updates the template and clears pending state', async t => {
  const ble = app.bleManager;
  const preset = app.buildFactoryBank2026()[0];
  store.clear();
  app.savePresetLocal({ ...preset, name: 'Previous' });
  const sent = [];
  t.mock.method(ble, '_writeToneFrame', async (...frame) => { sent.push(frame); return true; });
  ble._connectedDeviceId = 'test';
  let result;
  t.mock.method(ble, 'commitTone', async () => result);
  for (result of ['unknown', 'fail', 'ok']) {
    sent.length = 0;
    assert.equal(await app.persistToneChannel({ preset }, ble.linkRevision), result);
    assert.equal(sent.length, 119);
    assert.deepEqual(sent[0], [0xe8, 1, 0, 0]);
    assert.deepEqual(sent.slice(1, 118).map(x => x[2]), app.TONE_TABLE_ORDER);
    assert.deepEqual(sent[118], [0xeb, 0x61, 0, 0x11]);
    assert.equal(app.getPresetLocal(1).name, result === 'ok' ? 'DIRECT +3dB' : 'Previous');
    assert.deepEqual(app.getDirtyChannels(), result === 'ok' ? [] : [1]);
    assert.deepEqual(app.getPresetUserSlots(), result === 'ok' ? [1] : []);
  }
});

test('write failure aborts before commit and preserves the last confirmed template', async t => {
  const ble = app.bleManager;
  const preset = app.buildFactoryBank2026()[0];
  store.clear();
  app.savePresetLocal({ ...preset, name: 'Previous' });
  ble._connectedDeviceId = 'test';
  const sent = [];
  t.mock.method(ble, '_writeToneFrame', async cmd => { sent.push(cmd); return cmd === 0xe8; });
  assert.equal(await app.persistToneChannel({ preset }, ble.linkRevision), 'send');
  assert.deepEqual(sent, [0xe8, 0xeb, 0xeb]);
  assert.deepEqual(app.getDirtyChannels(), [1]);
  assert.equal(app.getPresetLocal(1).name, 'Previous');
});
