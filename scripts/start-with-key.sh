#!/usr/bin/env bash
# Temporary path until 1Password CLI is connected: asks for the xAI key (hidden), restarts the app on :8787 with it.
# The key lives only in this process's memory. Prefer `npm run start:op` once 1Password works.
cd "$(dirname "$0")/.."
read -rsp "Paste XAI_API_KEY (hidden), then Enter: " XAI_API_KEY; echo
XAI_API_KEY=$(printf %s "$XAI_API_KEY" | tr -d '[:space:]"'"'"'')
[ -z "$XAI_API_KEY" ] && { echo "No key entered."; exit 1; }
case "$XAI_API_KEY" in xai-*) echo "Key looks right: starts with xai-, ${#XAI_API_KEY} characters.";; *) echo "Warning: key does not start with xai- (${#XAI_API_KEY} characters). Check you copied an xAI API key.";; esac
CODE=$(curl -s -o /dev/null -w "%{http_code}" -H "Authorization: Bearer $XAI_API_KEY" https://api.x.ai/v1/models)
[ "$CODE" = 200 ] && echo "xAI accepted the key." || { echo "xAI rejected the key (HTTP $CODE). Create a new key at console.x.ai and try again."; exit 1; }
export XAI_API_KEY
PIDS=$(lsof -ti:8787); [ -n "$PIDS" ] && kill $PIDS && sleep 1
exec npm start
