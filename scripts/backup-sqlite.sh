#!/bin/sh
# Copia online de /data/ygo.sqlite. Conserva 14 archivos y borra el resto.
set -eu

data_dir="${DATA_DIR:-/data}"
db="$data_dir/ygo.sqlite"
dest_dir="$data_dir/backups"

if [ ! -f "$db" ]; then
  echo "No existe $db" >&2
  exit 1
fi

mkdir -p "$dest_dir"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
out="$dest_dir/ygo-$stamp.sqlite"
sqlite3 "$db" ".backup '$out'"

kept=0
for file in $(ls -1t "$dest_dir"/ygo-*.sqlite); do
  kept=$((kept + 1))
  if [ "$kept" -gt 14 ]; then
    rm -f "$file"
  fi
done

echo "$out"
