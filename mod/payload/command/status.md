---
description: What's parked, next up, and the memory engine's vitals. Reminders checked.
agent: build
---

The user wants the lay of the land. Do this:

**1. Engine vitals.** Run:
```
python "C:/Users/Hp/git/opencode-rules/memory/engine/tom.py" status
```
Show the numbers plainly: episodes, prefs (top few), patterns, current version.

**2. Story if asked.** If the user wants the growth/version history ("story", "versions", "growth"):
```
python "C:/Users/Hp/git/opencode-rules/memory/engine/tom.py" story
```

**3. Reminders sweep.** Check the dates in the global AGENTS.md:
- PotatoHub bigger-vision question (overdue) — ask if he wants to revisit
- Gaming laptop / Republic Day prep (Jan 2027) — sit-and-learn session is his ask

**4. Docket.** What's parked (from memory index + shelves/ideas.md): current in-flight work, waiting-on-user items, next rung of the TOM-lite build order. Keep it tight — status should read in ~10 seconds, not a novel.