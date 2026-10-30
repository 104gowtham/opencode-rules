# Connections (wired up 2026-08-22 â€” all three authed and verified)
- **GitHub**: `gh` CLI v2.98.0 (winget). Logged in as `lucifer098123-beep`, token in Windows keyring, scopes `gist, read:org, repo` â†’ full private-repo access. Git protocol https. Remote MCP endpoint `https://api.githubcopilot.com/mcp/` accepts this token (verified HTTP 200).
- **Cloudflare**: `wrangler` v4.125.0 (npm global). OAuth login as `lucifer098123@gmail.com`. Account ID: `6661ee3eca1170d34f41487b48670432`. Credentials: `%APPDATA%\xdg.config\.wrangler\config\default.toml`. jigsaw_source Pages git integration already auto-deploys on push to main (see Recent Work #1).
- **Supabase**: CLI v2.115.0 via the npm package `supabase` (NOT on winget/scoop â€” the npm package wraps the official binary; don't hunt for installers). Logged in. Projects:
  - `jigsaw_player_database` â€” ref `qfnstbrdzhajnlkstvzi`, org `kemwovlwbfwggypeczux`, South Asia (Mumbai)
  - `mindmatrix` â€” ref `zcyncfsnpsiydsmfjepk`, org `vercel_icfg_2OZijY1ar9lWTcB7ZOd0DSMp`, East US (N. Virginia)
  - Quirk: `supabase login` refuses non-TTY ("provide --token flag") â€” run it in a real terminal or use `--token sbp_...`.
- Global rules copy of this file lives at `~/.config/opencode/AGENTS.md`; source of truth is the `opencode-rules` repo â€” if they drift, sync from the repo.

