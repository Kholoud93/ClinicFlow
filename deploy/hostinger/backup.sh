#!/usr/bin/env bash
# Daily backup of the clinic's database, kept for KEEP_DAYS days on this
# server, and copied off it when BACKUP_REMOTE (an rclone remote) is set in .env.
#
# From cron (crontab -e), every night at 3:17:
#   17 3 * * * /home/deploy/ClinicFlow/deploy/hostinger/backup.sh >> /home/deploy/backup.log 2>&1
#
# Restore one (replaces the whole database):
#   ./restore.sh backups/clinicflow-YYYY-MM-DD.archive.gz
set -euo pipefail

cd "$(dirname "$0")"
# Read from .env by name: it is not a shell file (MAIL_FROM has < and >).
setting() { grep -E "^$1=" .env | tail -n 1 | cut -d= -f2-; }
MONGO_USER="$(setting MONGO_USER)"
MONGO_PASSWORD="$(setting MONGO_PASSWORD)"
BACKUP_REMOTE="$(setting BACKUP_REMOTE)"
KEEP_DAYS="${KEEP_DAYS:-14}"

mkdir -p backups
chmod 700 backups
file="backups/clinicflow-$(date -u +%F).archive.gz"

docker compose exec -T mongo mongodump \
  --username "$MONGO_USER" --password "$MONGO_PASSWORD" --authenticationDatabase admin \
  --db clinicflow --gzip --archive > "$file.part"
mv "$file.part" "$file"
chmod 600 "$file"
echo "$(date -u +%FT%TZ) backup written: $file ($(du -h "$file" | cut -f1))"

if [ -n "${BACKUP_REMOTE:-}" ]; then
  # The weekly server report reads this to say whether the copy off the server worked.
  if rclone copy "$file" "$BACKUP_REMOTE"; then
    echo "ok $(date -u +%FT%TZ)" > backups/offsite-status
    echo "$(date -u +%FT%TZ) copied to $BACKUP_REMOTE"
  else
    echo "failed $(date -u +%FT%TZ)" > backups/offsite-status
    echo "$(date -u +%FT%TZ) copy to $BACKUP_REMOTE FAILED"
  fi
fi

find backups -name 'clinicflow-*.archive.gz' -mtime +"$KEEP_DAYS" -delete
