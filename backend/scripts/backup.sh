#!/usr/bin/env bash
# Daily database backup: a compressed dump of the whole database, keeping
# the last KEEP_DAYS days. Run it from cron on a machine with the MongoDB
# Database Tools installed (mongodump), for example:
#
#   0 3 * * * MONGODB_URI='mongodb+srv://...' /opt/clinicflow/backup.sh >> /var/log/clinicflow-backup.log 2>&1
#
# Restore one with:
#   mongorestore --uri "$MONGODB_URI" --gzip --archive=clinicflow-YYYY-MM-DD.archive.gz --drop
#
# Keep a copy somewhere other than the database's own provider (another
# cloud, or an encrypted drive): this holds patients' health data.
set -euo pipefail

: "${MONGODB_URI:?Set MONGODB_URI}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/clinicflow-backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
file="$BACKUP_DIR/clinicflow-$(date -u +%F).archive.gz"

mongodump --uri "$MONGODB_URI" --gzip --archive="$file"
chmod 600 "$file"
echo "$(date -u +%FT%TZ) backup written: $file ($(du -h "$file" | cut -f1))"

find "$BACKUP_DIR" -name 'clinicflow-*.archive.gz' -mtime +"$KEEP_DAYS" -delete
