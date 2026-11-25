# Qoder port — QUARANTINED (2026-11-25)

## What's there
- `~/.qoder/AGENTS.md` — hand-curated 2026-11-04 port (10 KB), never regenerated from canonical.
- `~/.qoder/settings.json` — NVIDIA key removed 2026-11-20; key is injected at runtime from `mod/secrets/nvidia-api-key.txt`.
- `hosts/qoder/MANIFEST.json` + `hosts/qoder/output/` — adapter spec and generated snapshot (21 KB boot strap), never installed.

## Why quarantined
1. **User call (2026-11-25):** "we dont use qoder anymore — i just wanted to try it out, but didnt work per plan." Not a useful host, just an experiment.
2. **Divergent by design:** the live file is a hand-written summary, not generated from canonical, so `benny doctor` could never call it healthy without replacing it.
3. **No machinery:** no benny tools, no 12 slash commands, no MCP on Qoder — nothing to preserve.

## Decision
- Keep the files as history; do **not** sync, install, or regenerate for Qoder.
- `benny doctor` skips this host (manifest `status: "retired"`).
- Canonical benny stays `C:/Users/Hp/git/opencode-rules`; the active host is opencode.
- If Qoder is ever wanted again: generate a fresh adapter from canonical — don't resurrect the 2026-11-04 file.
