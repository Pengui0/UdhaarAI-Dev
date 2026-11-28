#!/usr/bin/env bash
# Idempotent EC2 setup script for UdhaarAI on Amazon Linux 2023 (Node 20 LTS, nginx, systemd).
# Usage: sudo REPO_URL="https://github.com/<org>/<repo>.git" bash deploy/ec2-setup.sh
set -euo pipefail

APP_DIR="/opt/udhaarai"
APP_USER="udhaarai"
BRANCH="${BRANCH:-main}"
REPO_URL="${REPO_URL:-}"
ENV_FILE="/etc/udhaarai.env"
SERVICE_DEST="/etc/systemd/system/udhaarai.service"
NGINX_CONF_DEST="/etc/nginx/conf.d/udhaarai.conf"

# 1. Ensure script runs as root (via sudo)
if [[ "${EUID}" -ne 0 ]]; then
  echo "ERROR: Please run this script with sudo or as root." >&2
  exit 1
fi

# 2. Update OS packages and install git, nginx, and curl
dnf update -y
dnf install -y git nginx curl

# 3. Install Node.js 20 LTS if missing or not major version 20
if ! command -v node >/dev/null 2>&1 || [[ "$(node -v)" != v20.* ]]; then
  curl -fsSL https://rpm.nodesource.com/setup_20.x | bash -
  dnf install -y nodejs
fi
node -v
npm -v

# 4. Create dedicated non-root service user if it does not exist
if ! id -u "${APP_USER}" >/dev/null 2>&1; then
  useradd --system --home-dir "${APP_DIR}" --shell /sbin/nologin "${APP_USER}"
fi

# 5. Clone or update the repository in /opt/udhaarai
if [[ -d "${APP_DIR}/.git" ]]; then
  git -C "${APP_DIR}" fetch --all --prune
  git -C "${APP_DIR}" checkout "${BRANCH}"
  git -C "${APP_DIR}" pull --ff-only origin "${BRANCH}"
else
  if [[ -z "${REPO_URL}" ]]; then
    echo "ERROR: REPO_URL is required for initial clone (e.g. REPO_URL=https://github.com/org/udhaarai.git)." >&2
    exit 1
  fi
  mkdir -p "${APP_DIR}"
  git clone --branch "${BRANCH}" "${REPO_URL}" "${APP_DIR}"
fi

chown -R "${APP_USER}:${APP_USER}" "${APP_DIR}"

# 6. Install production & build dependencies cleanly and build frontend + backend
su -s /bin/bash "${APP_USER}" -c "cd '${APP_DIR}' && npm ci && npm run build"

# 7. Create /etc/udhaarai.env from example if it does not already exist
if [[ ! -f "${ENV_FILE}" ]]; then
  cp "${APP_DIR}/deploy/etc-udhaarai.env.example" "${ENV_FILE}"
  chown root:"${APP_USER}" "${ENV_FILE}"
  chmod 0640 "${ENV_FILE}"
  echo "Created ${ENV_FILE} from template. Populate any needed values before restarting."
fi

# 8. Install systemd service unit and reload systemd daemon
cp "${APP_DIR}/deploy/udhaarai.service" "${SERVICE_DEST}"
systemctl daemon-reload
systemctl enable udhaarai

# 9. Configure nginx reverse proxy and remove conflicting default server block if present
if [[ -f /etc/nginx/conf.d/default.conf ]]; then
  mv /etc/nginx/conf.d/default.conf /etc/nginx/conf.d/default.conf.disabled
fi
cp "${APP_DIR}/deploy/nginx.conf" "${NGINX_CONF_DEST}"
nginx -t
systemctl enable nginx

# 10. Start (or restart) udhaarai and nginx
systemctl restart udhaarai
systemctl restart nginx

# 11. Wait briefly and verify local health endpoint
sleep 2
curl -fsS http://127.0.0.1:3000/api/health
echo ""
echo "UdhaarAI EC2 setup complete."
