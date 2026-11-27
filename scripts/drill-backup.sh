#!/bin/sh
# Genera un backup, rompe una copia, la restaura y corre el verificador.
# No toca el sqlite que está sirviendo.
set -eu

cd /app
data_dir="${DATA_DIR:-/data}"
live="$data_dir/ygo.sqlite"

if [ ! -f "$live" ]; then
  echo "No existe $live" >&2
  exit 1
fi

backup=$(backup-sqlite)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

cp "$backup" "$work/ygo.sqlite"
printf 'roto' > "$work/ygo.sqlite"
if sqlite3 "$work/ygo.sqlite" "PRAGMA integrity_check;" >/dev/null 2>&1; then
  echo "La copia rota sigue abriendo. El ensayo no sirve." >&2
  exit 1
fi

rm -f "$work/ygo.sqlite" "$work/ygo.sqlite-wal" "$work/ygo.sqlite-shm"
cp "$backup" "$work/ygo.sqlite"

DATA_DIR="$work" node --experimental-strip-types server/verify-data.ts
status=$?
if [ "$status" -ne 0 ]; then
  exit "$status"
fi

echo "Backup restaurado y verificador en 0: $backup"
