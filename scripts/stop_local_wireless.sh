#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUN_DIR="$ROOT_DIR/.local-run"
QUIET="${1:-}"

stop_pid_file() {
  local name="$1"
  local file="$2"
  if [[ -f "$file" ]]; then
    local pid
    pid="$(cat "$file" 2>/dev/null || true)"
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
      sleep 0.5
      if kill -0 "$pid" 2>/dev/null; then
        kill -9 "$pid" 2>/dev/null || true
      fi
      [[ "$QUIET" != "--quiet" ]] && echo "Stopped $name (PID $pid)"
    fi
    rm -f "$file"
  fi
}

stop_pid_file "backend" "$RUN_DIR/backend.pid"
stop_pid_file "web" "$RUN_DIR/web.pid"

# Clean any stray GeoPresence listeners specifically on ports 5001 / 3000
for port in 5001 3000; do
  if command -v lsof >/dev/null 2>&1; then
    pids="$(lsof -tiTCP:$port -sTCP:LISTEN 2>/dev/null || true)"
    for p in $pids; do
      cmd="$(ps -p "$p" -o command= 2>/dev/null || true)"
      if [[ "$cmd" == *"node"* || "$cmd" == *"next"* ]]; then
        kill "$p" 2>/dev/null || true
        [[ "$QUIET" != "--quiet" ]] && echo "Stopped listener on port $port (PID $p)"
      fi
    done
  fi
done
