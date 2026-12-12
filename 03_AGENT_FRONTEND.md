# 03 Agent B: frontend screens and wiring

**Mission.** Every screen in PLAN.md §2 Track 1 working against the real API, with the 3D workshop as the parent's home. Extreme, readable, not generic.

**Read first.**
- `01_SHARED_CONTRACTS.md`, `shared/types.ts`, `src/state/world.ts`, `src/state/api.ts`, `src/styles/tokens.css`.
- `PLAN.md` §2-§4.
- `../mockups/02-sorting-workshop/index.html`: copy, plates, nav, toasts. Reuse its look.
- `../mockups/BRIEF.md` Floor rules.

**Dependencies.** react-router-dom, lenis, gsap (ScrollTrigger), motion, sonner, thinking-orbs (elf status: scout=searching, match=solving, application=working, followup=breathing, secondchance=weaving; idle = static). Fonts via Google Fonts link in `index.html`: Bricolage Grotesque, Public Sans, JetBrains Mono (data only).

**Owned files.** `index.html`, `src/main.tsx`, `src/app/**`, `src/public/**`, `src/ui/**`, `src/styles/app.css`.
**Do not touch.** `src/scene/**` (lazy-import `../scene/WorkshopCanvas` and `../scene/GiftCanvas`; if missing at runtime, render the static fallback), `src/state/**`, server.

**Tasks.**
1. `src/main.tsx`: router plus `useWorldSync()` at the root, Sonner `<Toaster/>`, a reduced-motion toggle (`setReducedMotion`), and Lenis driven by the GSAP ticker (`autoRaf:false`; `lenis.on('scroll', ScrollTrigger.update)`). Lenis is off under reduced motion. Toast on these events:
   - `approval.requested`.
   - `application.updated` to `your_turn`.
   - `admin.late`.
   - Follow-up `elf.status` lines.
2. Routes:
   - `/` Landing: WorkshopCanvas (landing) and a scroll story over 6 steps. Hero (headline ≤ 7 words, a sentence ≤ 12 words) with "Get help" → `/start` and "Give a gift" → `/give`. Privacy promise section. Footer with "Demo data" and credits.
   - `/start` Onboarding wizard, 4 steps:
     - Household: ZIP, age bands, income bracket, transport, pickup time, language.
     - Kids: nickname, age band, sizes, 3 wishes.
     - Consent: plain-language list of what elves may and may never hold.
     - 1Password checklist: create Identity, Documents, the Secure Note "My story" and the Holiday Help vault. Each ticks when `snap.proof.vault.entries` contains a matching title or category (labels only). Show "connect service account" help when unavailable.
     - Save via api, then go to `/app`.
   - `/app` Workshop home:
     - Fixed WorkshopCanvas (app). Scroll sections with `data-step` drive `setStep`: find, check, match, disclose, approve, watch, second, pickup.
     - Each section is a solid paper plate with live data. Find: program list. Check: check results with xAI request id or "rules only". Match: verdict + quote. Disclose: shared vs withheld. Approve: pending approvals, "Your turn" autofill pause, document share form. Watch: Follow-up line + the "Open Bayview Late Signup" demo control. Second: leads + publish-wish. Pickup: timeline.
     - Right rail: the 5 elves with thinking-orbs and their `line`, and a "Simulated" tag when `simulated`.
     - Elf chat feed: an animated list of the latest events (Magic UI Animated List pattern rebuilt with motion; credit in UI_SPEC).
   - Program drawer: native `<dialog>` from `focus`. Facts, quote, verdict, masked email field, "Start application" button, disclosure preview.
   - "Your turn" panel when an application has status `your_turn`. It lists `yourTurnFields` with the instruction "Fill these with 1Password autofill on the portal". A button "I filled them" calls `yourTurnDone`. A button "Share a document" opens a form that records a DocShare (itemName, recipient, expiry default +7 days) with the instruction to create the link in 1Password. The app never asks for the document itself.
   - Approvals mirror: each pending approval shows where to approve ("Approve on your phone in 1Password" / "in Grok Bot"). The buttons "Mark approved" / "Mark denied" are labelled as the mirror.
   - `/app/kids`: edit children and wishes. `/app/second-chance`: leads, the per-wish "Share with donors" switch → publishWish, and wish status.
   - `/app/privacy`:
     - Shared-memory viewer: what `GET /api/elf/profile` returns, fetched raw.
     - The 1Password label index.
     - Masked emails and doc shares.
     - Export JSON and delete (with confirm).
   - Proof drawer (header button on `/app`): `snap.proof`. xAI model and last request id, op run status, leakcheck matches, vault labels, Stripe mode and session, portal TOTP time. FAIL and NOT CONFIGURED in plain red, never hidden.
   - Demo controls panel (collapsible, labelled "Demo control"): simulate each elf, open late signup, reset, approve pending wishes.
   - `/give` donor board: GiftCanvas hero plus anonymized wish cards (age band, area, wish, gift and price) with "Give this gift" → checkout → redirect to Stripe, or a "Stripe not configured" message. `/give/thanks?session_id=` confirms the order. Gifts ship to the pickup site (state it).
3. The no-WebGL fallback and the loading, empty and error states on every screen.
4. Floor rules: tokens only, no eyebrows or tracked caps, no emoji icons (inline SVG, 1.5 px stroke), focus-visible, hover gated, UI transitions ≤ 300 ms with `--ease-out`, about 80 words per screen, body ≥ 16 px.

**Tests.** `npx tsc --noEmit -p .` clean. `npx vite build` succeeds.
**Acceptance.** The whole demo (PLAN §8) can be clicked through with simulate buttons and no console errors.
**Handoff.** A PROGRESS.md "Agent B" block.

## Paste-ready prompt
"You are Agent B (frontend). Read 03_AGENT_FRONTEND.md and execute every task. Own only the files listed. No questions. Finish with typecheck + vite build clean and a PROGRESS.md entry."
