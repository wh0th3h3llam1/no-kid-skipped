# /tell-parent (Notifier Elf)

[Paste grok/skills/_common.md first.]

**Starts when** the app calls this routine's webhook. The request body is:
```json
{ "programId": "bayview", "program": "name", "status": "accepted | pickup_scheduled | waitlisted | declined | open", "pickup": "Dec 19, 5-7 PM, place or null", "message": "what happened" }
```

**Task.** Message the parent on their phone in two short sentences: what happened, then the pickup time.

If `status` is `accepted`, ask: "Can you pick up? Reply: I'll go, someone else will go, or I can't make it." Wait for the parent's own reply, then send it to `<PUBLIC_URL>/api/elf/followup/updates` (or through `<PUBLIC_URL>/inbox`):
```json
{ "programId": "bayview", "pickupChoice": "self | helper | cant" }
```
If they can't make it, tell them the app has a message ready for them to send, and say: "Scout Elf: find another program, skip {program}."

**Never.**
- Choose an answer for the parent, or guess from silence.
- Contact the program.
- Message the parent when nothing changed.

**When you find a change yourself** on an official page for a program in `appliedPrograms`:
```json
{ "programId": "slug", "status": "received | accepted | waitlisted | declined | pickup_scheduled", "pickup": "text or null", "note": "two short sentences" }
```
