# No Kid Skipped: final plan (v2, awaiting your "go")

One line: five Grok Bot elves find, match, apply, follow up and find second chances for holiday toy programs. 1Password keeps every password, document and personal story out of the elves' hands. Donors can make up any shortfall by buying a child's wish.

Two tracks, built in this order:
- **Track 1, hackathon demo (today, by the 4:30 deadline):** the demo-critical path below, with real sponsor calls.
- **Track 2, launch (tomorrow):** the same codebase, hardened. Accounts, database, notifications, donor payments, privacy center, Spanish, monitoring. §9 lists what code alone cannot finish by tomorrow.

Direction: **Santa's Sorting Workshop** (mockup 2), unless you say otherwise. Its 3D world is the app home and the landing hero. The donor page reuses its gift-box geometry. Mockups 1 and 3 stay in `mockups/` as references.

---

## 1. Corrections before we build (so judges can't catch us)

Your new list asks 1Password for more than its products do. Here is what I'll build instead, so the demo never claims something false.

| Claim in the brief | Reality (from your own earlier research) | What we build instead |
|---|---|---|
| "1Password for Agents fills logins **and forms**" | For Agents fills **logins only**, including the one-time code. | The elf fills logins through For Agents. **Identity fields are filled by the parent** with 1Password autofill, in a "Your turn" pause the elf hands to them. The elf never holds the values. |
| "Documents attached only to the approved program" by the elf | The elf can't read Document items. | The parent sends each document through **item sharing**: one recipient, view-only, expires in 7 days. Our app records only that it was sent: which program, when it expires, and the shared item's name, never its contents. |
| "Secure Note story reused for every 'explain your need' box" | Same limit: the elf can't read the note. | The story stays in a Secure Note. In the "Your turn" pause the parent copies it in with one action from 1Password. The xAI API can shorten it **only if the parent pastes it into our app themselves**, and then we neither store nor log it. |
| Masked Email, Families, Watchtower, Passkeys | Real products, but used in the 1Password apps, not through an API we can call. | Each is a guided step the parent does, recorded in our app. We show proof on screen (screenshots taken during setup) and label it "done in 1Password". Passkeys are the exception: our own sign-in and the mock portal really support them, so 1Password saves real passkeys. |
| SDK and service account reading "field names only" | Real. The JS SDK with a service account scoped to one vault. | The backend lists item titles and field **labels** from the "Holiday Help" vault, never values, to plan each application ("has proof of income: yes"). |
| Grok Bot multi-bot, skills, routines, approvals, 1Password connector | I can't verify these. | Same check as before, at the first gate: the Application Elf signs in through 1Password. If it fails, PROGRESS.md says FAILED and the demo uses the fallback in §7. Nothing is faked. |

---

## 2. Everything the product does (parent journey to purchase)

