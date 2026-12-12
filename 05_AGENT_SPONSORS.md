# 05 Agent D: sponsor integrations (1Password, xAI, Grok Bot, Stripe, notify)

**Mission.** Real, verifiable sponsor calls behind the stub signatures, honest fallbacks, and the human click-lists that only the team can do.

**Read first.**
- `01_SHARED_CONTRACTS.md`, `shared/types.ts`.
- The stubs in `server/{xai,onepassword,stripe,notify}/index.ts`. Keep every exported signature.
- `PLAN.md` §1, §3-§5, §10.

**Dependencies.** openai (pointed at `https://api.x.ai/v1`), @1password/sdk, stripe, resend (installed).

**Owned files.** `server/xai/**`, `server/onepassword/**`, `server/stripe/**`, `server/notify/**`, `scripts/**`, `grok/**`, `docs/**`, `.env.op.example`.
**Do not touch.** Routes (Agent C owns them), frontend, shared.

**Tasks.**
1. **xAI.**
   - `XAI_API_KEY`, `XAI_MODEL` (default: from `modelCheck`, preferring the newest `grok-4*`, falling back to whatever `/v1/models` lists).
   - JSON-mode prompts for checkRecord (fields present, rule quotes verbatim), explainMatch (≤ 2 sentences; must not change the verdict), dailySummary (2 sentences, only changes), anonymizeWish (strip names, schools, addresses, phones, ages beyond the band), and translate.
   - 20 s timeout, 1 retry. Cache the last good result per key (in memory) and return `cached:true` on failure.
   - Record request ids and errors in an in-memory proof that `xaiProof()` returns.
   - `scripts/xai-check.mjs`: calls `/v1/models` plus one tiny completion and prints the model and request id, never the key.
2. **1Password.**
   - `listVaultLabels()` via `createClient({auth: OP_SERVICE_ACCOUNT_TOKEN, integrationName:'No Kid Skipped', integrationVersion:'1.0.0'})`. Find the vault named `OP_VAULT_NAME` (default "Holiday Help").
   - For each item: title, category, and field `title`/label only. **Values are dropped immediately and never logged.**
   - Cache for 60 s.
   - `opRunStatus()`: active when secrets were injected by `op run`. Detect `OP_RUN_ACTIVE=1`, which the `start:op` script sets inside op run (adjust package.json via PROGRESS request if needed), or the presence of `OP_SERVICE_ACCOUNT_TOKEN`.
   - `scripts/leakcheck.mjs`: grep the repo (excluding node_modules, dist, data) for `xai-`, `sk_live_`, `sk_test_`, `ops_`, `rk_`, `whsec_`, `re_`, `-----BEGIN`. Write `.leakcheck.json` `{matches, files, at}` and print the count only.
   - `scripts/gen-local-secrets.mjs`: writes `.env.local` with random ELF_TOKEN_* ×5, SESSION_SECRET, PORTAL_USER/PORTAL_PASSWORD/PORTAL_TOTP_SECRET (base32), INBOX_USER/INBOX_PASSWORD. It must not overwrite existing values. It prints only variable names, and prints the otpauth URI to a QR **file** (`data/portal-totp-qr.png`) for adding the TOTP to the 1Password Login item. The script output says the values must be moved into the 1Password Environment.
   - `scripts/demo-reset.mjs` POSTs `/api/admin/reset`.
3. **Stripe.**
   - Checkout Session, mode payment, one line item (gift name, price).
   - `success_url` = `${origin}/give/thanks?session_id={CHECKOUT_SESSION_ID}`, `cancel_url` = `/give`, `metadata.orderId`.
   - Webhook verify with `STRIPE_WEBHOOK_SECRET`. `confirmSession` via `sessions.retrieve`.
   - The unconfigured path returns `error` and never throws.
4. **Notify.** Resend when `RESEND_API_KEY` and `NOTIFY_TO` are set, else log.
5. **Grok Bot kit** (`grok/`):
   - `grok/skills/{scout,match,application,followup,secondchance}.md`. Each is a paste-ready skill prompt with the exact JSON schema of our elf API, the endpoints (`<PUBLIC_URL>/inbox` sign-in through 1Password, or the bearer API), the hard "never" rules, and the hand-off message posted in the group chat.
   - `grok/SETUP.md`: create 5 bots, the group chat "Holiday Help Desk", shared memory text (from `/api/elf/profile`), routines (times), approvals, the 1Password connector, and the gate test.
6. **Docs.**
   - `docs/1password/setup.md`: click lists for the Environment `no-kid-skipped` (variables table from PLAN §10), the service account (read-only on Holiday Help), the Login items for portal and inbox (with TOTP from the QR file), the Identity, Documents and Secure Note "My story" (synthetic content only), item sharing, Masked Email, Families, Watchtower, and the passkey.
   - `.env.op.example` lists variable names only.

**Tests.**
- Typecheck clean.
- Each module works with no env (stub behaviour) without throwing.
- If `XAI_API_KEY` is present in env, run `scripts/xai-check.mjs` and paste the model and request id (no key) into PROGRESS.md. Otherwise mark it NOT TESTED.

**Acceptance.** Real calls whenever keys are present, and honest proof fields when they're absent.
**Handoff.** A PROGRESS.md "Agent D" block listing VERIFIED / NOT TESTED per sponsor.

## Paste-ready prompt
"You are Agent D (sponsors). Read 05_AGENT_SPONSORS.md and execute every task. Own only the files listed. No questions. Never print or commit a secret. Finish with typecheck clean and a PROGRESS.md entry."
