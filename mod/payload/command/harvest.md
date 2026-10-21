---
description: Harvest the mailbox — promote keepers into memory, then empty it. Volatile, promote-then-wipe.
agent: build
---

The user wants the harvest mailbox drained. Do this:

**1. Read the mailbox.** List `C:/Users/Hp/AppData/Local/Temp/opencode/harvest/`. Files = worker summaries (verdicts, not dumps). If a `manifest.json` or `manifest` line-file exists, read it too.

**2. Promote-then-wipe (the ONLY order).** For each summary, decide ONE bin by the triage rule:
- shipped/built work → `C:/Users/Hp/git/opencode-rules/memory/history/YYYY-MM.md` (append the summary, one section per event)
- a lesson/mistake → `.../memory/shelves/lessons.md` (card: when | what broke | root cause | fix)
- an idea → `.../memory/shelves/ideas.md` (card)
- routine/routine-fix → one line in `.../memory/minor.log`
- worthless / pure chat → nothing

Update `.../memory/index.md` with a row ONLY for substantial events (date | title | tags | shelf-file). Never keep everything "to be thorough" — the mailbox is a waiting room, not a warehouse. Keepers also land in the engine as episodes (the raw record): `python "C:/Users/Hp/git/opencode-rules/memory/engine/tom.py" note "<one-line keeper>"`.

**3. Kill the dead.** Only AFTER promoting, empty the folder (leave the `clean.ps1` script). If a file or folder is marked KEEP, leave it.

**4. Report.** Two lines: N summaries → M kept (and where), folder emptied. If empty: "mailbox empty" — no ceremony.

Rule: promote BEFORE wipe, always. If it's good enough to keep, it's good enough to file — the wipe kills only copies.