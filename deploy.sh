#!/usr/bin/env bash
set -euo pipefail

HOST="${HOST:-}"
SSH_USER="${SSH_USER:-ubuntu}"
REMOTE_DIR="${REMOTE_DIR:-/var/www/admin-web}"
PM2_NAME="${PM2_NAME:-admin-web}"
PORT="${PORT:-8004}"
HEALTH_PATH="${HEALTH_PATH:-/login}"
SSH_OPTS="${SSH_OPTS:--o BatchMode=yes -o ConnectTimeout=20 -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=5 -o ServerAliveCountMax=3}"
SKIP_BUILD="${SKIP_BUILD:-0}"

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
  cat <<'EOF'
用法：
  ./deploy.sh

发布目标通过 HOST 指定。

可选环境变量：
  HOST=your-host
  SSH_USER=ubuntu
  REMOTE_DIR=/var/www/admin-web
  PM2_NAME=admin-web
  PORT=8004
  HEALTH_PATH=/login
  SKIP_BUILD=1
  SSH_OPTS='-o BatchMode=yes ...'

示例：
  ./deploy.sh
  SKIP_BUILD=1 ./deploy.sh
  HOST=1.2.3.4 REMOTE_DIR=/var/www/admin-web ./deploy.sh
EOF
  exit 0
fi

: "${HOST:?请通过 HOST 指定目标服务器}"
PROJECT_ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "${PROJECT_ROOT}"

for cmd in ssh tar node npm curl find mktemp; do
  command -v "${cmd}" >/dev/null 2>&1 || {
    echo "缺少命令: ${cmd}" >&2
    exit 1
  }
done

export COPYFILE_DISABLE=1
export NEXT_DISABLE_TURBOPACK=1
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=6144}"

RELEASE_TMP="$(mktemp -d "${TMPDIR:-/tmp}/admin-web-release.XXXXXXXX")"
TMP_ARCHIVE="${RELEASE_TMP}/admin-web-release.tgz"
cleanup() {
  rm -rf "${RELEASE_TMP}"
}
trap cleanup EXIT

log() {
  printf '\n[%s] %s\n' "$(date '+%H:%M:%S')" "$*"
}

wait_for_ssh() {
  local i
  for i in $(seq 1 20); do
    if TARGET_PLATFORM="$(ssh ${SSH_OPTS} "${SSH_USER}@${HOST}" "uname -sm" 2>/dev/null)"; then
      return 0
    fi
    sleep 1
  done
  echo "SSH 连接失败：${SSH_USER}@${HOST}" >&2
  exit 1
}

build_release() {
  if [[ "${SKIP_BUILD}" != "1" ]]; then
    log "开始本地构建"
    rm -rf .next
    npm run build
  else
    log "跳过本地构建，直接使用现有 .next"
  fi

  local standalone_server standalone_app_dir relative_app_dir
  relative_app_dir="$(node -p "require('./.next/required-server-files.json').relativeAppDir || '.'")"
  standalone_server=".next/standalone/${relative_app_dir}/server.js"
  if [[ ! -f "${standalone_server}" ]]; then
    echo "找不到 standalone server.js，请确认构建成功且 output: 'standalone' 生效" >&2
    exit 1
  fi
  standalone_app_dir="$(cd "$(dirname "${standalone_server}")" && pwd)"

  log "为 ${TARGET_PLATFORM} 准备图片处理依赖"
  node scripts/stage-image-runtime.mjs "${standalone_app_dir}" "${RELEASE_TMP}" "${TARGET_PLATFORM}"
  standalone_app_dir="${RELEASE_TMP}/standalone"

  log "打包 standalone 发布产物"
  if [[ -d public ]]; then
    tar czf "${TMP_ARCHIVE}" \
      --exclude='.env' \
      --exclude='.env.local' \
      --exclude='.env*' \
      -C "${standalone_app_dir}" . \
      -C "${PROJECT_ROOT}" public \
      -C "${PROJECT_ROOT}" .next/static
  else
    tar czf "${TMP_ARCHIVE}" \
      --exclude='.env' \
      --exclude='.env.local' \
      --exclude='.env*' \
      -C "${standalone_app_dir}" . \
      -C "${PROJECT_ROOT}" .next/static
  fi

  du -sh "${TMP_ARCHIVE}"
}

upload_release() {
  log "上传发布包到服务器"
  cat "${TMP_ARCHIVE}" | ssh ${SSH_OPTS} "${SSH_USER}@${HOST}" "cat > /tmp/admin-web-release.tgz && ls -lh /tmp/admin-web-release.tgz"
}

