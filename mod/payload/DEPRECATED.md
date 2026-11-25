# mod/payload — deprecated

This folder is **not the source of truth** any more. It is kept only as a rollback fallback.

The source is:

1. `AGENTS.md` (canonical ledger) + `hosts/opencode/MANIFEST.json`
2. `node scripts/generate.mjs opencode` → `hosts/opencode/output/`
3. `mod/install.ps1` → `~/.config/opencode/`

`install.ps1` still reads a few static files (`cli.json`, `dcp.jsonc`) and falls back to `payload/` for subdirectories that the generator does not emit. That is deliberate — do not delete this folder until the generator emits those files too.

Never hand-edit `payload/AGENTS.md` or `payload/plugins/*` to change live behaviour. Edit canonical, regenerate, reinstall. `node scripts/generate.mjs --verify` (benny doctor) checks this marker and flags stray host boot straps.

Qoder was retired 2026-11-25 — see `hosts/qoder/QUARANTINE.md`.
