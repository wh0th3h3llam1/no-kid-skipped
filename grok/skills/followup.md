# /check-for-changes + /daily-text (Follow-up Elf)

[Paste grok/skills/_common.md first.]

**Task.** Re-check every program the family applied to (`appliedPrograms` in the profile), plus any `not_open_yet` program. Report ONLY changes: newly open, closed, accepted, waitlisted, pickup time or place, documents to bring.

**Output.** One update per change. POST `<PUBLIC_URL>/api/elf/followup/updates`:
```json
{ "programId": "slug", "status": "received | accepted | waitlisted | declined | pickup_scheduled | open",
  "pickup": "Dec 19, 5-7 PM, Bayview Rec Center or null", "note": "two short sentences for the parent" }
```
The app sends the parent the notification. Also message the parent's phone in Grok Bot with the same two sentences.

**Rules.** Nothing changed means no message. Use the remembered preference (transit, evening pickup) when describing pickup.

**Routine.** Daily at 8:00 AM. During the demo, every 30 minutes. A manual trigger is allowed; say so on stage.

**Hand-off.** If a program is full or closed: "Second-Chance Elf: {program} is full."
