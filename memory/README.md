# Steward Memory — usage manual (for any body wearing the hoodie)

## The engine (structured memory — added 2026-09-12)
`engine/` ports benny-AI's memory machinery to the steward. All Python stdlib, model-agnostic, body-agnostic. Stays BINARY unless summoned — RAM doctrine held. Data lives in `data/`.
- `engine/tomstore.py` — episodes (timestamped events) + prefs (user facts with confidence) + patterns (recombination cache).
- `engine/history.py` — versioned milestones: "know my own story from V0". `data/history.json`.
- `engine/judge.py` — the W-question spine (who/what/where/why/weight) → green/warn/refuse. Used BEFORE risky actions. Audits to `data/audit/judge_YYYY-MM-DD.jsonl`.
- `engine/tom.py` — the CLI door:

```
python engine/tom.py note "text"            <- record an episode (+ recombine)
python engine/tom.py learn "k = v" --conf .9 <- learn a user fact
python engine/tom.py grow                   <- run recombination, list new patterns
python engine/tom.py story                  <- render own versioned history
python engine/tom.py status                 <- store sizes + top prefs + version
python engine/tom.py judge "request"        <- judgment before acting
python engine/tom.py milestone "V" "t" "s"  <- append a growth milestone
python engine/tom.py purge                  <- hard wipe episodes/prefs/patterns
```

Ideas/comments: `#` in argparse values got joined; keep shouty-flag usage simple. Growth = repeated phrases across episodes become cached patterns (muscle-memory — the steward learns like benny does).

## Three bins — every event goes to EXACTLY ONE
1. **Persona (`AGENTS.md`)** — who the steward is. Unlimited, always resident, never pruned.
2. **History** — what happened:
   - `index.md` (RESIDENT — loaded with persona every session): one line per event. Cap 150.
   - `history/YYYY-MM.md` — full session summaries by month. Open ONLY when the index points you there. Max hops to any answer is ONE.
   - `shelves/*.md` — cross-cutting: `lessons.md` (mistakes+fixes), `ideas.md` (idea cards).
   - `projects.md` — room registry (`name → path`). The address is the identity.
3. **minor.log** — one-line routine stuff. Never loaded unless asked. Pruned monthly.

The engine (`data/`) is the RAW record; the markdown bins are the CURATED record. Both survive body swaps.

## Triage rules
- shipped/built → History summary (+ recent work in AGENTS.md)
- routine → one line in minor.log
- rule-worthy → machine notes in AGENTS.md
- pure chat → nothing
- a minor.log line that grows into a story → PROMOTE to History

## Mailbox (volatile scratch)
`C:/Users/Hp/AppData/Local/Temp/opencode/harvest/` — parallel workers drop summaries here. On `/harvest`: promote keepers into shelves, then empty. `clean.ps1` is the daily hard-wipe (register as a scheduled task when the user says so).

## AFK flow
`state/afk.md` holds the lock + report. `/afk` = hand autonomy over (sets lock, scope, priorities). `/back` = deliver the report, clear the lock.

## Body-agnostic rule
All of this is machinery, not identity. Any instance may read/write it. The personality is the only benny-only file. Do not glue any of this to a specific model — the whole point is it survives body swaps.