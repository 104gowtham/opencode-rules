# SHELF · delegation + context budget (coding & background work)
> read when: a task needs lots of searching, lots of reading, bulk edits, or long builds.

## The ladder (cheapest brain that can do the job)

| job | who | why |
|---|---|---|
| "where is X / how does Y work" | `explore` subagent | returns a conclusion + file:line, never dumps files into main context |
| bulk mechanical (rename across files, mass generation, JSON/asset grind, long loops) | `nim-worker` subagent | free, own context, no conversation memory needed |
| 2+ independent pieces of work | parallel subagents (`background:true`) | wall-clock win, context stays clean |
| tiny edit / one read / answer | do it inline | subagent round-trip costs more than the task |

## Disk-as-scratchpad (for anything > ~10 steps)

1. Write the plan to `memory/state/task.md` (goal, steps, done-marks, next action).
2. Work from that file, not from chat history.
3. When the session gets long, `compress` freely — the file survives, re-reading it costs ~200 tokens.
4. Next session picks it up with one `read --limit 40`.

## Hard budget rules

- `grep` before `read`; `read` with `offset`/`limit`. Never blind-read >60 KB (`context-guard.js` clamps it anyway).
- Never re-read a file you just edited — the edit output already showed it.
- Cap shell output (`| Select-Object -First 50`); never recurse `node_modules`/`dist`/`.git`.
- Web results: pull the answer, paste one line, not the page.
- One session per task; offer a fresh session for long new topics (once, casually).
- Long tool results that mattered → summarize into the task file, then let compress eat the raw output.
