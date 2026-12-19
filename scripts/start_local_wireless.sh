#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUN_DIR="$ROOT_DIR/.local-run"
mkdir -p "$RUN_DIR"

export PATH="/opt/homebrew/opt/postgresql@16/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

BACKEND_PORT=5001
WEB_PORT=3000

echo "======================================================================"
echo " SMKC GeoPresence — Trusted Local Wireless Development Startup"
echo "======================================================================"

# 1. Start PostgreSQL if needed
echo "[1/5] Checking PostgreSQL on localhost:5432..."
if ! pg_isready -h localhost -p 5432 >/dev/null 2>&1; then
  echo "      PostgreSQL is stopped. Starting PostgreSQL@16 via Homebrew..."
  if command -v brew >/dev/null 2>&1; then
    brew services start postgresql@16 >/dev/null 2>&1 || brew services start postgresql >/dev/null 2>&1 || true
  fi
  for _ in {1..15}; do
    if pg_isready -h localhost -p 5432 >/dev/null 2>&1; then
      break
    fi
    sleep 1
  done
fi

if ! pg_isready -h localhost -p 5432 >/dev/null 2>&1; then
  echo "ERROR: PostgreSQL failed to start on localhost:5432."
  exit 1
fi
echo "      PostgreSQL is ready."

# 2. Detect active Mac Wi-Fi / hotspot IP dynamically
echo "[2/5] Detecting active Mac Wi-Fi / LAN IP..."
WIFI_IP=""
if command -v ipconfig >/dev/null 2>&1; then
  WIFI_IP="$(ipconfig getifaddr en0 2>/dev/null || true)"
  if [[ -z "$WIFI_IP" ]]; then
    WIFI_IP="$(ipconfig getifaddr en1 2>/dev/null || true)"
  fi
fi
if [[ -z "$WIFI_IP" ]] && command -v ifconfig >/dev/null 2>&1; then
  WIFI_IP="$(ifconfig | awk '/inet / && $2 != "127.0.0.1" { print $2; exit }' || true)"
fi

if [[ -z "$WIFI_IP" ]]; then
  echo "WARNING: No active Mac Wi-Fi / hotspot IP detected."
  echo "         Your phone and Mac MUST join the same Wi-Fi network or hotspot"
  echo "         before the phone can connect wirelessly."
else
  echo "      Active Mac Wi-Fi IP: $WIFI_IP"
fi

# 3. Stop previous managed GeoPresence local processes
bash "$ROOT_DIR/scripts/stop_local_wireless.sh" --quiet || true

# 4. Ensure backend & web builds are present and start services
echo "[3/5] Starting Backend API on 0.0.0.0:$BACKEND_PORT..."
if [[ ! -f "$ROOT_DIR/backend/dist/server.js" ]]; then
  echo "      Building backend TypeScript..."
  npm --prefix "$ROOT_DIR/backend" run build
fi

(
  cd "$ROOT_DIR/backend"
  HOST="0.0.0.0" PORT="$BACKEND_PORT" NODE_ENV="development" nohup node dist/server.js > "$RUN_DIR/backend.log" 2>&1 < /dev/null &
  echo $! > "$RUN_DIR/backend.pid"
)

echo "[4/5] Starting Web Dashboard on port $WEB_PORT..."
if [[ ! -d "$ROOT_DIR/web/.next" ]]; then
  echo "      Building Next.js dashboard..."
  npm --prefix "$ROOT_DIR/web" run build
fi

(
  cd "$ROOT_DIR/web"
  PORT="$WEB_PORT" nohup npx next start -p "$WEB_PORT" > "$RUN_DIR/web.log" 2>&1 < /dev/null &
  echo $! > "$RUN_DIR/web.pid"
)

# 5. Automatically verify /health and web dashboard
echo "[5/5] Verifying /health and web availability..."
HEALTH_JSON=""
for _ in {1..20}; do
  if HEALTH_JSON="$(curl -fsS "http://127.0.0.1:$BACKEND_PORT/health" 2>/dev/null)"; then
    break
  fi
  sleep 1