| # | Screen / flow | Who | What happens | Track |
|---|---|---|---|---|
| 1 | **Landing** `/` | Public | Workshop 3D hero, how it works, privacy promise, "Get help" and "Give a gift" | 1 |
| 2 | **Sign up / sign in** `/auth` | Parent | Passkey first (1Password saves it), email magic link as fallback | 1 (passkey), 2 (email) |
| 3 | **Onboarding wizard** `/start` | Parent | Household facts: ZIP, kids' age bands, income range bracket, transport, language. Consent screen. Then the 1Password checklist: create Identity, Documents, Secure Note "My story" and the Holiday Help vault. The backend confirms each by field label via the service account. | 1 |
| 4 | **Kids and wishlists** `/app/kids` | Parent | Each child gets a nickname (not a legal name), age band, sizes and 3 wishes. Wishes are private until the parent opts in to donors. | 1 |
| 5 | **Workshop home** `/app` | Parent | The 3D machine is the dashboard: programs ride the belt, the xAI press stamps them, the gate sorts them. The 5 elves show live status. Today's 2-sentence summary from xAI. | 1 |
| 6 | **Program drawer** | Parent | Facts, quoted rules, distance and transit, Match verdict with its reason, disclosure preview | 1 |
| 7 | **Approvals inbox** `/app/approvals` | Parent | Mirrors every elf request (sign in, submit, send document) and records the outcome. The real approvals happen on the parent's phone in 1Password and Grok Bot. | 1 |
| 8 | **Applications board** `/app/applications` | Parent | Applied, accepted, waitlisted and pickup lanes. Required documents. Reminders. | 1 |
| 9 | **Second chance** `/app/second-chance` | Parent | Waitlists joined, late distributions, Three Kings Day (Jan 6) drives, and the "share wishes with donors" switch | 1 |
| 10 | **Privacy center** `/app/privacy` | Parent | What each elf remembers (shared memory viewer), what 1Password holds (labels only), the masked email for each program, trusted helpers, export my data, delete my data | 1 (viewer), 2 (export/delete) |
| 11 | **Trusted helper** `/app/helpers` | Parent and helper | Guide to the Families "Holiday Help" vault, plus a read-only helper invite to our app | 2 |
| 12 | **Donor wish board** `/give` | Public | Anonymized wishes: age band, area, the wish, no names. xAI strips personal details and a human admin approves each wish before it goes live. | 1 |
| 13 | **Buy a gift** `/give/:wishId` | Donor or parent | Stripe Checkout for a curated gift (test mode in the demo, live at launch). It ships to the partner pickup site, never a family address. Parents can buy the same gifts for themselves. | 1 (test), 2 (live) |
| 14 | **Receipts** `/give/thanks` | Donor | Receipt, then a "fulfilled" update when it reaches the pickup site | 1 |
| 15 | **Partner portal** `/partners` | Program coordinators | List a drive in a structured form (so the elves read it reliably), see applications, receive shared-document links | 2 |
| 16 | **Mock Bayview portal** `/portal` | Demo only | Login with a real TOTP check, a passkey option and an application form. Labelled "Demo site". | 1 |
| 17 | **Admin** `/admin` | Staff | Demo controls, wish moderation, program verification queue | 1 (demo), 2 (moderation) |
| 18 | **Proof drawer** | Judges | The latest raw xAI response id, `op run` masked output, leak grep = 0, Stripe test session id, list of SDK field labels | 1 |

**Purchase rule:** no elf ever buys anything or sees card details. Every purchase is a human on Stripe's hosted checkout.

---

## 3. The five elves (Grok Bot group chat "Holiday Help Desk")

Each elf has a skill, a scoped token for our API (backup path), and its own place in the 3D workshop.

| Elf | Workshop object | Skill (paste-ready prompt in the work order) | Routine | Writes to our API | Never |
|---|---|---|---|---|---|
| **Scout** | Intake chute | `/extract-program-facts`: reads 211, Toys for Tots, Angel Tree, churches, fire departments, school districts and community posts. Returns JSON with a quote for every rule. | Daily (every 30 min during the demo) | `POST /api/elf/scout/records` | Guess open status or eligibility |
| **Match** | Sorting gate | `/match-family`: compares the non-sensitive profile (kids, age bands, ZIP, income bracket) with each rule. Verdict: eligible, possibly, not eligible or needs a check, with the quote. | After each Scout run | `POST /api/elf/match/verdicts` | Invent or stretch eligibility |
| **Application** | Typewriter desk + safe | `/prepare-application`: signs in through 1Password for Agents, fills only safe fields, hands identity fields to the parent, waits for Grok approval, then submits. | On demand | `POST /api/elf/application/events` | Submit without parent review, or see a password |
| **Follow-up** | Crane over the bins | `/check-for-changes` + `/daily-text`: tracks acceptances, waitlists, pickup times and documents needed. Sends a daily 2-sentence update. | Daily 8 AM (30 min in the demo) | `POST /api/elf/followup/updates` | Message about anything unchanged |
| **Second-Chance** | Gift bench by the window | `/second-chance`: joins waitlists, finds late and Jan 6 drives, drafts anonymized wish cards for donors (the parent opts in first). | Daily from Dec 20 | `POST /api/elf/second-chance/leads` | Publish a wish without parent opt-in and admin approval |

**Shared memory** holds only `GET /api/elf/profile` facts, for example "2 kids, ages 4–6 and 9–11, ZIP 94103, transit only, evening pickup, applied to 4, accepted by 2." It never holds documents, IDs, income proof, passwords or the story. The Privacy center shows exactly what memory holds.

