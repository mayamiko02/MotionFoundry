#!/usr/bin/env bash
set -euo pipefail

# MotionFoundry v2.0 — Reproducible Local Bootstrap Script
# Installs Node.js dependencies and creates the isolated `.venv` Python creative engine environment.

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

echo "==> [1/4] Verifying Node.js >= 22 and Python >= 3.10..."
node -v
python3 --version

echo "==> [2/4] Installing Node.js dependencies (npm ci)..."
if [ -f package-lock.json ]; then
  npm ci
else
  npm install
fi

echo "==> [3/4] Provisioning Python virtual environment (.venv)..."
if [ ! -d ".venv" ]; then
  python3 -m venv .venv
fi

.venv/bin/pip install --upgrade pip
.venv/bin/pip install -r requirements.txt
# Ensure headless OpenCV remains active after scenedetect dependency resolution
.venv/bin/pip install --force-reinstall --no-deps opencv-python-headless

echo "==> [4/4] Preparing local .env (if absent)..."
if [ ! -f ".env" ]; then
  cp .env.example .env
  echo "Created .env from .env.example (default HOST=127.0.0.1, PORT=3000)."
fi

echo "==> MotionFoundry v2.0 setup complete! Run 'npm test' or 'npm start'."
