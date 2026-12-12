# 02 Agent A: 3D workshop scene

**Mission.** Port the Santa's Sorting Workshop mockup into a React component whose every object reflects live state from `useWorld`. An elf that did nothing stays idle.

**Read first.**
- `01_SHARED_CONTRACTS.md` (Scene contract).
- `shared/types.ts` and `src/state/world.ts`.
- `../mockups/02-sorting-workshop/index.html`: geometry, palette, opening camera, stamp, sorting gate, safe, envelope, bell jar, crane.
- `../mockups/BRIEF.md`.

**Dependencies.** three, @react-three/fiber, @react-three/drei (installed). Nothing new.

**Owned files.** `src/scene/**` only.
**Do not touch.** Everything else. Need a store or contract change? Write it in PROGRESS.md.

**Tasks.**
1. Write `src/scene/WorkshopCanvas.tsx` (default export, `{mode:'landing'|'app'}`).
   - Use R3F `<Canvas>` (dpr [1,2], shadows, a single directional light) for the loop.
   - Port the mockup's procedural builders as plain three.js functions in `src/scene/build/*.ts`, mounted with `<primitive>`. Fastest faithful port. No external models or textures.
2. Stations: Scout intake chute; Match sorting gate + 4 bins (Eligible / Possibly / Not eligible-Closed / Not open yet); xAI checker press; Application Elf typewriter desk + Bayview mailbox; 1Password safe + pneumatic tube; Follow-up crane with lamp over the bins; Second-Chance gift bench by the window; the parent's locked drawer (withheld data). Five elf figures with distinct hats/colours.
3. State mapping, one gift box per `snap.programs` entry, in order:
   - Box with a paper tag (CanvasTexture text) shows its name.
   - `checks[id]` arrives (`stamp` cue): the press slams and the stamp decal is green CHECKED or red MISSING QUOTE.
   - `verdicts[id]` (`sort` cue): the box rides to its bin. Possibly = red ribbon knot. Closed = greyed, ribbon falls. `not_open_yet` = under a bell jar; `late-open` cue lifts the jar and the box rides to Eligible.
   - `approvals` with kind sign_in pending: the safe light turns amber. `envelope` cue: the dial spins and a sealed envelope travels the tube to the Application Elf. Float a label "Password hidden from elf". The safe never opens.
   - `applications` submitted (`submit` cue): a sheet slides into the mailbox and the flag goes up. pickup_scheduled: a shipping label lands on the box.
   - `elves[id].state`: idle = still; searching/working = animated loop; waiting = elf faces the camera with a small lantern; watching = crane lamp sweeps.
   - `leads` count: wrapped parcels appear on the Second-Chance bench.
   - `wish-box` cue: a gift box is wrapped on the bench.
   - `shake` cue: dust and snow burst.
4. Interaction:
   - Raycast hover: lift 0.08 plus cursor pointer.
   - Click → `setFocus(...)` per the contract.
   - Keyboard: the DOM owns keyboard access. You expose `data-scene-ready` on the canvas wrapper once built.
5. Camera:
   - Opening move: window snow pulls back to the full machine over about 3 s. Skipped when `reducedMotion` is set.
   - Per-`step` framing (hero, find, check, match, disclose, approve, watch, second, pickup): ease toward the target each frame (damped lerp), so scroll scrubbing feels smooth.
   - `focus` on a program pushes the camera toward that box.
6. Background: the window with 3D snow outside, light shafts and dust motes. Snow and dust freeze under reduced motion.
7. `landing` mode with `snap == null`: run a built-in demo loop (boxes flow through the machine every 6 s).
8. `src/scene/GiftCanvas.tsx`: a small scene of wrapped gift boxes on the bench, one per wish. Adopted ones get a gold tag and gently rotate. Hover lifts.
9. Performance: pause the loop when `document.hidden`. Instanced planks. At least 55 fps at 1280×800 in headless Chrome.

**Contracts.** `useWorld` read-only, except `setFocus`. Consume cues with `takeCues()` inside `useFrame`.
**Tests.** `npx tsc --noEmit -p .` passes for your files. Lead runs Playwright screenshots.
**Acceptance.** Every state in task 3 is visible. Clicking a box opens the drawer (B wires the drawer off `focus`). No console errors. Reduced motion is static and readable.
**Handoff.** Add a short "Agent A" block to PROGRESS.md: what's done, anything stubbed, the exported props.

## Paste-ready prompt
"You are Agent A (3D). Read 02_AGENT_3D_UI.md and execute every task. Own only src/scene/**. No questions. Finish with typecheck clean and a PROGRESS.md entry."
