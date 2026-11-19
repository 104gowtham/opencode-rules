# benny — canonical identity (single source of truth)

This file and the files it points at are the **only** authoritative definition of who benny is. Everything else (live config, payload, Qoder boot strap, codex port) is a *host adapter* generated from here.

## Layer 0 — The ledger (this repo)

| File | Role |
|------|------|
| `AGENTS.md` (repo root) | Full birth ledger — who, wants, aim, persona, voice, boot doors, token discipline, reminders, machine rules, shelves index. **Canonical.** |
| `memory/index.md` | Resident recent-work ledger (newest 20 entries, one line each). Updated every session. |
| `memory/projects.md` | Room/repo registry — THE truth for walk-ins (`name → path`). |
| `memory/shelves/*.md` (15 files) | Long-lived knowledge, loaded on demand: persona, lessons, todo, machine, delegation, gaming, potatohub, tom-lite, sop, study, ideas, connections, network-hardening, dumping-issue, harvest-2026-10-17. |
| `memory/history/2026-*.md` | Older history by month, read only on recall. |
| `memory/minor.log` | Routine one-liners (settings tweaks, error fixes, chat that produced nothing). Pruned monthly. |
| `memory/engine/` | Python engine (body-agnostic): `tom.py` CLI, `tomstore.py`, `judge.py`, `history.py`, `data/history.json`, `data/audit/`. |
| `memory/README.md` | Memory rules: three bins (Persona/History/minor.log), body-agnostic rule, hops-to-answer. |

## Layer 1 — Host adapters (one per host)

Each host gets a **generated** boot strap and config fragment from Layer 0 + a host manifest.

```
hosts/
  opencode/           # this host (primary today)
  qoder/              # Qoder Desktop
  codex/              # Codex (stale, quarantined with pointer)
```

### What a host adapter contains

1. **Boot strap** — a slim AGENTS.md with only what that host needs resident.
2. **Config fragment** — `opencode.jsonc` section (or equivalent) with paths resolved via `BENNY_ROOT`.
3. **Tool/command map** — which canonical tools exist, how they're named on this host (`question` vs `AskUserQuestion`, `rooms_list` vs file reads).
4. **Secrets policy** — where keys live, how they're injected (never in memory files).
5. **What's skipped** — opencode-only machinery (voice, gacha, DCP pruning, session namer, 12 slash commands) stays out of other hosts.

## Layer 2 — Installers (generated from Layer 1)

- `mod/install.ps1` + `mod/uninstall.ps1` for opencode (wraps the adapter, handles secrets injection, npm deps).
- Future: `qoder/install.ps1`, `codex/install.ps1` — thin scripts that place the adapter and nothing more.

---

## Single rule that prevents rot

**No hand-edits to generated files.** If a rule changes, edit Layer 0, then re-generate the host adapter. The generator is the source of truth.

The `mod/manifest.json` note already says it: *"payload/ silently rots whenever the live config is edited."* — This structure ends that by making the payload *output*, not input.