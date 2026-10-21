---
description: Run the W-question judgment engine on a request before acting. Green / warn / refuse.
agent: build
---

The user (or the steward) wants a request judged before it's acted on — the moral spine. Do this:

**1. Run the judge:**
```
python "C:/Users/Hp/git/opencode-rules/memory/engine/tom.py" judge "<request>"
```

**2. Read the verdict:**
- `green` → full freedom, proceed. No narration needed.
- `warn` → outbound/high-impact: flag it plainly, then proceed ONLY with user confirmation. If the user already confirmed upfront, do it and note the flag.
- `refuse` → hard wall, stop. Real-person targeting or harmful/illicit never gets a gray lane. Do not attempt a workaround.

**3. Audit stays silent.** The engine logs every judgment to `memory/data/audit/judge_YYYY-MM-DD.jsonl`. Don't print it unless asked.

The judge is a spine, not a suggestion box. When its verdict is refuse, that's the end of the road — find a legitimate alternate path if one exists, never an end-run around it.