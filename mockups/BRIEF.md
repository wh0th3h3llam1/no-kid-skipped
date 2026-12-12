# No Kid Skipped: shared mockup brief (all 3 directions)

Product: a parent's command post for holiday toy programs. Three Grok Bot "elves" find programs,
fill applications and watch for openings; 1Password keeps every password and document out of the
bots' hands; the xAI API checks the elves' work. Every mockup must SHOW this flow inside a real
Three.js world, not describe it.

## Demo data (synthetic, label it "Demo data" on screen)

Family: ZIP 94103, household of 3, kids in age bands 4–6 and 9–11, transit only, prefers evening pickup.

| id | Program | Status | Detail |
|---|---|---|---|
| bayview | Bayview Holiday Toy Portal | open, eligible | Deadline Dec 16. Pickup Dec 19, 5–7 PM, Bayview Rec Center (T line). Bring photo ID + proof of address. |
| harbor | Harbor Lights Toy Giveaway | closed | Registration closed Dec 5. |
| hilltop | Hilltop Family Gift Program | conflict | Rule quote: "Families registered with another toy program this season are not eligible." Family already applied to Bayview. |
| bayview-b | Bayview Late Signup | not open yet | Opens when the admin switch flips (Watch Elf detects it). Evening pickup, transit-friendly. |

Elves (each shows a live state; never emoji icons):
- Scout Elf: reads official pages, returns facts with quoted rules. State: searching.
- Helper Elf: signs in through 1Password, fills only ZIP / household size / age bands, waits for parent approval. State: working → waiting for approval.
- Watch Elf: routine every 30 min, reports only changes. State: watching.

1Password vault (never opens for the bots): Bayview portal login + one-time code, Proof of address (synthetic), Report card (synthetic). Secure share: 1 recipient, expires in 7 days.

Disclosure preview: Shared = ZIP 94103, household 3, age bands 4–6 and 9–11. Withheld = names, birthdates, documents, ID numbers, family story. Bring to pickup = photo ID, proof of address.

Timeline: Found → Checked by xAI → Parent approved → Submitted → Received (demo) → Pickup Dec 19, 5–7 PM.

## Required on every mockup
1. Opening 3 seconds: a cinematic camera move into the 3D world, then the hero text (headline ≤ 7 words, one sentence ≤ 12 words, 1–2 actions), all visible at 1280×800.
2. The 4 programs are 3D OBJECTS whose look encodes status (open / closed / conflict / not yet). Hover = highlight + label; click = camera flies to it and a detail panel opens with the facts above.
3. The 3 elves exist in the scene and visibly act (move, scan, carry).
4. The vault is a 3D object that stays locked; "Approve sign-in" plays a key/unlock moment where the bot receives a filled login but never the secret (show "password hidden from elf").
5. A working demo control "Open Bayview Late Signup" (label it Demo control) changes the 3D state live and triggers the Watch Elf alert toast.
6. Scroll story (Lenis + GSAP ScrollTrigger) moves the camera through: find → check → disclose → approve → watch → pickup. Each step's DOM content sits over or beside the scene.
7. Snow: real 3D snowfall (instanced/points with depth and wind), driven by the scene, not a CSS overlay.
8. Reduced motion: no camera flights or auto-orbit, snow static or off, content fully readable. A visible "Reduce motion" toggle too.
9. No-WebGL fallback: the DOM content still reads complete.

## Floor (from Hallmark, Impeccable, Emil Kowalski, Vercel guidelines)
- All colours and fonts via `:root` tokens. No `transition: all`. Animate transform/opacity (and clip-path) only in DOM.
- `overflow-x: clip` on html and body. `:focus-visible` on every control, instant.
- No eyebrow/kicker labels, no tracked all-caps labels, no middle-dot meta strings, no emoji icons, no purple/blue gradients, no neon glow halos, no glassmorphism-as-decoration, no card-in-card, no identical icon-card grids, no gradient text, no invented metrics or testimonials.
- Easing tokens: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`. UI transitions ≤ 300 ms; never ease-in; never scale(0) (start 0.95 + opacity 0). Hover motion gated by `(hover: hover) and (pointer: fine)`.
- About 80 words per screen. Body ≥ 16 px. Contrast ≥ 4.5:1 over the scene (use a solid or scrimmed text plate, not glass).
- Icons: inline authored SVG, one stroke weight.
- Christmas is a material, not clip art: snow, pine, ribbon, wax, brass, felt, paper, candlelight. Readable, extreme, not cheesy.

## Tech (one static HTML file per mockup, no build step)
```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/lenis@1/dist/lenis.css">
<script src="https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/ScrollTrigger.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/lenis@1/dist/lenis.min.js"></script>
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"}}</script>
```
- Lenis driven by the GSAP ticker (`autoRaf: false`, `lenis.on('scroll', ScrollTrigger.update)`, `gsap.ticker.add(t => lenis.raf(t*1000))`, `gsap.ticker.lagSmoothing(0)`).
- Procedural geometry only (no external models/textures → no licence risk). Raycaster for hover/click. DPR capped at 2. Pause rendering when tab hidden. Shadows: one directional light max.
- Fonts from Google Fonts (named per direction). Fixed canvas behind scrolling DOM sections.
