#!/bin/bash
# Dumps both seed banks as JSON for the offline simulator: dump_banks.sh <my_bank.json> <factory_bank.json>
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=$(mktemp -d)
for n in myBankDump factoryBankDump; do
  npx vite build --ssr tools/$n.ts --outDir "$OUT/$n" --emptyOutDir --logLevel warn </dev/null >/dev/null 2>&1
done
node "$OUT/myBankDump/myBankDump.js" > "$1"
node "$OUT/factoryBankDump/factoryBankDump.js" > "$2"
rm -rf "$OUT"