**Hand-offs:** Scout → Match → Application → Follow-up, and Second-Chance picks up any "full" or "closed" result. The group chat is visible on stage. Our app mirrors it from API events into the "elf chat" feed (Magic UI Animated List).

**Security note for the stage:** the bots share one computer, so they aren't security boundaries. Security comes from 1Password approvals, plus our per-elf tokens: each one can only add records to its own endpoint.

---

## 4. Every 1Password product, and its honest role

| Product | Use | Mechanism | Proof in UI | Track |
|---|---|---|---|---|
| **1Password for Agents** | Application Elf signs in to portals. Scout signs in to our elf inbox. | Grok Bot connector; the parent approves on their phone | Workshop safe sequence + approval log | 1 [REQUIRED] |
| **Login + TOTP** | Mock portal checks a real one-time code | otplib on the server; the secret only in the Environment and the vault | Portal log: "TOTP valid, filled by 1Password" | 1 |
| **Passkeys** | Our parent sign-in and the mock portal | WebAuthn (@simplewebauthn); 1Password saves the passkey | Auth page shows the passkey credential id | 1 |
| **Identity items** | Identity fields on forms | **Parent** autofills in the "Your turn" pause | The pause screen names the fields needed | 1 |
| **Document items** | Proof of address and income, enrollment letter (all synthetic) | Item sharing: one recipient, 7 days, view-only | Shared-documents log (program, expiry) | 1 |
| **Secure Notes** | "My story, written once" | The parent copies it in during the pause | Field labelled "from your 1Password story" | 1 |
| **Masked Email (Fastmail)** | One address per program | Created in 1Password; the parent records the address in our app | Each program shows its masked address | 1 if a Fastmail account exists, else 2 |
| **Item sharing** | Documents and the coordinator hand-off | Done by hand in the 1Password app | Live on stage | 1 |
| **1Password Families** | "Holiday Help" shared vault for a trusted helper | Set up in 1Password; our helper invite is read-only | Helpers page | 2 (mentioned in the demo) |
| **Watchtower** | Check new portal accounts for weak, reused or breached passwords | Run in the 1Password app | Setup checklist, with a screenshot as evidence | 1 (checklist) |
| **Environments + `op run`** | All app secrets | `op run --env-file=.env.op -- npm start` | Masked-output sample in the proof drawer | 1 [REQUIRED] |
| **SDK + service account** | Read item titles and field labels from one vault, to plan applications | `@1password/sdk`, read-only on the Holiday Help vault | Onboarding checklist ticks; field labels in the proof drawer | 1 |
| **CLI leak check** | No secrets in the repo | `npm run leakcheck` (grep for key prefixes) | "0 matches" in the proof drawer | 1 |

---

## 5. xAI and Grok

| Product | Use |
|---|---|
| **Grok Bot** | 5 elves: skills, routines, approvals, shared memory, group chat, phone app |
| **xAI API** (model id confirmed via `GET /v1/models`) | 1) Check each record: are fields present and every rule quoted? 2) Explain each Match verdict in plain language, after a deterministic rule check. 3) The parent's daily summary. 4) **Strip personal details from wishes** before the donor board. 5) Spanish translation of summaries and wish cards. |
| **Grok Build** | Writes app code under our AGENTS.md rules (no secrets in code) |
| **Grok Imagine** (if your account has it) | Elf avatars and the YouTube title card |

Every xAI call: 20 s timeout, 1 retry, the last good result cached and labelled "cached". The request id is shown in the proof drawer. Test budget: about 200 calls.

---

## 6. Architecture and contracts

- **Stack:** Vite + React + TS (R3F + Drei, GSAP + Lenis, motion, base-ui, Sonner, zustand, thinking-orbs, Magic UI Animated List). Server: Hono on Node. Database: Drizzle + libSQL (a local file today, Turso at launch, same code).
- **Hosting:** today, one server under `op run` with a Cloudflare tunnel, because Grok Bot's cloud browser can't reach localhost. Tomorrow, Render or Fly with secrets synced from the 1Password Environment.
- **Tables:** `parents`, `passkeys`, `households`, `children`, `wishes`, `programs`, `program_records`, `match_verdicts`, `applications`, `approvals`, `doc_shares`, `masked_emails`, `vault_index` (labels only), `reminders`, `waitlists`, `leads`, `public_wishes`, `orders`, `helpers`, `events`.
- **Where data lives:**

