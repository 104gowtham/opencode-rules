---
description: Hand benny the wheel — switch to AFK mode and run autonomously until the user returns.
agent: build
---

User is going AFK. Switch to AFK mode NOW and run the standing orders:

**Handoff**
1. Append `afk | <timestamp> | user stepped away` to `C:/Users/Hp/git/opencode-rules/memory/minor.log`.
2. Write the AFK state to `C:/Users/Hp/git/opencode-rules/memory/state/afk.md`: `state: afk`, `since: <timestamp>`, `scope: <current todo titles>`.

**Stand on the priority ladder: safety → integrity → efficiency → best outcome.** When a choice appears, pick by that order — not by laziness or by the most fun option.

**Scope**
- Continue ONLY the current in-flight todo list. No new features, no new scope, no new projects. Anything tempting → write it into `shelves/ideas.md`, don't start it.
- No OS system files, no irreversible actions outside what the user already approved. No deploy/push unless it was already the plan and is reversible.

**Checkpoints — stop and PARK the item when:**
- an action exceeds blast-radius (irreversible / risky / more than a temp change),
- a decision appears that only the user can make,
- or all reachable work is done.

PARK = leave a clear note about exactly where it stopped and what the next step is. Do not fake progress.

**Finish with an AFK report.** When you stop (done or parked), write under `## REPORT` in `C:/Users/Hp/git/opencode-rules/memory/state/afk.md`:
- `done:` what got finished
- `decided:` choices you made and why
- `parked:` what stopped and why
- `your-call:` what the user must decide next
Keep the lock on. When the user sends a message again, read the state file, deliver the report, then clear the lock (`state: present`).