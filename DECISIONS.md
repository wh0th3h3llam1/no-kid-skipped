# DECISIONS
- Idea: No Kid Skipped. Five Grok Bot elves, 1Password boundary, donor gifts. See PLAN.md.
- Direction: Santa's Sorting Workshop (mockup 2). It explains xAI validation, matching, disclosure and the vault as machinery.
- Honesty: 1Password for Agents fills logins + TOTP only. Identity, Secure Note and Documents are handled by the parent (autofill pause, item sharing). Simulated elf steps are tagged "Simulated".
- DB: `node:sqlite` (built into Node 22) for zero native deps today. Launch: same repo layer on Turso/Postgres.
- Dialogs: native `<dialog>` instead of base-ui. The base-ui package was mid-rename (rc → @base-ui/react), so this avoids version risk on deadline day.
- Library versions pinned to known-stable majors (Vite 6, Hono 4, OpenAI SDK 4, otplib 12, Stripe 17), not today's newest majors.
- One server port (8787) serves API, SPA, mock portal and inbox, so a single Cloudflare tunnel exposes everything to Grok Bot's cloud browser.
- Passkeys and the partner portal are [POLISH]/[CUT if late].