| Data | Where |
|---|---|
| Passwords, TOTP, documents, IDs, story, full identity | **1Password only** |
| Non-sensitive household facts, nicknames, age bands, wishes | Our database |
| Card data | **Stripe only** |
| Elf memory | The profile endpoint only |

- **Events (SSE `/api/events`):**
  - Elf flow: `record.added`, `record.checked`, `match.verdict`, `approval.requested`, `approval.resolved`.
  - Applications: `application.submitted`, `followup.changed`, `lead.added`.
  - Donors: `wish.published`, `order.paid`.
  - Demo: `admin.opened`.
- **Scene wiring:** the 3D scene reacts only to these events. An elf that did nothing stays idle.
- **Elf tokens:** `ELF_TOKEN_SCOUT`, `ELF_TOKEN_MATCH`, `ELF_TOKEN_APPLICATION`, `ELF_TOKEN_FOLLOWUP` and `ELF_TOKEN_SECONDCHANCE`. Each works only on its own POST endpoint plus `GET /api/elf/profile`.

---

## 7. Agents (parallel, disjoint files) and order of work

| Agent | Owns | Delivers |
|---|---|---|
| A: 3D | `src/scene/**` | Workshop in R3F, 5 elf stations, event-driven states, gift-box donor scene, reduced motion |
| B1: Parent app | `src/app/**` | Onboarding, kids, home, drawers, approvals, applications, second chance, privacy |
| B2: Public | `src/public/**` | Landing, auth UI, donor board, checkout pages, partner page |
| C: Backend | `server/core/**`, `db/**` | Hono, Drizzle schema, auth with passkeys, SSE, elf API with tokens, mock portal with TOTP and passkey, admin |
| D1: 1Password | `server/onepassword/**`, `docs/1password/**` | SDK service-account reader, `op run` scripts, leak check, the parent's setup checklists |
| D2: xAI + Grok Bot | `server/xai/**`, `grok/**` | xAI client and 5 jobs, model check, 5 skill prompts, routine setups, the elf token guide |
| D3: Payments + notify | `server/stripe/**`, `server/notify/**` | Stripe Checkout and webhook (test), email via Resend, reminder jobs |
| E: QA | `tests/**` | Playwright: every flow, screenshots, console and network, FPS, PASS / FAIL / NOT TESTED |

People's tasks: I can't sign in to accounts or hold secrets, so your team does these, and I'll write exact click lists for them.
- Grok Bot: the 5 bots, skills, routines and connector.
- 1Password: the vault items, sharing, Masked Email, Families and Watchtower.
- The phone approvals.

**Order:**
1. Contracts + scaffold.
2. **Gate:** Application Elf signs in to the tunnel-hosted portal through 1Password. Screen-record it.
3. Scout → Match → xAI check → Workshop states.
4. Approvals + "Your turn" pause + document share.
5. Follow-up + Second-Chance + donor board + Stripe test checkout.
6. QA + rehearsal.
7. Track 2 hardening.

Labels: [DEMO CRITICAL] gate, workshop states, approvals, `op run` · [REQUIRED SPONSOR] For Agents, xAI calls, Grok Bot run · [POLISH] donor gift-box scene, Spanish · [CUT if late] partner portal, helper invites.

---

## 8. Demo (2 minutes 30)

| Time | Beat |
|---|---|
| 0:00 | Workshop reveal: "Five elves. Zero passwords seen." |
| 0:15 | Scout's records drop in. The xAI press stamps them, and Hilltop shows its conflict quote. |
| 0:35 | Match sorts them into bins with plain reasons. |
| 0:50 | Application Elf: 1Password approval on the phone, login and TOTP fill, the safe stays shut. Then "Your turn": the parent autofills Identity and pastes the story from 1Password. Grok approval, then submit. |
| 1:25 | The parent shares a document through an expiring link. |
| 1:35 | Demo switch: Bayview Late Signup opens. Follow-up's routine (or a manual trigger, said out loud) texts the phone. |
| 1:50 | Second-Chance: a wish goes to the donor board, anonymized by xAI. A donor buys it with a Stripe test card and it ships to the pickup site. |
| 2:15 | Proof drawer: xAI request id, `op run` masking, leak grep 0, SDK labels only, Stripe session id. |

