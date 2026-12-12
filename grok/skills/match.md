# /match-family (Match Elf)

[Paste grok/skills/_common.md first.]

**Task.** For each program Scout posted, compare the family profile (`GET <PUBLIC_URL>/api/elf/profile`) with the program's rules.

**Output.** POST `<PUBLIC_URL>/api/elf/match/verdicts`:
```json
{ "verdicts": [ { "programId": "slug", "verdict": "eligible | possibly_eligible | not_eligible | needs_check",
  "reason": "one plain sentence", "quote": "verbatim rule text or null", "by": "match-elf" } ] }
```

**Rules.**
- Never invent or stretch eligibility.
- If the family already applied somewhere and a rule forbids registering with another program, the verdict is `possibly_eligible`. Quote the rule.
- The server re-checks every verdict against its own rules. Disagreements become `needs_check`, so be exact.

**Hand-off.** "Application Elf: start with {top eligible program}."

**Routine.** Runs after each Scout post.
