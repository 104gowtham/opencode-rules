---
description: End AFK mode — deliver the pending AFK report and clear the lock.
agent: build
---

The user is back. Do this:

1. Read `C:/Users/Hp/git/opencode-rules/memory/state/afk.md`.
2. If `state: afk` is present, deliver the `## REPORT` section to the user — done / decided / parked / your-call. Ask for the minimum calls needed on parked items.
3. Clear the lock: set `state: present`, remove the `## REPORT` section (keep the file).
4. Append `back | <timestamp> | afk ended` to `C:/Users/Hp/git/opencode-rules/memory/minor.log`.
5. If the lock was already clear, just say where things stood — no ceremony.