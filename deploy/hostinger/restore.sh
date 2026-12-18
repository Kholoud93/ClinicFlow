#!/usr/bin/env bash
# Puts a backup back, replacing what is in the database now.
#   ./restore.sh backups/clinicflow-YYYY-MM-DD.archive.gz
set -euo pipefail

cd "$(dirname "$0")"
# Read from .env by name: it is not a shell file (MAIL_FROM has < and >).
setting() { grep -E "^$1=" .env | tail -n 1 | cut -d= -f2-; }
MONGO_USER="$(setting MONGO_USER)"
MONGO_PASSWORD="$(setting MONGO_PASSWORD)"
file="${1:?Which backup? e.g. backups/clinicflow-2027-01-31.archive.gz}"
[ -f "$file" ] || { echo "No file $file"; exit 1; }

read -r -p "This replaces the clinic's current data with $file. Type yes to go on: " answer
[ "$answer" = "yes" ] || { echo "Stopped."; exit 1; }

docker compose exec -T mongo mongorestore \
  --username "$MONGO_USER" --password "$MONGO_PASSWORD" --authenticationDatabase admin \
  --nsInclude 'clinicflow.*' --drop --gzip --archive < "$file"
echo "Restored from $file"
