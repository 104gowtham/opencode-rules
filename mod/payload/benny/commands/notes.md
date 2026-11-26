---
description: Quick-save a thought to the steward's memory engine (episodes + prompt recombination).
agent: build
---

The user wants a thought saved. Do this:

**1. Save it as an episode.** Run:
```
python "C:/Users/Hp/git/opencode-rules/memory/engine/tom.py" note "<the thought>"
```
One or two lines max. Never paraphrase-sensitive user content into a shared place — this stays local.

**2. Feed recombination.** The command already runs `recombine()`. If it reports new patterns, mention them in one line only if useful (they're muscle-memory; don't celebrate routine).

**3. Promote if it earns a shelf.** Triage rule — one event goes to EXACTLY ONE bin:
- shipped/built work → `memory/history/YYYY-MM.md` summary + `index.md` row
- a lesson/mistake → `memory/shelves/lessons.md` card
- an idea worth keeping → `memory/shelves/ideas.md` card
- a routine fact → nothing beyond the episode (the engine IS the record now)

**4. Confirm in one short line.** "noted · episodes=N· mem=N" style. No ceremony.