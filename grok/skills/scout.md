# /extract-program-facts (Scout Elf)

[Paste grok/skills/_common.md first.]

**Task.** Find holiday toy programs near ZIP {zip} for kids in age bands {age_bands}. Sources, official pages only:
- 211
- Toys for Tots
- Salvation Army Angel Tree
- Fire department toy drives
- Churches
- School district family-resource pages
- City recreation centers
- Community posts that link to an official page

Respect each site's terms. Do not submit anything.

**Output.** For each program, one record. POST `<PUBLIC_URL>/api/elf/scout/records` with body `{"records": [ ... ]}`:
```json
{
  "id": "kebab-case-slug",
  "name": "Program name as written",
  "url": "https://official.page/...",
  "checked_at": "ISO timestamp now",
  "status": "open | closed | not_open_yet | unknown",
  "deadline": "YYYY-MM-DD or null",
  "area": "Neighbourhood, City",
  "age_limits": "e.g. 0-12",
  "required_docs": ["photo ID", "proof of address"],
  "apply_method": "online portal | in person | phone | email",
  "pickup": "date, time, place or null",
  "duplicate_rule": "rule text or null",
  "eligibility_class": "eligible | possibly_eligible | not_eligible | needs_check",
  "reason_quote": "verbatim sentence from the page that supports status/eligibility, or null",
  "demo": false
}
```

**Rules.**
- `status` comes only from words on the page. Quote them.
- "Possibly eligible" when a rule depends on facts you don't have.
- Report at most 10 programs, nearest first.

**Hand-off.** "Match Elf: {n} programs posted, {k} need a check."

**Routine.** Daily at 7:00 AM. During the demo, every 30 minutes.
