#!/usr/bin/env bash
# Emails REPORT_EMAIL (in .env) how this server is doing.
# From cron (crontab -e):
#   7 9 * * 6 /home/deploy/ClinicFlow/deploy/hostinger/server-report.sh             (every Saturday, in full)
#   47 9 * * * /home/deploy/ClinicFlow/deploy/hostinger/server-report.sh --only-problems   (daily, only if something is wrong)
set -euo pipefail

cd "$(dirname "$0")"
mkdir -p backups
services="$(docker compose ps --all --format '{{.Service}} {{.State}} {{.Health}}' 2>&1 || true)"
reboot=0
[ -f /var/run/reboot-required ] && reboot=1

# As root inside the container only to read the backups folder, which is mounted read-only.
docker compose run --rm --no-deps --user root \
  -e SERVICES="$services" -e REBOOT_REQUIRED="$reboot" \
  -v "$PWD/backups:/backups:ro" \
  api node src/scripts/server-report.js "$@"
