# Grok Bot setup: "Holiday Help Desk" (Person A, about 25 min)

Prereqs:
- Grok Bot desktop and phone apps, signed in to the demo account.
- The app's public URL (`npm run tunnel` prints `https://<name>.trycloudflare.com`). Grok Bot's browser runs in the cloud and can't reach localhost. Replace `<PUBLIC_URL>` in every skill with it.

1. **Connect 1Password.** Grok Bot → Connect apps → Password Managers → 1Password → Connect. Use the 1Password account that holds the "Holiday Help" vault.
2. **Create 5 bots.** Scout Elf, Match Elf, Application Elf, Follow-up Elf, Second-Chance Elf. Optional avatars from Grok Imagine.
3. **Create the group chat** "Holiday Help Desk" and add all five bots and the parent.
4. **Shared memory.** Open `<PUBLIC_URL>/app/privacy`, copy the "What the elves remember" text, and save it as shared memory. Nothing else goes in.
5. **Save the skills.** Type `/` in the desktop app and create these, each with `grok/skills/_common.md` pasted first:

   | Skill | Bot | File |
   |---|---|---|
   | `/extract-program-facts` | Scout | `grok/skills/scout.md` |
   | `/match-family` | Match | `grok/skills/match.md` |
   | `/prepare-application` | Application | `grok/skills/application.md` |
   | `/check-for-changes` | Follow-up | `grok/skills/followup.md` |
   | `/second-chance` | Second-Chance | `grok/skills/secondchance.md` |

6. **Routines.**
   - Scout: daily 7:00 AM (demo: every 30 min).
   - Follow-up: daily 8:00 AM (demo: every 30 min).
   - Second-Chance: daily from Dec 20.
7. **Approvals.** Turn on "ask before submitting forms" for the Application Elf, so the Grok Bot approval appears on the parent's phone.
8. **Backup tokens** (only if signing in to `/inbox` fails): each elf's `ELF_TOKEN_*` is in the 1Password Environment `no-kid-skipped`. Give each bot only its own token.

## Gate test (do this first, then screen-record it)
1. Application Elf: "Open `<PUBLIC_URL>/portal/login` and sign in with 1Password."
2. The approval appears on the parent's phone. 1Password fills the username, password and one-time code. The portal shows "Signed in".
3. In the app, the Proof drawer shows the portal TOTP time.

If step 2 doesn't happen, write FAILED in PROGRESS.md with what you saw. The demo then uses the app's "Simulate" buttons, which the UI labels as simulated.

## Honest line for the stage
"The five elves split the work. They are not security boundaries, because they share one computer. Security comes from 1Password: the elves never hold a password, and every sign-in and submission needs the parent's approval."
