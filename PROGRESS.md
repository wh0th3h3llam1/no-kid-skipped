# PROGRESS (RESUME HERE)

Date: 2026-12-12, 2:03 PM PT. Deadline 4:30 PM PT. Build started 1:40 PM; all 4 agents merged.
Direction locked: Santa's Sorting Workshop. Contracts: 01_SHARED_CONTRACTS.md.
Running now: production server `npm start` on :8787, Cloudflare quick tunnel https://put-affordable-san-mile.trycloudflare.com (URL changes if cloudflared restarts).

## QA (lead, Playwright 1.66 headless Chrome 1280x800, run r4 on the production build)
| Check | Result | Evidence |
|---|---|---|
| Landing, /app, /give, /start, /app/privacy, /portal/login | PASS | test-results/r4/*.png |
| Scout, Match, Application simulate, then approve sign-in, then your turn | PASS | r4 03-07 |
| Late signup opens; Follow-up toast; box hops to Eligible | PASS | r4 08 |
| Portal login, then TOTP (otplib), then apply | PASS | wrong code blocked, real code reaches /portal/apply; proof.portal timestamps set |
| Wish publish, admin approve, /give card, Give this gift | PASS (Stripe unconfigured path) | honest "Payments are not switched on yet" toast |
| Console / page errors | PASS, 0 | /api/events aborts on navigation only |
| FPS /app | 61 | |
| typecheck, vite build, leakcheck | PASS, 0 leaks in 74 files | |
| xAI real call | NOT TESTED | XAI_API_KEY not loaded (needs `npm run start:op`) |
| 1Password SDK label read | NOT TESTED | OP_SERVICE_ACCOUNT_TOKEN not loaded |
| op run | NOT TESTED | `op whoami`: no account on this machine yet |
| Stripe test checkout | NOT TESTED | no test keys |
| Grok Bot elves + 1Password for Agents gate | NOT TESTED | team must run grok/SETUP.md gate |
| Mobile < 600px | NOT TESTED | |

Fixed during integration:
1. React infinite render: a store selector returned a new array (DemoControls).
2. WebGL context leak: the `hasWebGL()` probe created a context every render, so the scene vanished after about 16 events (SceneSlot).
3. The gift scene covered /give (missing `position: relative`).
4. The elf rail clipped elves 4 and 5 (rail and feed now scroll inside, with Lenis prevented).
5. Added `/api/privacy/elf-profile`.
6. `start:op` sets OP_RUN_ACTIVE=1.

Next:
- (1) Team: docs/1password/setup.md + grok/SETUP.md.
- (2) Restart with `OP_ENVIRONMENT_ID=... npm run start:op`.
- (3) Run `node scripts/xai-check.mjs` under op run and confirm the proof drawer.
- (4) Gate: the Application Elf signs in at <tunnel>/portal/login through 1Password.
- (5) Record the backup video.

| Area | State | Verified / mocked / failed |
|---|---|---|
| Contracts, scaffold, deps | done (lead) | typecheck pending |
| A 3D scene | done | PASS in browser |
| B Frontend | done | PASS in browser |
| C Backend | done | smoke 36/36 + browser PASS |
| D Sponsors | done (code) | xAI, 1Password SDK, Stripe: NOT TESTED (no keys loaded yet; `op` CLI not signed in on this machine) |
| E QA | r4 done | see QA table |

Blockers:
- `op whoami` reports no account on this machine. The team must turn on CLI integration in the 1Password desktop app and create Environment `no-kid-skipped`.
- Grok Bot connector unverified until the first gate.

Contract requests: (agents append here)

## Agent notes
(agents append their handoff blocks below)

### Agent D: sponsors (done 1:50 PM)

Implemented behind the unchanged stub signatures:
- `server/xai`: OpenAI SDK v4 pointed at api.x.ai. `modelCheck` uses `/v1/models` and prefers `XAI_MODEL`, then the newest `grok-4*`. JSON-mode calls for check, explain, summary, anonymize and translate. 20 s timeout, 1 retry, last-good cache marked `cached`. Request ids recorded in `xaiProof()`. Rules-only fallback when there's no key. checkRecord unions the model's findings with the deterministic rules, so the model can only add findings, never erase one.
- `server/onepassword`: SDK service account. Lists titles, categories and field labels from `OP_VAULT_NAME`. Values discarded. 60 s cache.
- `server/stripe`: hosted Checkout with `metadata.orderId`, plus webhook verify and `confirmSession`. Never throws.
- `server/notify`: Resend, else log.
- `scripts/`:
  - `leakcheck.mjs`: 0 matches in 55 files; writes `.leakcheck.json`.
  - `gen-local-secrets.mjs`: run once. `.env.local` created (names only printed), plus the TOTP QR at `data/portal-totp-qr.png`.
  - `xai-check.mjs` and `demo-reset.mjs`.
- `grok/`: `SETUP.md`, plus 5 skills and `_common.md`.
- `docs/1password/setup.md` and `.env.op.example`.

Smoke test with no keys: every function returns honest unavailable or rules-only results and nothing throws. Typecheck is clean for D's files.

| Sponsor | State |
|---|---|
| xAI live call | NOT TESTED (no `XAI_API_KEY` in env) |
| 1Password SDK | NOT TESTED (no service account token) |
| Stripe | NOT TESTED |
| Resend | NOT TESTED |
| Leak check | VERIFIED (0 matches) |

Contract requests:
- (lead) Change `start:op` to `op run --environment "$OP_ENVIRONMENT_ID" -- env OP_RUN_ACTIVE=1 npm start`. `opRunStatus()` only reports active when `OP_RUN_ACTIVE=1`, because `op run` sets no marker of its own.
- (lead) Add `data/portal-totp-qr.png` to `.gitignore`.
- (C) The proof assembly can call `leakcheckResult()` from `server/onepassword`.
- (C) `anonymizeWish`'s rules-only fallback drops capitalised words. Wishes still need the admin approve step.

### Agent C (backend): DONE
- Files: `server/core/{db,rules,flows,routes}.ts`, `server/portal/routes.ts`, `server/inbox/routes.ts`, `data/fixtures.ts`, `data/smoke.sh`.
- Every route in 01_SHARED_CONTRACTS.md is implemented. SSE `/api/events` uses streamSSE with a `: ping` every 15 s. Storage is `node:sqlite` at `data/nks.db` (override with `NKS_DB`).
- VERIFIED. `PORT=8790 bash data/smoke.sh` gives 36/36 PASS: reset, snapshot, simulate scout, xAI check (stub), rules verdicts (Hilltop = possibly_eligible conflict), match, the application state machine, both approvals, your-turn, received, follow-up pickup, second-chance leads, late open, doc share, masked email, wish publish/approve/public, checkout (unconfigured path), summary, proof, elf bearer auth (wrong route 403), export, and SSE order record.added → record.checked → match.verdict.
- VERIFIED by hand:
  - Mock portal: login → wrong OTP rejected → real TOTP (otplib) accepted → apply → status "Received (demo)". A successful OTP auto-resolves the pending sign_in approval and sets the app to `signed_in`. Portal submit sets it to `submitted`, then `received` after 2 s. `proof.portal` timestamps update.
  - Inbox: login → submit JSON routed to the same handlers as the bearer API.
- Behaviour notes for B:
  - Simulated approvals auto-advance: approving a simulated sign_in triggers `fields_filled` → `your_turn` after 1.5 s.
  - Checkout with Stripe unconfigured returns `{url:null, mode:'unconfigured', error}`. Show that message.
  - `POST /api/admin/simulate/application` advances one step: draft → sign_in_requested, signed_in → your_turn.
- Env: missing `ELF_TOKEN_*`, `PORTAL_*`, `INBOX_*` and `SESSION_SECRET` get in-memory randoms. Only the names are warned. Real values come from `.env.local` (`npm run secrets:init`) or `op run`.
- Not done: WebAuthn passkeys ([POLISH], needs @simplewebauthn approval). Multi-household auth: every visitor is the demo household, by contract.

### Agent B (frontend): done, built
- Routes:
  - Public: `/` landing, `/start` 4-step onboarding, `/give` donor board, `/give/thanks`.
  - Parent app under `/app` (AppShell: header, Proof sheet, Demo control, focus drawer): workshop home, applications, kids, second-chance, privacy.
- Workshop home has 9 `data-step` sections, all fed by live data:
  - hero (with the xAI summary), find, check (xAI request id or "rules only"), match (with quotes), disclose, approve, watch, second, pickup.
  - approve covers the approvals mirror, "Your turn" autofill pause and the doc-share form.
  - watch holds the late-signup demo control. pickup shows the timeline.
- Elf rail (thinking-orbs per elf, paused when idle or under reduced motion; "Simulated" tag) and group-chat feed (motion layout list, pattern from Magic UI Animated List).
- Toasts and the feed come from a snapshot diff watcher in `src/ui/watch.ts`.
- Scene: lazy-loaded through `import.meta.glob` with an error boundary and a static fallback (`src/ui/SceneSlot.tsx`). Without WebGL the static workshop shows.
- Lenis runs on the GSAP ticker and is off under reduced motion. ScrollTrigger sets `step` (`src/ui/smooth.ts`).
- Sheets use native `<dialog>`: Esc, focus trap and backdrop click all work.
- Checks: `npx tsc --noEmit -p .` 0 errors. `npx vite build` OK (main chunk 668 kB, WorkshopCanvas 905 kB lazy).
- Not tested: in a browser (per instructions). Mobile under 600 px was only reasoned about.

Contract requests (Agent B):
- `GET /api/privacy/elf-profile` (session auth) returning `ElfProfile`, so the Privacy page can show the server's own elf profile. Until it exists the page derives it in the browser and says so.
- `POST /api/applications` `{programId}` is used by the "Ask Application Elf to apply" buttons (already in api.ts).

### Agent A (3D) handoff
- DONE: `src/scene/WorkshopCanvas.tsx` (default export `{mode:'landing'|'app'}`, R3F `<Canvas>` + imperative port of the mockup in `src/scene/build/workshop.ts`), `src/scene/GiftCanvas.tsx` (`{wishCount, adoptedIds}`), `src/scene/palette.ts` (reads colours from tokens.css at runtime).
- Bound to state: one box per `snap.programs`. They queue before the press until `checks[id]` arrives, the press stamps "CHECKED by xAI", "CHECKED rules only" or "MISSING no quote", then they wait for `verdicts[id]` and sort into Eligible, Possibly (red knot when `duplicate_rule`), Closed (greys, ribbon falls) or Not open yet (bell jar). When a program flips to open with a new verdict, its box hops bins and the jar lifts.
- More state bindings:
  - Vault lamp: red idle, amber pulsing on a pending sign_in, green once approved.
  - `envelope` cue: the dial spins and a sealed envelope travels the tube to the Application Elf, with the label "password hidden from elf".
  - `submit` cue: the sheet flies into the Bayview mailbox and the flag stays up while any application is submitted or later.
  - Pickup label on the lid for received, accepted or pickup_scheduled.
  - Disclose step: the first Eligible lid opens and slips show ZIP, children count and age bands from `snap.household`.
  - Leads put parcels on the Second-Chance bench; adopted wishes put brass-ribboned gifts there.
  - 5 elves: idle still, searching/working animate, waiting turns to the camera holding a lantern, watching sweeps the crane lamp. `late-open` cue sends the crane to "Not open yet" and pulses it.
- Camera: about 3.2 s intro from the window, skipped under reduced motion. Per-step framing for all 9 `STEPS`. `focus` pushes in on a program, elf, vault or drawer. View offset keeps the machine right of the left text plates (desktop > 900 px), and shifts left when focus is set (drawer on the right).
- Interaction: hover lifts boxes and turns their tags to the camera; click calls `setFocus`; drags (delta > 6 px) are ignored. Emits `window` event `nks:hover` (detail: pick id or null) for optional DOM tooltips. Sets `data-scene-ready="true"` on `.nks-scene` after the first frame.
- Landing with `snap == null`: built-in demo loop (4 boxes cycle through the machine).
- Fallbacks: no WebGL → component returns null (B renders static fallback); render errors are caught by an internal boundary. Under reduced motion, snow, dust and elf motion freeze and the camera snaps.
- Verified: typecheck clean. Headless Chrome harness (`src/scene/dev/harness.tsx`, dev-only, not imported by the app; bundled with esbuild to a scratch folder) rendered at 60–61 fps with 0 console errors across hero, approve, pickup, second, disclose, the gift scene and reduced motion. Click on a box set `focus` to `{kind:'program', id:'bayview'}`.
- Not done / notes for B: wrapper is `position: fixed; inset: 0; z-index: 0`. Put DOM plates above it with z-index ≥ 1 and `pointer-events: none` on full-width section wrappers, so the canvas still gets hover and clicks. GiftCanvas fills its positioned parent (`position: absolute; inset: 0`).
