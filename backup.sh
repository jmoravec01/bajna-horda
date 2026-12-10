#!/bin/sh
# Backs up the SQLite database before a migration runs. The data dir is /data in Docker,
# ./data locally; override with DB_PATH or DATA_DIR. Keeps the newest 10 backups.
set -e
DIR="${DATA_DIR:-data}"
DB="${DB_PATH:-$DIR/horde.db}"
N="$(date +%Y%m%d-%H%M%S)"
if [ ! -f "$DB" ]; then echo "no database at $DB"; exit 0; fi
DEST="${DEST:-$DIR}"
mkdir -p "$DEST"
sqlite3 "$DB" ".backup '$DEST/horde-$N.db'" 2>/dev/null || cp "$DB" "$DEST/horde-$N.db"
ls -t "$DEST"/horde-*.db 2>/dev/null | tail -n +11 | xargs -r rm -f
echo "backup written: $DEST/horde-$N.db"