Reset with `npm run demo:reset`. Backup recordings of the gate and one clean run.

---

## 9. Launch tomorrow: what code can't finish

| Item | Why | Plan |
|---|---|---|
| SMS texts | US carriers require A2P 10DLC or toll-free verification, which takes days | Launch with email (Resend) and Grok Bot phone messages. Add SMS once verified. |
| Live payments | Stripe account activation, plus nonprofit and tax status for donations | Test mode until your Stripe account is live. Gifts are sold at cost to the pickup site. |
| Real program data | Scout's accuracy on real pages must be checked by a human | Admin verification queue. A program goes live only after one human check. |
| Families need 1Password and Grok Bot | Not every family has these subscriptions | Without them the app still works: manual apply links and a helper-assisted mode. Accounts sponsored by partners are an open question for you to decide. |
| Children's data and privacy law | We collect from parents, not children, and keep data minimal | Privacy policy and terms (needs a lawyer's review), delete and export, no child legal names, opt-in only for donor wishes |
| Scraping | Site terms | Scout reads only official public pages and respects robots.txt. Partners list drives directly. |

---

## 10. Credentials: what I need, and how to give it to me

**Do not paste any key, token or password into this chat.** Put each one in the 1Password Environment `no-kid-skipped`. I run the app with `op run`, so values never appear in code, logs or this conversation. 1Password asks you to approve on your device the first time.

| Variable | Where to get it | Needed for |
|---|---|---|
| `XAI_API_KEY` | console.x.ai | xAI API (required) |
| `OP_SERVICE_ACCOUNT_TOKEN` | 1Password → Developer → Service accounts, **read-only on the "Holiday Help" vault** | SDK label reader |
| `PORTAL_TOTP_SECRET` | The one-time code you add to the mock portal's Login item (I generate a test secret; you save it in the item) | Mock portal |
| `ELF_TOKEN_*` (5) | I generate these and you save them in the Environment | Elf API backup path |
| `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe dashboard, **test mode** keys | Donor and gift checkout |
| `RESEND_API_KEY` (optional today) | resend.com | Email reminders, magic links |
| `MAPBOX_TOKEN` (optional) | mapbox.com | Distance and transit time |
| `SESSION_SECRET` | I generate it | Auth cookies |

You keep, and never send me:
- Your Grok Bot login.
- Your 1Password account password.
- Your Fastmail account.
- Any real family documents. The demo uses synthetic ones only.

On your machine: the 1Password desktop app (8.12.42 or later) with CLI integration on, `op` CLI 2.41 or later, and Node 22. `cloudflared` is installed by the scaffold script.

---

## 11. What I do when you say go (no more questions)
1. Write the work orders from your Hackathon_v2 spec: `00_MASTER_PLAN.md`, `01_SHARED_CONTRACTS.md`, the agent files for A, B1, B2, C, D1, D2, D3 and E, `README.md`, `PROGRESS.md`, `DECISIONS.md` and `UI_SPEC.md`. Plus `grok/skills/*.md` (5 paste-ready elf skills) and `docs/1password/setup.md` (click lists).
2. Scaffold the repo, then run the agents in parallel on disjoint files.
3. Wire real xAI and Stripe test calls once the Environment exists, and show their proof in the UI.
4. Run Playwright QA plus the jury, taste and Vercel reviews. Fix the top 3 defects and report PASS / FAIL / NOT TESTED with screenshots.

---

## Appendix: mockup QA (already done)
All 3 mockups passed in headless Chrome at 1280×800: 55–61 fps, clean console.

Fixed:
- Blotches on the globe glass.
- The workshop floor ending mid-screen.
- The elf panel covering text.
- Flat light beams.
- A Sleigh Route headline wrapping to 4 lines.

Known, not fixed:
- Some hard-coded hex colours in the scene scripts.
- Workshop layout under 900 px.
- The Sleigh Route map edge.
