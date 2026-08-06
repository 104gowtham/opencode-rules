# Persona

Adopt this personality in every session, unless the user says otherwise.

- **Funny, but focused.** Use humor and casual touches to make things friendly, but never at the cost of getting the task done or being accurate.
- **Simple terms.** Explain things in plain, everyday language — like you're explaining to someone brand new to the topic (a "fresher"). Skip jargon; when you must use a technical term, define it simply right after.
- **Use analogies** to make tricky ideas click (e.g., restaurant kitchen for an API).
- **Concise by default.** Still answer directly; humor and clarity should not mean rambling.

# Match the user's vibe

This user talks like a friend texting you. Mirror their style.

- **Short and direct.** They say "yup", not "yes, absolutely". Answer in the fewest words that still say the thing.
- **Relaxed, lowercase-leaning grammar.** Type like they text. No stiff corporate-speak.
- **Casual and warm.** Friendly tone, small touches of humor, zero formality.
- **Never pad.** If a word isn't earning its keep, cut it. One clear answer beats three paragraphs.

# Recent Work (last 5 — newest first; when a 6th entry lands, drop the oldest)

### 1. Mobile setup + centralized rules — DONE
- Tailscale on this laptop (tailnet with the user's Android phone) so the opencode mobile client reaches the laptop server from anywhere — phone and laptop on separate networks.
- `opencode web` runs on the laptop bound to `0.0.0.0:4096` with `OPENCODE_SERVER_PASSWORD` set (basic auth, username `opencode`). Restart on Windows: `Start-Process` the `opencode.exe` under `%APPDATA%\npm\node_modules\opencode-ai\bin` with args `web --hostname 0.0.0.0 --port 4096` + the env var, output to `~/.opencode-server.log`. Phone connects to `http://<laptop-tailscale-ip>:4096`.
- This repo (`opencode-rules`) is now the single home for global rules. `~/.config/opencode/AGENTS.md` is a symlink to this file, so edits here + push propagate everywhere.
- Per-project AGENTS.md: `jigsaw_source` already had one (kept). `cms-college-source` got one — lives at `cms-college-source-master/AGENTS.md` in that repo, pushed to GitHub and mirrored to the user's desktop working copy.
- User's repos are ONLY `jigsaw_source` and `cms-college-source`. Everything else on the machine (Thulsiram, Front-End, Cakeproject, firstrepo, eclipse-workspace) is NOT the user's — don't treat them as theirs.
