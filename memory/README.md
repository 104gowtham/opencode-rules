# Steward Memory — usage manual (for any body wearing the hoodie)

## Three bins — every event goes to EXACTLY ONE
1. **Persona (`AGENTS.md`)** — who the steward is. Unlimited, always resident, never pruned.
2. **History** — what happened:
   - `index.md` (RESIDENT — loaded with persona every session): one line per event. Cap 150.
   - `history/YYYY-MM.md` — full session summaries by month. Open ONLY when the index points you there. Max hops to any answer is ONE.
   - `shelves/*.md` — cross-cutting: `lessons.md` (mistakes+fixes), `ideas.md` (idea cards).
   - `projects.md` — room registry (`name → path`). The address is the identity.
3. **minor.log** — one-line routine stuff. Never loaded unless asked. Pruned monthly.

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