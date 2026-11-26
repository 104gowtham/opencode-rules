---
description: One-command git push — scan for secrets, stage, commit in repo style, push. No friction.
agent: build
---

The `push_git` tool does the work. Your job is the commit message and the honest report.

**1. Look before you leap.** Call `push_git` with no `message` (and `dir` if not the session dir). It stages, scans for secrets, then rolls back and hands you: the diffstat, the file list, and the repo's detected commit style. It creates nothing.

**2. Write the message.** One line, in the style it reported. Describe the actual change — no "update stuff", no trailing period.

**3. Push.** Call `push_git` again with the `message`.

**4. Report what it actually said.** It has three honest outcomes — relay the real one, never upgrade it:
- `Pushed.` — landed. Give the commit hash.
- `PUSH FAILED` — the commit is safe locally, the push isn't. Say so plainly and name what git complained about.
- `BLOCKED` — a secret was found. Tell the user what and where. **Never** push past this, and remind them to rotate the key if it was ever exposed.

Clean tree → "clean tree, nothing to push." No ceremony.
