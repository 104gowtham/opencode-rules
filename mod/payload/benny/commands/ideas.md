---
description: Browse past idea cards by category, or plan a new one and file it.
agent: build
---

The user wants to work with the ideas shelf. Behaviors:

**A. Browse ($ARGUMENTS empty or a category given)**
1. Open `C:/Users/Hp/git/opencode-rules/memory/shelves/ideas.md`.
2. Present the categories that exist (potato / build / custom / study / hardware — whatever is actually in the shelf) as a picker via the question tool. If the user named a category, go straight to it.
3. Show the cards in that category (title | what | status | first step — compact, one line each).
4. When they pick one card, load it fully (the whole card) and give the honest state + what the next concrete step is. User steers.

**B. Create a new idea (plan-mode)**
Ask the user one structured question at a time, in order:
1. The idea in one sentence (what it is)
2. Scope (what it's for / who it's for / how big)
3. Category (potato, build, study, hardware, system, custom)
4. First step (the smallest concrete action)

Then:
1. Write a proper card into `shelves/ideas.md` under its category (format: title | what | scope | status | first step).
2. Add ONE row to `C:/Users/Hp/git/opencode-rules/memory/index.md` (`date | title | tags | shelves/ideas.md`).
3. Confirm in plain terms: filed where, first step is X.

Card format to keep in the shelf:
```
### <Title>
- what: <one or two lines>
- scope: <one line>
- status: <idea / planned / in-flight / parked / done>
- first step: <smallest action>
```