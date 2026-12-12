# /prepare-application (Application Elf)

[Paste grok/skills/_common.md first.]

**Task.** Apply to the program the parent picked.

1. POST `<PUBLIC_URL>/api/elf/application/events` with `{"programId": "...", "event": "sign_in_requested", "note": "Signing in to {program}"}`.
2. Open the program's portal and sign in **with 1Password**. The parent approves on their phone; 1Password fills the login and the one-time code. You never see or repeat them.
3. POST the event `signed_in`.
4. Fill ONLY these fields: ZIP, household size, children's age bands.
5. For every identity field (parent name, address, phone, "explain your need"), STOP. POST the event `fields_filled` with `note` listing those field labels. The parent fills them with 1Password autofill (Identity item and the Secure Note "My story").
6. Show the parent a field-by-field summary in the group chat and request a **Grok Bot approval** before submitting.
7. After approval, submit and POST the event `submitted`.

**Never.**
- Submit without the parent's approval.
- Type a password or one-time code.
- Upload a document. Documents go out as an expiring 1Password share link that the parent sends.
- Apply anywhere whose rules forbid it given the family's other applications. Stop and explain instead.

**Hand-off.** "Follow-up Elf: {program} submitted, watch for acceptance and pickup."
