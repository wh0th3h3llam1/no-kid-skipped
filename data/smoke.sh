#!/usr/bin/env bash
# Owner: agent C. Backend smoke test. Usage: PORT=8790 bash data/smoke.sh  (server must be running on $PORT)
set -euo pipefail
B="http://localhost:${PORT:-8790}"
J='content-type: application/json'
pass=0; fail=0
ok(){ echo "PASS $1"; pass=$((pass+1)); }
no(){ echo "FAIL $1 :: $2"; fail=$((fail+1)); }
has(){ grep -q "$2" <<<"$3" && ok "$1" || no "$1" "$(head -c 300 <<<"$3")"; }

# SSE listener records events for ordering check
EV=$(mktemp); curl -sN "$B/api/events" > "$EV" & SSE=$!; sleep 0.5

has reset "\"ok\":true" "$(curl -s -XPOST $B/api/admin/reset)"
has snapshot '"household"' "$(curl -s $B/api/snapshot)"
has gifts 'gift-telescope' "$(curl -s $B/api/gifts)"
has sim-scout 'Scout posted' "$(curl -s -XPOST $B/api/admin/simulate/scout)"
sleep 5
S=$(curl -s $B/api/snapshot)
has scout-programs '"bayview-late"' "$S"
has checks '"recordId":"hilltop"' "$S"
has verdict-hilltop-conflict 'possibly_eligible' "$S"
has sim-match 'Match posted' "$(curl -s -XPOST $B/api/admin/simulate/match)"
has app-start '"status":"draft"' "$(curl -s -XPOST $B/api/applications -H "$J" -d '{"programId":"bayview"}')"
has sim-app-signin 'asked to sign in' "$(curl -s -XPOST $B/api/admin/simulate/application)"
APR=$(curl -s $B/api/snapshot | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const a=JSON.parse(s).approvals.find(x=>x.kind==="sign_in"&&x.status==="pending");console.log(a?a.id:"")})')
[ -n "$APR" ] && ok approval-pending || no approval-pending none
has approve-signin '"status":"approved"' "$(curl -s -XPOST $B/api/approvals/$APR/resolve -H "$J" -d '{"decision":"approved"}')"
sleep 2
has your-turn '"status":"your_turn"' "$(curl -s $B/api/snapshot)"
has your-turn-done 'waiting_approval' "$(curl -s -XPOST $B/api/applications/app-bayview/your-turn-done)"
APR2=$(curl -s $B/api/snapshot | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const a=JSON.parse(s).approvals.find(x=>x.kind==="submit"&&x.status==="pending");console.log(a?a.id:"")})')
has approve-submit '"status":"approved"' "$(curl -s -XPOST $B/api/approvals/$APR2/resolve -H "$J" -d '{"decision":"approved"}')"
sleep 2.5
has received '"status":"received"' "$(curl -s $B/api/snapshot)"
has sim-followup 'scheduled pickup' "$(curl -s -XPOST $B/api/admin/simulate/followup)"
has sim-second 'Second-Chance posted' "$(curl -s -XPOST $B/api/admin/simulate/secondchance)"
has late-open '"ok":true' "$(curl -s -XPOST $B/api/admin/late -H "$J" -d '{"open":true}')"
has late-is-open '"lateOpened":true' "$(curl -s $B/api/snapshot)"
has docshare '"itemName":"Proof of address' "$(curl -s -XPOST $B/api/doc-shares -H "$J" -d '{"programId":"bayview","itemName":"Proof of address (synthetic)","recipientNote":"Program coordinator"}')"
has masked '"address"' "$(curl -s -XPUT $B/api/masked-emails -H "$J" -d '{"programId":"bayview","address":"bayview.toys.x1@example.com"}')"
W=$(curl -s -XPOST $B/api/wishes/publish -H "$J" -d '{"childId":"child-comet","wishIndex":0}')
has wish-publish 'pending_review' "$W"
has wish-approve '"status":"live"' "$(curl -s -XPOST $B/api/admin/wishes/wish-child-comet-0/approve)"
has public-wishes 'wish-child-comet-0' "$(curl -s $B/api/public/wishes)"
has checkout-unconfigured '"orderId"' "$(curl -s -XPOST $B/api/checkout -H "$J" -d '{"giftId":"gift-telescope","wishId":"wish-child-comet-0","buyer":"donor"}')"
has summary '"text"' "$(curl -s -XPOST $B/api/summary/refresh)"
has proof '"portal"' "$(curl -s $B/api/proof)"
has elf-noauth 'invalid elf token' "$(curl -s $B/api/elf/profile)"
if [ -n "${ELF_TOKEN_SCOUT:-}" ]; then
  has elf-profile '"zip":"94103"' "$(curl -s $B/api/elf/profile -H "authorization: Bearer $ELF_TOKEN_SCOUT")"
  has elf-wrong-route 'cannot use' "$(curl -s -XPOST $B/api/elf/match/verdicts -H "authorization: Bearer $ELF_TOKEN_SCOUT" -H "$J" -d '{"verdicts":[]}')"
  has elf-status '"ok":true' "$(curl -s -XPOST $B/api/elf/status -H "authorization: Bearer $ELF_TOKEN_SCOUT" -H "$J" -d '{"state":"searching","line":"Reading 211 pages"}')"
fi
has export '"rows"' "$(curl -s $B/api/privacy/export)"
has portal-login-page 'one-time-code\|current-password' "$(curl -s $B/portal/login)"
has inbox-login-page 'current-password' "$(curl -s $B/inbox/login)"
sleep 0.5; kill $SSE 2>/dev/null || true
ORDER=$(grep -o '"type":"[a-z.]*"' "$EV" | head -8 | tr '\n' ' ')
grep -q '"type":"record.added"' "$EV" && grep -q '"type":"record.checked"' "$EV" && grep -q '"type":"match.verdict"' "$EV" && ok "sse-events ($ORDER)" || no sse-events "$ORDER"
rm -f "$EV"
echo "== $pass passed, $fail failed"; [ "$fail" = 0 ]
