#!/bin/sh
# Периодические бэкапы PostgreSQL через pg_dump.
# Запускается сервисом backup в docker-compose.yml.
set -eu

: "${PGHOST:=db}"
: "${PGPORT:=5432}"
: "${PGUSER:=postgres}"
: "${PGDATABASE:=productivity}"
: "${BACKUP_INTERVAL_HOURS:=24}"
: "${BACKUP_KEEP_DAYS:=7}"

export PGHOST PGPORT PGUSER PGDATABASE

INTERVAL_SECONDS=$(( BACKUP_INTERVAL_HOURS * 3600 ))
BACKUP_DIR=/backups

mkdir -p "$BACKUP_DIR"

echo "[backup] starting: db=$PGDATABASE host=$PGHOST interval=${BACKUP_INTERVAL_HOURS}h keep=${BACKUP_KEEP_DAYS}d"

while true; do
  timestamp=$(date -u +%Y%m%d-%H%M%S)
  file="$BACKUP_DIR/${PGDATABASE}-${timestamp}.dump"

  if pg_dump --format=custom --no-owner --file="$file"; then
    echo "[backup] created $file"
  else
    echo "[backup] FAILED to create $file" >&2
    rm -f "$file"
  fi

  # Удаляем бэкапы старше BACKUP_KEEP_DAYS дней.
  find "$BACKUP_DIR" -type f -name '*.dump' -mtime +"$BACKUP_KEEP_DAYS" -print -delete

  sleep "$INTERVAL_SECONDS"
done
