#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"

# Backend venv setup if missing
if [ ! -d "$ROOT_DIR/backend/.venv" ]; then
  echo "[Kiwi Studio] Creating Python virtualenv..."
  python3 -m venv "$ROOT_DIR/backend/.venv"
  "$ROOT_DIR/backend/.venv/bin/pip" install -q -e "$ROOT_DIR/backend"
fi

# Frontend deps if missing
if [ ! -d "$ROOT_DIR/frontend/node_modules" ]; then
  echo "[Kiwi Studio] Installing frontend dependencies..."
  (cd "$ROOT_DIR/frontend" && npm install)
fi

echo "[Kiwi Studio] Starting Backend (http://localhost:8787) and Frontend (http://localhost:5173)..."
(cd "$ROOT_DIR/backend" && "$ROOT_DIR/backend/.venv/bin/uvicorn" app.main:app --reload --host 0.0.0.0 --port 8787) &
BACK_PID=$!

(cd "$ROOT_DIR/frontend" && npm run dev) &
FRONT_PID=$!

trap 'kill $BACK_PID $FRONT_PID 2>/dev/null || true' INT TERM EXIT
wait
