# benny — generator design (builds host adapters from canonical)

## Goal
One command: `benny generate [host]` → produces a host adapter that's guaranteed in sync with canonical. No hand-edits to generated files.

## Architecture

```
canonical/
  AGENTS.md                    ← full birth ledger (source of truth)
  memory/                      ← entire memory tree (shared, not copied)
  shelves/                     ← knowledge shelves (loaded on demand)
  docs/benny/IDENTITY.md       ← this spec
  docs/benny/GENERATOR.md      ← this file

hosts/
  opencode/MANIFEST.json       ← what opencode needs
  qoder/MANIFEST.json          ← retired 2026-11-25 (QUARANTINE.md, doctor skips)
  codex/QUARANTINE.md          ← stale, pointer only

scripts/
  generate.mjs                 ← THE generator (single entry point)
```

## Generator responsibilities

### Input
- Canonical `AGENTS.md` (parsed for sections)
- `memory/shelves/persona.md` (full persona for Qoder inlining)
- Host `MANIFEST.json` (what to include/exclude/adapt)
- Environment: `BENNY_ROOT`, host config dir, host share dir

### Output (per host)
1. **Boot strap** — slim/curated AGENTS.md written to host config
2. **Config fragment** — `opencode.jsonc` section (or equivalent) with `${ENV}` resolved
3. **Tool/command map doc** — for reference (not installed)
4. **Verify checklist** — what `benny doctor` checks

### Non-goals
- Does NOT install (that's `mod/install.ps1` or host-specific installer)
- Does NOT manage secrets (injected at install time)
- Does NOT run tests

## Section parsing (canonical AGENTS.md)

The canonical ledger uses explicit section headers. Generator parses by header:

```markdown
# BOOT — the doors
# Token discipline
# Reminders
# Machine rules
# Shelves
# Voice (opencode-only)
# Persona (full — in shelves/persona.md)
```

Each section has a machine-readable tag: `boot`, `token`, `reminders`, `machine`, `shelves`, `voice`, `persona`.

Host manifest declares `includes: ["boot", "token", ...]` and `excludes: ["voice", ...]`.

## Slim vs Curated

| Mode | Host | What it means |
|------|------|---------------|
| `slim` | opencode | Resident = boot doors + token discipline + reminders + machine rules + shelves index. Persona/machine/delegation are shelf refs. Voice rule included (opencode-only). |
| `curated` | qoder | Resident = full persona (inlined from shelves/persona.md) + boot doors (adapted) + token discipline + reminders + machine rules + exam/martial-arts sections. No shelves index (Qoder has no shelf loader). |

## Template resolution

Config fragments use `${ENV_VAR}` placeholders. Generator resolves:
- `${BENNY_ROOT}` → canonical repo root
- `${OPENCODE_CONFIG_DIR}` → opencode config dir
- `${OPENCODE_SHARE_DIR}` → opencode share dir
- `${NVIDIA_API_KEY}` → **NOT resolved** (injected at install from secret file)

## Generator CLI

```bash
# From repo root
node scripts/generate.mjs opencode   # → writes to hosts/opencode/output/
node scripts/generate.mjs qoder      # → writes to hosts/qoder/output/
node scripts/generate.mjs --all      # → all hosts
node scripts/generate.mjs --verify   # → hash-compare generated vs live (doctor)
```

## Output structure (per host)

```
hosts/opencode/output/
  AGENTS.md              # generated boot strap
  opencode.jsonc         # generated config fragment (merge with existing)
  tool-map.md            # reference
  verify-checklist.md    # what doctor checks

hosts/qoder/output/
  AGENTS.md              # generated boot strap
  tool-map.md            # reference
  verify-checklist.md    # what doctor checks
```

## Integration with `mod/install.ps1`

Current `install.ps1` copies `mod/payload/` → config dir.
New flow:
1. `node scripts/generate.mjs opencode` → `hosts/opencode/output/`
2. `install.ps1` reads generated output + injects secrets → config dir
3. `mod/payload/` becomes **deprecated** (kept for rollback, marked stale)

### Private commands and the `/benny` launcher

The 12 prompt templates live in `benny/commands/`, not in the discovered command folder, so they no longer clutter the built-in slash list. `benny/launcher/tui.ts` is a TUI-only plugin registered through `cli.json`. `/benny` opens a select dialog with a type bar, filters the 12 by name/description, and submits the chosen prompt into the current session. The no-chat executor is the next frontier, not part of this step.

## `benny doctor` (verify)

```bash
node scripts/generate.mjs --verify
```

Checks (active hosts only — Qoder retired 2026-11-25, doctor skips it):
1. Canonical → live boot strap: built from canonical + manifest, compared byte-for-byte
2. Generated → live config fragment: compared after env resolution, secrets masked on both sides
3. Secrets: key file present, no `nvapi-` key leaked into `memory/` or generated outputs
4. No stale forks: `hosts/codex/QUARANTINE.md` + `mod/payload/DEPRECATED.md` exist, no stray host boot straps

Tests are run separately (`node tests/generator.test.mjs`, `node tests/mod.test.mjs`, etc.) — the generator itself does not run them.

Exit code 0 = healthy. Non-zero = drift detected, prints what's wrong.

## First implementation (Phase 2 of wireframe)

Minimal viable generator:
1. Parse canonical AGENTS.md by `^# ` headers into sections
2. Read host MANIFEST.json `includes`/`excludes`
3. Concatenate included sections → boot strap
4. For opencode: also resolve config fragment template
5. Write output
6. `--verify` mode: read live files, compare, report

No fancy AST — markdown headers are stable. The canonical ledger *is* the spec.

## Why this kills rot

- **Payload is output, not input** — `mod/payload/` is deprecated (see `DEPRECATED.md`), kept only as a rollback fallback for static files/subdirs the generator doesn't emit yet.
- **Single edit point** — change a rule in canonical, re-generate, all hosts updated.
- **Tests catch drift** — `mod.test.mjs` extended to verify canonical↔generated↔live.
- **No hand-edits to generated** — if you catch yourself editing `~/.config/opencode/AGENTS.md`, you're doing it wrong. Edit canonical, re-generate.

## Phase status — complete (2026-11-25)

| Phase | What landed | Where |
|---|---|---|
| 0 | Canonical identity layer (`IDENTITY.md`, `GENERATOR.md`) | `docs/benny/` |
| 1 | Host adapter manifests + quarantine pointers | `hosts/*/MANIFEST.json`, `hosts/*/QUARANTINE.md` |
| 2 | Generator + `benny doctor` drift check | `scripts/generate.mjs`, `tests/generator.test.mjs` |
| 3 | Installer wired to generated output; voice module generated; secrets injection | `mod/install.ps1`, `hosts/opencode/output/` |
| 4 | Real install, doctor hardened (live path, config, secrets, stale forks), full test sweep, ledger released | `6283cb4` + follow-up |

Qoder was retired at his call — "we dont use qoder anymore"; no host-swap proof, by design. Remaining fallback surface is `mod/payload/` (marked deprecated) plus the 90-day skill plan, which he explicitly deferred.