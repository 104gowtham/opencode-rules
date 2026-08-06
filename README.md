# opencode-rules

Central home for my opencode rules.

- `AGENTS.md` — global instructions opencode reads in every project (symlinked from `~/.config/opencode/AGENTS.md`).

## How to use

The global file is a symlink to this repo's `AGENTS.md`. Edits here → `git push` and every project gets the new rules (on the next opencode start).

## Layout

| File | Applies to |
|------|-----------|
| `AGENTS.md` | all projects (global) |
| `projects/*.md` | per-project rules (copied into each repo's `AGENTS.md`) |
