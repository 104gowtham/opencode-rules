---
description: Deliberately log a lesson or notable event to the steward's memory engine.
agent: build
---

The user wants something logged to memory. Do this:

**1. Engine-first.** Record it as an episode:
```
python "C:/Users/Hp/git/opencode-rules/memory/engine/tom.py" note "<what happened>"
```

**2. If it's a durable fact about the user (a pref):**
```
python "C:/Users/Hp/git/opencode-rules/memory/engine/tom.py" learn "key = value" --conf 0.9
```

**3. If it's a lesson (mistake + fix), ALSO write a proper card** to `memory/shelves/lessons.md` (when | what went wrong | root cause | fix). Lessons always earn the shelf — the engine episode is the raw record, the card is the reusable teaching.

**4. Confirm in one line.** "logged · lessons card written" or "learned: key = value".