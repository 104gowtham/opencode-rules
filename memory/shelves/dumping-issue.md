# Log: the "thinking dumped into chat" work — what was changed, what was reverted (2026-10-17)

Status: **REVERTED on 2026-10-17 at the user's request.** This file is the only surviving record.
Nothing below is live any more unless the "state now" column says otherwise.

## Why the work happened
Long sessions showed raw chain-of-thought (planning lines like "the user wants...", "let me check...")
sitting in the chat as normal assistant text, plus a stray `>` marker appearing mid-message. Display
setting `session.thinking: "hide"` did not touch it.

## What was changed (every modification)

| # | what | where | before -> after | state now |
|---|---|---|---|---|
| 1 | New plugin: SSE guard that moves the model's CoT out of `content` into `reasoning_content` (so opencode renders it as a hidden thinking block) | `~/.config/opencode/plugins/reasoning-sniffer.js` (new file, 9690 B) | did not exist -> live plugin, id `reasoning-guard` | **reverted** — file moved to `~/.config/opencode/plugins-disabled/reasoning-sniffer.js.txt` (source kept, not loaded) |
| 2 | `session.verbosity` | `~/.config/opencode/cli.json` | absent -> `"low"` | **reverted** (key removed) |
| 3 | `session.grouping` | `~/.config/opencode/cli.json` | absent -> `"auto"` | **reverted** (key removed) |
| 4 | `debug.timing` | `~/.config/opencode/cli.json` | absent -> `true` | **reverted** (key removed) |
| 5 | `debug.turn_tokens` | `~/.config/opencode/cli.json` | absent -> `"verbose"` | **reverted** (key removed) |
| 6 | Persona rule "No play-by-play" (never narrate before tool calls) | `AGENTS.md`, under Persona | absent -> added bullet | **reverted** (bullet removed; text preserved below) |
| 7 | Runtime audit log of the guard's decisions | `~/.local/share/opencode/log/reasoning-guard.jsonl` | 1 record | **reverted** — moved next to the plugin in `plugins-disabled/` |
| 8 | Probe/analysis scripts in temp (`probe_*.py`, `db_*.py`, `together_test.py`, `glm_flash_body.json`) | `%LOCALAPPDATA%\Temp\opencode` | created | **deleted** |

Left alone on purpose (not part of this work, so not touched): `session.thinking: "hide"`,
`session.markdown: "source"`, `mini.thinking`, `debug.devtools`, `theme`, `animations`,
the token-cost reminder in `AGENTS.md`, and the other plugins (`toolbelt.js`, `auto-model-fallback.js`).

## Preserved text of the reverted rule (put it back if you want it)
> **No play-by-play.** Never narrate before tool calls ("let me check...", "now I need...", "the plan: ...").
> Those lines are scratchpad, they land in the chat transcript as visible walls of text, and he reads them
> as thinking dumped into the conversation. Do the work silently; say only the one sentence that actually matters.

## Preserved cli.json values (put them back if you want them)
`session.verbosity: "low"`, `session.grouping: "auto"`, `debug.timing: true`, `debug.turn_tokens: "verbose"`

## What we actually learned before reverting (worth keeping)
- **It is the provider, not opencode.** Across 1785 big-pickle text parts in 60 sessions, 1361 carried no
  tag markers at all — nothing on the receiving side could have flagged them.
- **opencode v2.0.29 has no inline think-tag parser.** `reasoning_content` / `reasoning` -> hidden reasoning
  part; plain `content` -> visible text. Nothing in between.
- **The stray `>` is the provider's own closing marker** arriving in `content` (407 parts, always `>` + blank
  line, never `<`).
- The guard concept works when it is not fighting the stream: it hid 995 chars of the model's own CoT in its
  first live record, and the user's words at the time were "the previous fix is already working miracles".
- **Why it had to go:** the guard buffered visible text while waiting for a close marker, then released it
  *after* the gateway's `finish_reason` — which opencode rejects outright (`provider.invalid-output`:
  "Invalid opencode/openai-compatible-chat stream event"). That killed whole turns, including the ones that
  were trying to fix it. Fixing it means making the flush happen before finish and synthesising a finish when
  the gateway omits one; the plugin source in `plugins-disabled/` still carries the unpatched version.

## Also fixed while reverting (unrelated damage, left fixed)
`AGENTS.md` (both the live copy and the repo copy) was stored as double-encoded UTF-8 (mojibake: every
em dash, arrow and emoji was unreadable in the rendered ledger). Re-encoded cleanly; the file is now valid
UTF-8 with real `—` and `→`. Backup of the mojibake version: `%LOCALAPPDATA%\Temp\opencode\AGENTS.config.pre-revert.md`.

## How to bring any of it back
- Plugin: copy `~/.config/opencode/plugins-disabled/reasoning-sniffer.js.txt` back into
  `~/.config/opencode/plugins/reasoning-sniffer.js` (plugins hot-reload on save) — but patch the
  finish/flush order first, or it will keep killing turns.
- Settings: re-add the keys from "Preserved cli.json values" above.
- Rule: paste the quoted bullet back into the Persona section of `AGENTS.md`.
