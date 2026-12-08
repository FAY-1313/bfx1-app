#!/bin/bash
# Regenerates src/data/factoryBank2026.ts ("restore default tones", 16 slots) from GROUPS in src/data/localBank2026.ts.
# All 16 slots come from localBank2026.ts (2026-12-08: slots 1-4, the direct group, are no longer frozen).
# Slots 5-16 are checked against the existing file and the script stops if they would change, unless FORCE=1.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=$(mktemp -d)
npx vite build --ssr tools/factoryBankDump.ts --outDir "$OUT" --emptyOutDir --logLevel warn </dev/null >/dev/null 2>&1
node "$OUT/factoryBankDump.js" > "$OUT/bank.json"
python3 -I - "$OUT/bank.json" <<'PY'
import json, sys
path = 'src/data/factoryBank2026.ts'
s = open(path, encoding='utf-8').read()
tag = 'export const FACTORY_BANK_2026: FactoryPreset[] = '
i = s.index(tag) + len(tag)
j = s.index('\n;', i)
old = json.loads(s[i:j].strip())
new = json.load(open(sys.argv[1]))
assert len(old) == 16 and len(new) == 16
import os
bank = new
changed = [p['slot'] for o, p in zip(old[4:], new[4:]) if o != p]
if changed and os.environ.get('FORCE') != '1':
    sys.exit('slots %s would change too; rerun with FORCE=1 if that is intended' % changed)
assert [p['slot'] for p in bank] == list(range(1, 17))
s = s[:i] + '\n' + json.dumps(bank, ensure_ascii=False, separators=(',', ':')) + s[j:]
open(path, 'w', encoding='utf-8').write(s)
print('factoryBank2026.ts:', ', '.join(p['name'] for p in bank))
PY
rm -rf "$OUT"
