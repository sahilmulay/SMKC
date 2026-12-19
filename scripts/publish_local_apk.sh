#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PUBSPEC_PATH="$ROOT_DIR/mobile/pubspec.yaml"
APK_DIR="$ROOT_DIR/mobile/build/app/outputs/flutter-apk"
APK_PATH="$APK_DIR/app-debug.apk"
META_PATH="$APK_DIR/apk-metadata.json"

export PATH="/opt/homebrew/bin:$HOME/Library/Android/sdk/platform-tools:$PATH"

ARG1="${1:-}"
WIFI_IP=""
if [[ "$ARG1" == http://* || "$ARG1" == https://* ]]; then
  API_URL="${ARG1%/}"
  if [[ "$API_URL" != */api/v1 ]]; then
    API_URL="${API_URL}/api/v1"
  fi
  WIFI_IP="$(ipconfig getifaddr en0 2>/dev/null || true)"
else
  WIFI_IP="$ARG1"
  if [[ -z "$WIFI_IP" ]]; then
    WIFI_IP="$(ipconfig getifaddr en0 2>/dev/null || true)"
    if [[ -z "$WIFI_IP" ]]; then
      WIFI_IP="$(ipconfig getifaddr en1 2>/dev/null || true)"
    fi
  fi
  if [[ -z "$WIFI_IP" ]] && command -v ifconfig >/dev/null 2>&1; then
    WIFI_IP="$(ifconfig | awk '/inet / && $2 != "127.0.0.1" { print $2; exit }' || true)"
  fi

  if [[ -z "$WIFI_IP" ]]; then
    echo "ERROR: No active Mac Wi-Fi IP found. Connect to Wi-Fi/hotspot or pass IP explicitly:"
    echo "       npm run publish:apk:local -- <MAC_WIFI_IP_OR_URL>"
    exit 1
  fi

  API_URL="http://${WIFI_IP}:5001/api/v1"
fi

LOCAL_WIFI_URL="http://${WIFI_IP:-10.39.235.139}:5001/api/v1"

# Increment Android versionCode in mobile/pubspec.yaml (version: X.Y.Z+N -> X.Y.Z+(N+1))
NEW_VER_INFO="$(node -e "
const fs = require('fs');
const file = process.argv[1];
const content = fs.readFileSync(file, 'utf8');
const match = content.match(/^version:\s*([0-9]+\.[0-9]+\.[0-9]+)\+([0-9]+)/m);
if (!match) {
  console.error('Could not find semantic version+build in pubspec.yaml');
  process.exit(1);
}
const versionName = match[1];
const nextCode = parseInt(match[2], 10) + 1;
const updated = content.replace(/^version:\s*[0-9]+\.[0-9]+\.[0-9]+\+[0-9]+/m, 'version: ' + versionName + '+' + nextCode);
fs.writeFileSync(file, updated, 'utf8');
console.log(versionName + ' ' + nextCode);
" "$PUBSPEC_PATH")"

VERSION_NAME="$(echo "$NEW_VER_INFO" | awk '{print $1}')"
VERSION_CODE="$(echo "$NEW_VER_INFO" | awk '{print $2}')"

echo "======================================================================"
echo " Building Local Beta Debug APK"
echo " Version      : v${VERSION_NAME} (versionCode=${VERSION_CODE})"
echo " Mobile API   : ${API_URL}"
echo "======================================================================"

(
  cd "$ROOT_DIR/mobile"
  flutter build apk --debug \
    --dart-define=ENV=development \
    --dart-define="API_BASE_URL=${API_URL}" \
    --dart-define="LOCAL_WIFI_API_URL=${LOCAL_WIFI_URL}"
)

if [[ ! -f "$APK_PATH" ]]; then
  echo "ERROR: Expected APK not found at $APK_PATH"
  exit 1
fi

APK_SHA256="$(shasum -a 256 "$APK_PATH" | awk '{print $1}')"
BUILT_AT="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"

APKSIGNER="$(find "$HOME/Library/Android/sdk/build-tools" -name apksigner 2>/dev/null | sort -V | tail -n 1 || true)"
AAPT2="$(find "$HOME/Library/Android/sdk/build-tools" -name aapt2 2>/dev/null | sort -V | tail -n 1 || true)"

SIGN_SHA256="androiddebugkey"
if [[ -n "$APKSIGNER" ]]; then
  SIGN_OUT="$("$APKSIGNER" verify --print-certs "$APK_PATH" 2>/dev/null || true)"
  SIGN_SHA256="$(echo "$SIGN_OUT" | awk -F': ' '/Signer #1 certificate SHA-256 digest/{print $2; exit}')"
  SIGN_SHA256="${SIGN_SHA256:-androiddebugkey}"
fi

if [[ -n "$AAPT2" ]]; then
  echo "APK Badging Verification:"
  BADGE_OUT="$("$AAPT2" dump badging "$APK_PATH" 2>/dev/null || true)"
  echo "$BADGE_OUT" | awk 'NR==1{print; exit}'
fi

node -e "
const fs = require('fs');
fs.writeFileSync(process.argv[1], JSON.stringify({
  versionName: process.argv[2],
  versionCode: parseInt(process.argv[3], 10),
  builtAt: process.argv[4],
  sha256: process.argv[5],
  signingCertSha256: process.argv[6],
  bakedApiUrl: process.argv[7]
}, null, 2) + '\n');
" "$META_PATH" "$VERSION_NAME" "$VERSION_CODE" "$BUILT_AT" "$APK_SHA256" "$SIGN_SHA256" "$API_URL"

echo "======================================================================"
echo " Published Debug APK Ready!"
echo " Version/Build : v${VERSION_NAME} (Build #${VERSION_CODE})"
echo " Signing SHA256: ${SIGN_SHA256}"
echo " APK SHA-256   : ${APK_SHA256}"
echo " Download Page : http://${WIFI_IP}:5001/download"
echo "======================================================================"
