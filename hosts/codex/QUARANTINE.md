# Codex port — QUARANTINED (2026-09-21)

## What's there
- `~/.codex/AGENTS.md` (49 KB) — claims "opencode has been retired. No references to `git\opencode-rules` or `.config\opencode` are valid anymore" — **FALSE as of 2026-11-19**.
- `~/.codex/opencode-rules/` — separate old git clone, `AGENTS.md` 47 KB (2026-09-12), `memory/index.md` only 324 B (2026-09-20) — divergent stale ledger.
- `~/.codex/toolbelt/` — 10 copied slash commands (no gacha/wuwa).
- `~/.codex/rules/default.rules` — command allow-list.
- `~/.codex/config.toml` — `model = "gpt-5.6-luna"`, sandbox elevated.

## Why quarantined
1. **Factually wrong** — opencode config is actively used and modified (live AGENTS.md modified 2026-11-10, index.md 2026-11-19).
2. **Divergent ledger** — its `memory/index.md` has 1 entry vs our 20; its `AGENTS.md` is a 2026-09 fork.
3. **No value to resurrect** — everything it has is older than or duplicated in the canonical repo.
4. **Active harm** — its boot strap *lies* about the current state.

## Decision
**Do not delete** (it's your work history). **Do not sync** (it's a fork that went stale).
- Leave it in place.
- Add a pointer file at `~/.codex/BENNY-POINTER.md` saying: *"This port is stale (2026-09-21). Canonical benny lives at C:/Users/Hp/git/opencode-rules. Read docs/benny/IDENTITY.md."*
- If you ever want a Codex body again, generate a fresh adapter from canonical — don't resurrect this.

## Pointer file content
```
# BENNY — POINTER TO CANONICAL

This Codex port was created 2026-09-21 and is STALE.
Its claim "opencode has been retired" is FALSE.

👉 Canonical benny: C:/Users/Hp/git/opencode-rules
👉 Identity spec: docs/benny/IDENTITY.md
👉 To get a fresh Codex body: generate from canonical, don't edit this.
```