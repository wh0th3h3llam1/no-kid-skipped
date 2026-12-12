# 01 Shared contracts (read before touching anything)

Source of truth for types: `shared/types.ts`. Store: `src/state/world.ts`. Browser API client: `src/state/api.ts`. Event bus: `server/core/bus.ts`. Sponsor interfaces: `server/{xai,onepassword,stripe,notify}/index.ts`. All owned by the lead. If you need a change, write it under "Contract requests" in PROGRESS.md and code against the current version.

## Runtime
- `npm run dev`: API on :8787 (tsx watch `server/index.ts`) + Vite on :5173 (proxies `/api`, `/portal`, `/inbox`).
- Demo and tunnel: `npm run build && npm run start:op`, then `npm run tunnel`. One port (8787) serves API + built SPA + portal + inbox.
- DB: `node:sqlite` file `data/nks.db` (built into Node 22, no native deps). Agent C owns schema and repo.

## HTTP routes (agent C implements all routes; sponsor logic is called from `server/<sponsor>/index.ts`)

Parent app (cookie session `nks_sid`; if absent, the server attaches the single demo household so the demo never blocks on auth)
| Method | Path | Body → Response |
|---|---|---|
| GET | /api/snapshot | → `Snapshot` |
| GET | /api/events | SSE, `data: WorldEvent` JSON; `: ping` every 15 s |
| PUT | /api/household | `Partial<Household>` → `Household` (sets `onboarded`, `consentAt`) |
| POST/PUT/DELETE | /api/children[/:id] | `Child` CRUD |
| POST | /api/applications | `{programId}` → creates Application `draft`, Application Elf status `working` |
| POST | /api/applications/:id/your-turn-done | parent finished 1Password autofill of identity fields → `waiting_approval` + approval `submit` (via grok) |
| POST | /api/approvals/:id/resolve | `{decision}` → mirrors the real approval; sign_in approved → app `signed_in`, submit approved → `submitted` |
| POST | /api/doc-shares | `{programId,itemName,recipientNote,expiresAt}` → DocShare (records metadata only) |
| PUT | /api/masked-emails | `{programId,address}` |
| POST | /api/wishes/publish | `{childId,wishIndex}` → xAI `anonymizeWish` → `PublicWish` `pending_review` |
| POST | /api/summary/refresh | xAI `dailySummary` → emits `summary.updated` |
| GET | /api/proof | `Proof` |
| GET | /api/privacy/export | all of the household's rows as JSON |
| POST | /api/privacy/delete | wipes household rows, emits `reset` |
| GET | /api/public/wishes | live/adopted wishes only |
| GET | /api/gifts | curated `Gift[]` |
| POST | /api/checkout | `{giftId,wishId?,buyer}` → `{url,sessionId,mode,orderId}` (Stripe hosted checkout) |
| GET | /api/checkout/confirm?session_id= | → `{status}`; marks order paid, wish `adopted` |
| POST | /api/stripe/webhook | raw body, `stripe-signature` |
| POST | /api/auth/passkey/register/options, /register/verify, /login/options, /login/verify | WebAuthn [POLISH] |