deploy_remote() {
  log "远端切换版本并重启 PM2"
  ssh ${SSH_OPTS} "${SSH_USER}@${HOST}" 'bash -s' <<EOF
set -euo pipefail

TS=\$(date +%Y%m%d%H%M%S)
CUR="${REMOTE_DIR}"
REL="${REMOTE_DIR}-release-\${TS}"
OLD="${REMOTE_DIR}-backup-\${TS}"
TAR="/tmp/admin-web-release.tgz"

if [[ ! -f "\${TAR}" ]]; then
  echo "发布包不存在: \${TAR}" >&2
  exit 1
fi

sudo mkdir -p "\${REL}"
sudo tar xzf "\${TAR}" -C "\${REL}"

for f in .env .env.production; do
  if [[ -f "\${CUR}/\${f}" ]]; then
    sudo cp "\${CUR}/\${f}" "\${REL}/\${f}"
  fi
done

sudo chown -R ubuntu:ubuntu "\${REL}"
test -f "\${REL}/server.js"

# Verify the new release in isolation before moving the current directory.
sudo bash -lc 'cd "\$1" && node -' bash "\${REL}" <<'CHECK_IMAGE'
const sharp = require('sharp');
sharp({create: {width: 8, height: 8, channels: 3, background: 'white'}})
  .avif().toBuffer().catch(error => { console.error(error); process.exitCode = 1; });
CHECK_IMAGE

if [[ -d "\${CUR}" ]]; then
  sudo mv "\${CUR}" "\${OLD}"
fi
sudo mv "\${REL}" "\${CUR}"
sudo chown -R ubuntu:ubuntu "\${CUR}"

if ! sudo bash -lc '
  set -euo pipefail
  cd "'"${REMOTE_DIR}"'"
  if [[ -f .env.production ]]; then
    set -a
    source <(grep -E "^(export[[:space:]]+)?[A-Za-z_][A-Za-z0-9_]*=" .env.production)
    set +a
  fi
  export PORT="'"${PORT}"'" NODE_ENV=production
  pm2 delete "'"${PM2_NAME}"'" || true
  pm2 start server.js --name "'"${PM2_NAME}"'" --update-env
  sleep 4
  pm2 save
'; then
  echo "PM2 重启失败，开始回滚" >&2
  sudo rm -rf "\${CUR}"
  if [[ -d "\${OLD}" ]]; then
    sudo mv "\${OLD}" "\${CUR}"
  fi
  exit 1
fi

if curl -fsS -I "http://127.0.0.1:${PORT}${HEALTH_PATH}" >/tmp/admin-web-health-\${TS}.txt; then
  echo "DEPLOY_OK"
  echo "SERVER=${HOST}"
  echo "REMOTE_DIR=\${CUR}"
  echo "BACKUP_DIR=\${OLD}"
  echo "BUILD_ID=\$(cat "\${CUR}/.next/BUILD_ID")"
  head -n 1 /tmp/admin-web-health-\${TS}.txt
  rm -f "\${TAR}"
else
  echo "健康检查失败，开始回滚" >&2
  sudo bash -lc '
    set -euo pipefail
    pm2 delete "'"${PM2_NAME}"'" || true
  '
  sudo rm -rf "\${CUR}"
  if [[ -d "\${OLD}" ]]; then
    sudo mv "\${OLD}" "\${CUR}"
    sudo bash -lc '
      set -euo pipefail
      cd "'"${REMOTE_DIR}"'"
      if [[ -f .env.production ]]; then
        set -a
        source <(grep -E "^(export[[:space:]]+)?[A-Za-z_][A-Za-z0-9_]*=" .env.production)
        set +a
      fi
      export PORT="'"${PORT}"'" NODE_ENV=production
      pm2 start server.js --name "'"${PM2_NAME}"'" --update-env
      pm2 save
    '
  fi
  exit 1
fi
EOF
}

verify_remote() {
  log "二次验证线上进程"
  ssh ${SSH_OPTS} "${SSH_USER}@${HOST}" "sudo pm2 list; echo '---'; sudo ss -ltnp | grep ':${PORT}\\b' || true; echo '---'; curl -fsS -I http://127.0.0.1:${PORT}${HEALTH_PATH} | sed -n '1,8p'"
}

log "检查 SSH 连通性"
wait_for_ssh
build_release
upload_release
deploy_remote
verify_remote
log "发布完成"
