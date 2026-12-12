# 04 Agent C: backend, mock portal, elf inbox

**Mission.** Implement every route in `01_SHARED_CONTRACTS.md` on Hono with `node:sqlite`. Emit a WorldEvent for every change. Make the demo resettable. Make the portal real enough that 1Password fills a real login and TOTP.

**Read first.**
- `01_SHARED_CONTRACTS.md`, `shared/types.ts`.
- `server/index.ts`, `server/env.ts`, `server/core/bus.ts`.
- The stubs in `server/{xai,onepassword,stripe,notify}/index.ts`: call these; Agent D implements them in parallel.

**Dependencies.** hono, @hono/node-server, otplib, zod (installed). WebAuthn is [POLISH]: only if time remains, and you must ask the lead first to add @simplewebauthn/server.

**Owned files.** `server/core/**` (not bus.ts), `server/portal/**`, `server/inbox/**`, `data/**`.
**Do not touch.** Sponsor modules, frontend, shared.

**Tasks.**
1. `server/core/db.ts`: `DatabaseSync('data/nks.db')`. Simple tables with a JSON column per entity (id TEXT PK, household_id, data TEXT). Also a repo API and a `snapshot(householdId)` builder.
2. `data/fixtures.ts`: the demo household, children, 4 programs (exact facts in the contracts), the 6 gifts, the 3 leads. Plus scripted `simulate` steps per elf: scout posts records; match posts verdicts; application runs sign_in_requested, then (after approval) signed_in, then fields_filled → your_turn; followup moves to pickup_scheduled for bayview; secondchance posts leads.
3. `server/core/routes.ts` exporting `coreRoutes`:
   - All `/api/*` routes.
   - SSE via `hono/streaming` `streamSSE`, subscribing to the bus, with a ping every 15 s.
   - Session cookie: no auth yet means the demo household.
   - Elf bearer auth (constant-time compare against `ELF_TOKEN_*`).
   - Scout pipeline: store → `record.added` → `checkRecord` → `record.checked` → deterministic rules (`server/core/rules.ts`) → `match.verdict`, with an optional `explainMatch` text. Elf status updates along the way.
   - Application state machine:

     | Transition | Effect |
     |---|---|
     | sign_in_requested | Approval sign_in via 1password |
     | sign_in approved | signed_in |
     | fields_filled | your_turn (yourTurnFields: "Parent full name", "Home address", "Phone", "Explain your need (from your 1Password story)") |
     | your-turn-done | waiting_approval + approval submit via grok |
     | submit approved | submitted, then received after 2 s (demo) |

   - Follow-up: on `admin.late` open, set bayview-late to `open` and add a quote. Re-run check + verdict, then a Follow-up status line and `notifyParent`.
   - Checkout: create an Order, call `createCheckout`. Confirm or webhook marks it paid and the wish `adopted`, then emits.
   - Proof assembly from the sponsor functions plus portal timestamps.
   - `/api/privacy/*`.
   - Wishes: publish calls `anonymizeWish`, giving `pending_review`.
   - `/api/summary/refresh`.
4. `server/portal/routes.ts`:
   - Server-rendered plain civic HTML, with "Demo site: Bayview Holiday Toy Portal (fictional)" on every page.
   - Login form with `autocomplete="username"` / `current-password` so 1Password detects it. An OTP page with `autocomplete="one-time-code"`, verified with otplib `authenticator.check`.
   - Apply form: ZIP, household size, age bands, plus identity fields labelled "Parent provides with 1Password autofill".
   - Submit records the application.
   - Cookie session per portal login. Emit application events and update proof timestamps.
5. `server/inbox/routes.ts`: a login page (INBOX_USER/INBOX_PASSWORD, with the same autocomplete attributes) and a submit page (elf select + JSON textarea) routed into the same handlers as the elf API.
6. Missing env defaults: generate random values in memory and console.warn the variable NAMES only, never the values.

**Tests.** `npx tsc --noEmit -p .` clean. Then a curl smoke script `data/smoke.sh`: snapshot, simulate scout, match, application, approvals, late, checkout (unconfigured path).
**Acceptance.** `npm run dev:api`, then the smoke script runs green. SSE events arrive in order. The portal login + OTP works with a TOTP from `otplib` in a test.
**Handoff.** A PROGRESS.md "Agent C" block.

## Paste-ready prompt
"You are Agent C (backend). Read 04_AGENT_BACKEND.md and execute every task. Own only the files listed. No questions. Finish with typecheck clean, smoke green, and a PROGRESS.md entry."
