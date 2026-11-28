#!/usr/bin/env bash
# Zero-manual-step update script for UdhaarAI on EC2.
set -euo pipefail

APP_DIR="/opt/udhaarai"
APP_USER="udhaarai"
BRANCH="${BRANCH:-main}"

if [[ "${EUID}" -ne 0 ]]; then
  echo "ERROR: Please run this script with sudo or as root." >&2
  exit 1
fi

echo "Pulling latest code (${BRANCH}) in ${APP_DIR}..."
su -s /bin/bash "${APP_USER}" -c "cd '${APP_DIR}' && git fetch --all --prune && git checkout '${BRANCH}' && git pull --ff-only origin '${BRANCH}'"

echo "Installing dependencies and rebuilding..."
su -s /bin/bash "${APP_USER}" -c "cd '${APP_DIR}' && npm ci && npm run build"

echo "Restarting udhaarai service..."
systemctl restart udhaarai

echo "Checking /api/health..."
for i in {1..10}; do
  if HEALTH_OUT="$(curl -fsS http://127.0.0.1:3000/api/health 2>/dev/null)"; then
    echo "${HEALTH_OUT}"
    exit 0
  fi
  sleep 1
done

echo "ERROR: /api/health did not respond after restart." >&2
journalctl -u udhaarai -n 30 --no-pager >&2
exit 1
