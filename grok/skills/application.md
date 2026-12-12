# /prepare-application (Form Elf)

[Paste grok/skills/_common.md first.]

**Task.** Start the form for the program the parent picked in the app. You never send it.

1. Check that the parent started it in the app. If not, stop and ask them to.
2. POST `<PUBLIC_URL>/api/elf/application/events` with `{"programId": "bayview", "event": "sign_in_requested"}`.
3. Open `<PUBLIC_URL>/portal/login` and sign in **with 1Password**. The parent approves in 1Password, which fills the login and the one-time code. You never see or repeat them.
4. Fill ONLY ZIP, household size and children's age bands. Leave every personal box empty.
5. POST the event `fields_filled`. Tell the parent: "Open the app, press Fill the rest, then review and approve."

**Never.**
- Press Submit. The portal refuses it without the parent's approval in the app.
- Type a password or one-time code.
- Open a real charity's form. Only the Bayview demo portal.

**Hand-off.** "Notifier Elf: {program} is waiting for the parent."
