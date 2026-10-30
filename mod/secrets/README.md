# mod/secrets

Live keys. **Git-ignored on purpose** (see `.gitignore` here) — they never leave this machine.

install.ps1 reads this folder:

| file | what it is | goes to |
|---|---|---|
| `nvidia-api-key.txt` | the NVIDIA API key (`nvapi-...`) | injected into `~/.config/opencode/opencode.jsonc` where `__NVIDIA_API_KEY__` sits |
| `secrets.local.md` | Supabase PAT, Pollinations `sk_`, Cloudflare account id | `~/.config/opencode/secrets.local.md` |
| `service.json` | the service password | `~/.config/opencode/service.json` |
| `auth.json` | opencode provider credentials | `~/.local/share/opencode/auth.json` (skips re-login) |
| `mcp-auth.json` | MCP OAuth tokens | `~/.local/share/opencode/mcp-auth.json` |

If this folder is empty on a fresh clone (it will be — it's not in git), install.ps1 still works:
it leaves the placeholder in `opencode.jsonc` and warns, and opencode asks you to log in normally.
