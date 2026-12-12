# UI_SPEC

**Scene.** Santa's Sorting Workshop: a wood-plank floor, a window with 3D snow, the intake chute (Scout), the xAI checker press, the sorting gate + 4 bins (Match), the typewriter desk + Bayview mailbox (Application), the 1Password safe + pneumatic tube, the crane lamp (Follow-up), the gift bench (Second-Chance) and the parent's locked drawer. Every object is bound to live state through `useWorld`.

**Palette and type.** Tokens in `src/styles/tokens.css`: paper, kraft, wood, ink, ribbon red, holly, steel-green, brass. Bricolage Grotesque (display), Public Sans (body), JetBrains Mono (data/JSON only).

**Motion.**
- The opening move pulls back from the window snow over about 3 s.
- Scroll steps ease the camera (damped).
- Stamp, sort, envelope and jar are one-shot cues.
- UI ≤ 300 ms with `--ease-out`.
- Reduced motion: no camera flights, frozen snow, Lenis off.

**References and sources.**

| Source | Licence | Purpose | Fallback |
|---|---|---|---|
| Three.js, React Three Fiber, Drei | MIT | Scene | Static plate content |
| GSAP + ScrollTrigger | GSAP standard licence, free | Scroll steps | Native scroll |
| Lenis | MIT | Smooth scroll | Native scroll |
| thinking-orbs | MIT, Jakub Antalik | Elf status orbs | Text state |
| Magic UI Animated List | MIT | Pattern only, rebuilt with motion, for the elf chat feed | Plain list |
| Sonner | MIT | Toasts | None |

All geometry is procedural, so no model or texture licences apply.

**Skills applied.**
- Hallmark floor: tokens, no eyebrows, no emoji icons, focus-visible.
- Impeccable craft floor.
- Emil Kowalski's animation rules.
- Vercel web interface guidelines.
- Awwwards WebGL performance rules.
- jury and taste critique in QA.

**QA issues.** See PROGRESS.md.
