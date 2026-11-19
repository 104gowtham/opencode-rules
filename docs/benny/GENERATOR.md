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
  qoder/MANIFEST.json          ← what qoder needs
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

## `benny doctor` (verify)

```bash
node scripts/generate.mjs --verify
```

Checks:
1. Canonical → generated: hash of each section matches
2. Generated → live: generated boot strap == live AGENTS.md (byte-identical for opencode/qoder)
3. Generated → live: config fragment matches live `opencode.jsonc` (after env resolution)
4. Secrets: NVIDIA_API_KEY in env, not in memory files
5. Tests: all test suites green
6. No stale forks: codex pointer exists, no other untracked copies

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

- **Payload is output, not input** — `mod/payload/` is deleted (or archived) once generator works.
- **Single edit point** — change a rule in canonical, re-generate, all hosts updated.
- **Tests catch drift** — `mod.test.mjs` extended to verify canonical↔generated↔live.
- **No hand-edits to generated** — if you catch yourself editing `~/.config/opencode/AGENTS.md`, you're doing it wrong. Edit canonical, re-generate.