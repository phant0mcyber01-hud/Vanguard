#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "[Vanguard Studio] Preparing cross-platform desktop workbench..."

if [ ! -d ".venv" ]; then
  echo "[Vanguard Studio] Creating Python virtual environment (.venv)..."
  python3 -m venv .venv
  .venv/bin/pip install --upgrade pip >/dev/null
  .venv/bin/pip install -r backend/requirements.txt
  .venv/bin/pip install --no-deps --no-build-isolation -e cli
fi

if [ ! -f "frontend/dist/index.html" ]; then
  echo "[Vanguard Studio] Building frontend bundle..."
  npm --prefix frontend install
  npm --prefix frontend run build
fi

if [ ! -d "desktop/node_modules/electron" ]; then
  echo "[Vanguard Studio] Installing Electron runtime..."
  npm --prefix desktop install
fi

if [ ! -d "desktop/node_modules/electron/dist" ]; then
  echo "[Vanguard Studio] Downloading native Electron binary..."
  node desktop/node_modules/electron/install.js
fi

echo "[Vanguard Studio] Launching Vanguard Studio Desktop..."
npm --prefix desktop start
