# benny — the modification

benny is not part of opencode. opencode is the engine; **benny is the mod you apply to it** — the
ledger (who benny is) plus the memory tree, tools, commands and MCP wiring that make one stock
opencode install into *this* assistant.

Everything benny is lives in this repo. This folder is the installable half.

```
opencode-rules\
  AGENTS.md      the ledger (copy lives in mod\payload\)
  memory\        the memory tree (index, history, shelves, projects, state)
  tests\         toolbelt tests
  mod\           <-- this folder: what turns opencode into benny
```

## What's inside

| path | what it is |
|---|---|
| `manifest.json` | mod version + every file it installs, and where |
| `payload\` | a mirror of `~/.config/opencode` — AGENTS.md, cli.json, opencode.jsonc, `command\`, `agents\`, `plugins\`, `vision-mcp\` |
| `secrets\` | **git-ignored** live keys (NVIDIA key, Supabase PAT, Pollinations key, opencode creds) |
| `install.ps1` | applies benny onto a clean opencode |
| `uninstall.ps1` | takes benny back out, leaves opencode working |
| `archive\reverted-reasoning-guard\` | the retired reasoning-guard plugin (kept, not loaded) |

## Full clean reinstall (the once-in-a-while dance)

Run these from a **normal PowerShell window** — not from inside opencode, because opencode can't
uninstall the binary it is currently running.

```powershell
# 1. remove the CLI (both `opencode` and `opencode2` shims)
npm uninstall -g @opencode/cli

# 2. wipe the old config + data (benny traces and the old session DB)
Remove-Item -Recurse -Force "$HOME\.config\opencode", "$HOME\.local\share\opencode"

# 3. fresh install
npm install -g @opencode/cli

# 4. put benny back
cd C:\Users\Hp\git\opencode-rules
.\mod\install.ps1
```

Then open opencode. On a first empty message benny should greet in one line and open the three doors.

### Everyday use (no reinstall)

```powershell
.\mod\uninstall.ps1      # benny off  -> stock opencode (memory safe in the repo)
.\mod\install.ps1        # benny on   <- wires everything back
```

Both scripts back up anything they overwrite first (into `~/.config/opencode\_benny-backup-<timestamp>\`)
and support `-DryRun`.

## What install.ps1 assumes

- opencode installed globally via npm (`npm install -g @opencode/cli`).
- This repo at `C:\Users\Hp\git\opencode-rules` (the `opencode.jsonc` instructions point at the
  ledger and `memory\index.md` by absolute path — move the repo and update those two paths).
- Node/npm available (only for `vision-mcp` deps; pass `-NoDeps` to skip).

## Notes / gotchas

- **DCP (`dcp-pruned.js`) is a hand-patched copy — never re-add `@tarquinen/opencode-dcp` to the
  `plugins` array.** Stock DCP writes its `<dcp-system-reminder>` nudge text into the *user's own
  message* (it literally shows up in chat bubbles). `payload\plugins\dcp-pruned.js` kills that one
  branch; `payload\dcp.jsonc` turns off auto-update and quiets the notifications. After install, the
  two runtime deps must exist in the config dir (they are NOT in the payload):
  `cd ~/.config/opencode; npm i @anthropic-ai/tokenizer@0.0.4 tiktoken @opencode-ai/plugin@1.17.15`
  — opencode also auto-installs whatever `package.json` lists, so usually a restart is enough.
  Pristine 3.2.0 copy for reference: `~/.config/opencode/vendor/opencode-dcp-3.2.0-original.js`.
- **Secrets are never in git.** A fresh clone has an empty `mod\secrets\` — install still works, and
  opencode just asks you to log in.
- **The session DB is disposable.** benny's memory is the repo, not the transcript database.
- Auth: `secrets\auth.json` + `mcp-auth.json` are restored so reinstall doesn't force a fresh login.
- Deliberately **not** changed from the live config: `glm-vision` MCP stays configured (dead key, no
  behaviour change). Trim it separately if you want the context savings.
