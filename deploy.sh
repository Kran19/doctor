#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# MedFlow OPD â€” Isolated Zero-Impact Deployment Script (/home/opd)
# Only manages Docker Compose project "opd" on ports 3050 (FE) & 5050 (BE).
# Never touches /home/Mel-ayurveda or any other services on this VPS.
#
# Usage:
#   ./deploy.sh                  # Pull origin/main, rebuild & restart OPD
#   ./deploy.sh upstream         # Pull upstream/main (essassets-arch/doctor.git)
#   ./deploy.sh --no-cache       # Full clean Docker rebuild without cache
# ==============================================================================

APP_DIR="/home/opd"
COMPOSE_FILE="docker-compose.opd.yml"
ENV_FILE=".env.opd"
PROJECT_NAME="opd"
REMOTE="origin"
BRANCH="main"
NO_CACHE=""

for arg in "$@"; do
  case "$arg" in
    --no-cache)
      NO_CACHE="--no-cache"
      ;;
    origin|upstream)
      REMOTE="$arg"
      ;;
    *)
      BRANCH="$arg"
      ;;
  esac
done

echo "============================================================"
echo "  MedFlow OPD Deployment ($(date '+%Y-%m-%d %H:%M:%S'))"
echo "  Directory : ${APP_DIR}"
echo "  Remote    : ${REMOTE}/${BRANCH}"
echo "  Compose   : ${COMPOSE_FILE} (project: ${PROJECT_NAME})"
echo "============================================================"

if [ ! -d "${APP_DIR}" ]; then
  echo "ERROR: ${APP_DIR} does not exist." >&2
  exit 1
fi

cd "${APP_DIR}"

if [ ! -f "${COMPOSE_FILE}" ]; then
  echo "ERROR: ${APP_DIR}/${COMPOSE_FILE} not found." >&2
  exit 1
fi

ENV_ARGS=()
if [ -f "${ENV_FILE}" ]; then
  ENV_ARGS=(--env-file "${ENV_FILE}")
fi

echo ""
echo "[1/4] Fetching latest code from ${REMOTE}/${BRANCH}..."
git fetch "${REMOTE}" "${BRANCH}"
git pull --ff-only "${REMOTE}" "${BRANCH}"
echo "Current commit: $(git log -1 --oneline)"

echo ""
echo "[2/4] Building OPD Docker images (isolated project: ${PROJECT_NAME})..."
if [ -n "${NO_CACHE}" ]; then
  docker compose -p "${PROJECT_NAME}" "${ENV_ARGS[@]}" -f "${COMPOSE_FILE}" build --no-cache
else
  docker compose -p "${PROJECT_NAME}" "${ENV_ARGS[@]}" -f "${COMPOSE_FILE}" build
fi

echo ""
echo "[3/4] Starting/updating OPD containers (preserving DB & uploaded media volumes)..."
docker compose -p "${PROJECT_NAME}" "${ENV_ARGS[@]}" -f "${COMPOSE_FILE}" up -d

echo ""
echo "[4/4] Verifying OPD services..."
sleep 4

FE_PORT="${OPD_FRONTEND_PORT:-3050}"
BE_PORT="${OPD_BACKEND_PORT:-5050}"
if [ -f "${ENV_FILE}" ]; then
  # shellcheck disable=SC1090
  source "${ENV_FILE}"
  FE_PORT="${OPD_FRONTEND_PORT:-3050}"
  BE_PORT="${OPD_BACKEND_PORT:-5050}"
fi

BACKEND_CODE=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:${BE_PORT}/api/health" || echo "000")
FRONTEND_CODE=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:${FE_PORT}/login" || echo "000")
WAITING_CODE=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:${FE_PORT}/waiting-screen" || echo "000")

echo "  Backend  (http://189.72.184.154:${BE_PORT}/api/health)    -> HTTP ${BACKEND_CODE}"
echo "  Frontend (http://189.72.184.154:${FE_PORT}/login)         -> HTTP ${FRONTEND_CODE}"
echo "  TV Board (http://189.72.184.154:${FE_PORT}/waiting-screen)-> HTTP ${WAITING_CODE}"

echo ""
docker ps --filter "name=opd_" --format "table {{.Names}}\t{{.Ports}}\t{{.Status}}"

if [ "${BACKEND_CODE}" != "200" ] || [ "${FRONTEND_CODE}" != "200" ]; then
  echo ""
  echo "WARNING: One or more health checks did not return HTTP 200. Check logs:"
  echo "  docker logs --tail 50 opd_backend_prod"
  echo "  docker logs --tail 50 opd_frontend_prod"
  exit 1
fi

echo ""
echo "OPD deployment complete!"
