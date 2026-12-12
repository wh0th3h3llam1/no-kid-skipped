#!/usr/bin/env bash
# Temporary path until 1Password CLI is connected: asks for the xAI key (hidden), restarts the app on :8787 with it.
# The key lives only in this process's memory. Prefer `npm run start:op` once 1Password works.
cd "$(dirname "$0")/.."
read -rsp "Paste XAI_API_KEY (hidden), then Enter: " XAI_API_KEY; echo
[ -z "$XAI_API_KEY" ] && { echo "No key entered."; exit 1; }
export XAI_API_KEY
PIDS=$(lsof -ti:8787); [ -n "$PIDS" ] && kill $PIDS && sleep 1
exec npm start
