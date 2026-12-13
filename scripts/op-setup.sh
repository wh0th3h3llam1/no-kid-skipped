#!/usr/bin/env bash
# One-shot 1Password setup for WishRelay. Run from the repo root AFTER `op whoami` works:
#   bash scripts/op-setup.sh
# Creates: vault "Holiday Help" + synthetic items, service account, Environment "no-kid-skipped" + all secrets.
# Secret values are piped as JSON on stdin (never on the command line, never printed).
set -euo pipefail

VAULT="Holiday Help"          # only what a form needs; the app can read it
DOCS_VAULT="Family Documents"  # the service account must never get this one
APPS_VAULT="Applications"      # the app writes confirmations here
ENV_NAME="no-kid-skipped"
PUBLIC_URL="${PUBLIC_URL:-https://put-affordable-san-mile.trycloudflare.com}"

# Sign-in: uses the 1Password app integration if on; otherwise signs in here.
# Optional env vars (not secret enough to matter alone): OP_ADDRESS, OP_EMAIL, OP_SECRET_KEY. The password is always typed at 1Password's own prompt.
if ! op whoami >/dev/null 2>&1; then
  OP_ADDRESS="${OP_ADDRESS:-my.1password.com}"
  [ -n "${OP_EMAIL:-}" ] || read -rp "1Password email: " OP_EMAIL
  if ! op account list 2>/dev/null | grep -q "$OP_EMAIL"; then
    if [ -n "${OP_SECRET_KEY:-}" ]; then
      op account add --address "$OP_ADDRESS" --email "$OP_EMAIL" --secret-key "$OP_SECRET_KEY" --shorthand nks
    else
      op account add --address "$OP_ADDRESS" --email "$OP_EMAIL" --shorthand nks
    fi
  fi
  eval "$(op signin --account "$OP_ADDRESS")"
  op whoami >/dev/null || { echo "Sign-in failed. Check the password, or turn on 1Password > Settings > Developer > Integrate with 1Password CLI."; exit 1; }
fi
unset OP_SECRET_KEY
[ -f .env.local ] || npm run secrets:init
set -a; . ./.env.local; set +a

json() { python3 -c 'import json,sys; print(json.dumps({"value": sys.argv[1]}))' "$1"; }

echo "1/5 Vault"
for v in "$VAULT" "$DOCS_VAULT" "$APPS_VAULT"; do op vault get "$v" >/dev/null 2>&1 || op vault create "$v" >/dev/null; done

echo "2/5 Items (synthetic data only)"
TOTP_URI="otpauth://totp/Bayview%20Portal%20(demo):${PORTAL_USER}?secret=${PORTAL_TOTP_SECRET}&issuer=Bayview%20Portal%20(demo)"
python3 - "$PORTAL_USER" "$PORTAL_PASSWORD" "$TOTP_URI" "$PUBLIC_URL" > /tmp/nks-portal.json <<'PY'
import json,sys
u,p,t,url=sys.argv[1:]
print(json.dumps({"title":"Bayview Holiday Toy Portal (demo)","category":"LOGIN","urls":[{"href":url+"/portal/login","primary":True}],
 "fields":[{"id":"username","type":"STRING","purpose":"USERNAME","label":"username","value":u},
           {"id":"password","type":"CONCEALED","purpose":"PASSWORD","label":"password","value":p},
           {"id":"totp","type":"OTP","label":"one-time password","value":t}]}))
PY
op item create --vault "$VAULT" --template /tmp/nks-portal.json >/dev/null; rm -f /tmp/nks-portal.json

python3 - "$INBOX_USER" "$INBOX_PASSWORD" "$PUBLIC_URL" > /tmp/nks-inbox.json <<'PY'
import json,sys
u,p,url=sys.argv[1:]
print(json.dumps({"title":"No Kid Skipped elf inbox","category":"LOGIN","urls":[{"href":url+"/inbox/login","primary":True}],
 "fields":[{"id":"username","type":"STRING","purpose":"USERNAME","label":"username","value":u},
           {"id":"password","type":"CONCEALED","purpose":"PASSWORD","label":"password","value":p}]}))
PY
op item create --vault "$VAULT" --template /tmp/nks-inbox.json >/dev/null; rm -f /tmp/nks-inbox.json

op item create --vault "$VAULT" --category Identity --title "Family profile (demo)" \
  "first name=Jordan" "last name=Example" "address=100 Demo Street, San Francisco, CA" "phone=555-0100" >/dev/null
op item create --vault "$VAULT" --category "Secure Note" --title "My story" \
  "notesPlain=DEMO: I work two part-time jobs and want my two kids to have something to open this year." >/dev/null
printf 'SYNTHETIC DEMO DOCUMENT\nProof of address for a fictional family, ZIP 94103.\n' > /tmp/proof-of-address.txt
printf 'SYNTHETIC DEMO DOCUMENT\nReport card for a fictional child, grade 4.\n' > /tmp/report-card.txt
op document create /tmp/proof-of-address.txt --vault "$DOCS_VAULT" --title "Proof of address (synthetic)" >/dev/null
op document create /tmp/report-card.txt --vault "$DOCS_VAULT" --title "Report card (synthetic)" >/dev/null
op item create --vault "$VAULT" --category "Secure Note" --title "Document list (names only)" \
  "notesPlain=$(printf 'Proof of address (synthetic)\nReport card (synthetic)')" >/dev/null
rm -f /tmp/proof-of-address.txt /tmp/report-card.txt

echo "3/5 Environment"
ENV_ID=$(op environment create "$ENV_NAME" --format=json | python3 -c 'import json,sys; print(json.load(sys.stdin)["id"])')

put() { json "$2" | op environment secret create "$1" - --environment "$ENV_ID" >/dev/null; }
for k in ELF_TOKEN_SCOUT ELF_TOKEN_MATCH ELF_TOKEN_APPLICATION ELF_TOKEN_FOLLOWUP ELF_TOKEN_SECONDCHANCE SESSION_SECRET PARENT_PASSCODE PORTAL_USER PORTAL_PASSWORD PORTAL_TOTP_SECRET INBOX_USER INBOX_PASSWORD; do
  if [ -n "${!k:-}" ]; then put "$k" "${!k}"; fi
done
put OP_VAULT_NAME "$VAULT"

echo "4/5 Service account (reads $VAULT, writes $APPS_VAULT, no access to $DOCS_VAULT); token goes straight into the Environment"
SA_TOKEN=$(op service-account create "nks-backend" --vault "$VAULT:read_items" --vault "$APPS_VAULT:read_items,write_items" --raw)
put OP_SERVICE_ACCOUNT_TOKEN "$SA_TOKEN"; unset SA_TOKEN

echo "5/5 API keys (typing is hidden; press Enter to skip optional ones)"
read -rsp "  XAI_API_KEY (required): " V; echo; [ -n "$V" ] && put XAI_API_KEY "$V"
unset V

echo
echo "Done. Environment ID (not secret, send this to Claude): $ENV_ID"
echo "Next: export OP_ENVIRONMENT_ID=$ENV_ID && npm run start:op"
echo "Then delete the local copy: rm .env.local data/portal-totp-qr.png"