done

if [[ -z "$HEALTH_JSON" ]]; then
  echo "ERROR: Backend failed health check at http://127.0.0.1:$BACKEND_PORT/health"
  tail -n 30 "$RUN_DIR/backend.log" || true
  exit 1
fi

LAN_HEALTH_STATUS="SKIPPED (no Wi-Fi IP)"
if [[ -n "$WIFI_IP" ]]; then
  if curl -fsS --max-time 3 "http://$WIFI_IP:$BACKEND_PORT/health" >/dev/null 2>&1; then
    LAN_HEALTH_STATUS="REACHABLE (http://$WIFI_IP:$BACKEND_PORT/health)"
  else
    LAN_HEALTH_STATUS="UNREACHABLE (check macOS Firewall for Node.js)"
  fi
fi

WEB_STATUS="STARTING"
for _ in {1..15}; do
  if curl -fsS --max-time 2 "http://127.0.0.1:$WEB_PORT/login" >/dev/null 2>&1; then
    WEB_STATUS="HEALTHY (http://localhost:$WEB_PORT)"
    break
  fi
  sleep 1
done

APK_META_PATH="$ROOT_DIR/mobile/build/app/outputs/flutter-apk/apk-metadata.json"
BAKED_URL=""
if [[ -f "$APK_META_PATH" ]]; then
  BAKED_URL="$(node -e "try{console.log(JSON.parse(require('fs').readFileSync('$APK_META_PATH','utf8')).bakedApiUrl||'')}catch{}" 2>/dev/null || true)"
fi

echo ""
echo "======================================================================"
echo " GeoPresence Local Wireless Environment READY"
echo "======================================================================"
echo " Backend Health    : $HEALTH_JSON"
echo " LAN Health Check  : $LAN_HEALTH_STATUS"
echo " Web Dashboard     : $WEB_STATUS"
if [[ -n "$WIFI_IP" ]]; then
  echo " Mac Wi-Fi IP      : $WIFI_IP"
  echo " Mobile API URL    : http://$WIFI_IP:$BACKEND_PORT/api/v1"
  echo " APK Download Page : http://$WIFI_IP:$BACKEND_PORT/download"
else
  echo " Mac Wi-Fi IP      : NOT CONNECTED — connect Mac & phone to same Wi-Fi/hotspot"
  echo " Mobile API URL    : http://<MAC_WIFI_IP>:$BACKEND_PORT/api/v1"
  echo " APK Download Page : http://<MAC_WIFI_IP>:$BACKEND_PORT/download"
fi
echo "----------------------------------------------------------------------"
echo " IMPORTANT: Your Android phone and this Mac must be on the SAME"
echo "            trusted Wi-Fi network or personal hotspot."
if [[ -n "$WIFI_IP" && -n "$BAKED_URL" && "$BAKED_URL" != "http://$WIFI_IP:$BACKEND_PORT/api/v1" ]]; then
  echo " NOTICE   : Published APK was built for $BAKED_URL."
  echo "            Either update URL in app Server Settings -> Local Wi-Fi,"
  echo "            or run: npm run publish:apk:local"
fi
echo " Stop all : npm run stop:local"
echo " Logs     : .local-run/backend.log  |  .local-run/web.log"
echo "======================================================================"

if [[ "${1:-}" == "--follow" ]]; then
  echo "Monitoring services in foreground (Ctrl+C or npm run stop:local to stop)..."
  BACKEND_PID="$(cat "$RUN_DIR/backend.pid")"
  WEB_PID="$(cat "$RUN_DIR/web.pid")"
  cleanup() {
    bash "$ROOT_DIR/scripts/stop_local_wireless.sh" --quiet || true
    exit 0
  }
  trap cleanup INT TERM
  while kill -0 "$BACKEND_PID" 2>/dev/null && kill -0 "$WEB_PID" 2>/dev/null; do
    sleep 5
  done
  echo "One of the GeoPresence services exited unexpectedly."
  exit 1
fi