Elf API (Grok Bot backup path to signing in to `/inbox`): `Authorization: Bearer <ELF_TOKEN_SCOUT|MATCH|APPLICATION|FOLLOWUP|SECONDCHANCE>`; each token works only on its own route + profile + status.
| Method | Path | Body |
|---|---|---|
| GET | /api/elf/profile | → `ElfProfile` (shared memory source, non-sensitive only) |
| POST | /api/elf/status | `{state,line}` → emits `elf.status` for the token's elf |
| POST | /api/elf/scout/records | `{records: ProgramRecord[]}` → store, `record.added`, then xAI `checkRecord` → `record.checked`, then rules match → `match.verdict` |
| POST | /api/elf/match/verdicts | `{verdicts: MatchVerdict[]}` (Match Elf's own verdicts; server re-checks against rules, disagreements flagged `needs_check`) |
| POST | /api/elf/application/events | `{programId, event:'sign_in_requested'|'signed_in'|'fields_filled'|'submitted', note}` → approvals + application updates |
| POST | /api/elf/followup/updates | `{programId,status,pickup?,note}` → application update + `notifyParent` |
| POST | /api/elf/secondchance/leads | `{leads: Lead[]}` |

Demo controls (UI labels them "Demo control"; simulated events carry `simulated: true` and the UI shows a "Simulated" tag)
| POST | /api/admin/late | `{open}` → `bayview-late` status flips to `open`, emits `admin.late`, then Follow-up update + notify |
| POST | /api/admin/reset | re-seed demo household, emit `reset` |
| POST | /api/admin/simulate/:elf | plays that elf's next step with fixture data from `data/fixtures.ts` |
| POST | /api/admin/wishes/:id/approve | moderation → `live` |

Mock Bayview portal `/portal/*` (Demo site, plain civic look, server-rendered HTML): `GET/POST /portal/login` (username + password from `PORTAL_USER`/`PORTAL_PASSWORD`), `GET/POST /portal/otp` (TOTP via otplib with `PORTAL_TOTP_SECRET`), `GET/POST /portal/apply` (ZIP, household size, age bands; identity fields marked "parent provides"), `GET /portal/status`. Each step emits application events + proof updates.
Elf inbox `/inbox/*`: `GET/POST /inbox/login` (`INBOX_USER`/`INBOX_PASSWORD`, saved as a Login item in 1Password for the Scout Elf), `GET/POST /inbox/submit` (elf picker + JSON textarea → same handler as the elf API).

## Demo data (seeded by C in `data/fixtures.ts`)
Household: ZIP 94103, age bands 4-6 and 9-11, income `25_50k`, transit, evening, en. Children: "Little bear" (4-6, wishes: "a wooden train set", "a red scarf", "picture books"), "Comet" (9-11, wishes: "a beginner telescope", "soccer cleats size 4", "art markers").
Programs (posted by Scout simulation or real Grok Bot): `bayview` open/eligible (deadline Dec 16, pickup Dec 19 5-7 PM, Bayview Rec Center, T line, docs: photo ID + proof of address, demo:true, url `/portal/login`), `harbor` closed (closed Dec 5), `hilltop` open but duplicate rule "Families registered with another toy program this season are not eligible." → possibly_eligible/conflict, `bayview-late` not_open_yet until admin late, quote missing → check fails until it opens.
Gifts: 6 curated gifts $12-$35 matching the wishes. Leads: Three Kings Day drive Jan 6 (Mission), late distribution Dec 23 (Excelsior), waitlist Harbor.

## Scene contract (agent A ↔ agent B)
- `src/scene/WorkshopCanvas.tsx`: `export default function WorkshopCanvas(props: { mode: 'landing' | 'app' })`. Full-viewport fixed canvas behind DOM. Reads `useWorld` (`snap`, `step`, `focus`, `reducedMotion`, `takeCues()` each frame). Clicking a box calls `setFocus({kind:'program', id})`; an elf → `{kind:'elf'}`; safe → `{kind:'vault'}`; drawer → `{kind:'drawer'}`. In `landing` mode with no snapshot it uses built-in demo content.
- `src/scene/GiftCanvas.tsx`: `export default function GiftCanvas(props: { wishCount: number; adoptedIds: string[] })` for `/give`.
- UI sets `step` from scroll (GSAP ScrollTrigger on sections with `data-step="find"` etc.) and owns Lenis. The scene never scrolls the page.
- Both lazy-load (`React.lazy`) so the DOM renders first; no-WebGL → UI shows a static fallback.

## File ownership (disjoint)
| Owner | Files |
|---|---|
| Lead | `shared/**`, `src/state/**`, `src/styles/tokens.css`, `server/index.ts`, `server/env.ts`, `server/core/bus.ts`, root config, root MD docs |
| A 3D | `src/scene/**` |
| B Frontend | `index.html`, `src/main.tsx`, `src/app/**`, `src/public/**`, `src/ui/**`, `src/styles/app.css` |
| C Backend | `server/core/**` except bus.ts, `server/portal/**`, `server/inbox/**`, `data/**` |
| D Sponsors | `server/xai/**`, `server/onepassword/**`, `server/stripe/**`, `server/notify/**`, `scripts/**`, `grok/**`, `docs/**`, `.env.op.example` |
| E QA | `tests/**` |

## Merge rules
No edits outside your files. No new dependencies without a line in PROGRESS.md (ask the lead). `npm run typecheck` must pass for your files. Never print, log or commit a secret. Mocks/demo/simulated are labelled in the UI.
