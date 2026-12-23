---
description: Pick a project room — walk in, load its shelf, get the lay of the land.
agent: build
---

Real tools exist for the mechanical parts. Use them; don't hand-roll.

**1. Resolve the room.**
- User named a room → call `room_walkin` with that name straight away.
- User didn't → call `rooms_list`, show the rooms, let them pick via the question tool.
- If `room_walkin` says it **matches 2+ rooms and won't guess** — it hands you the candidates. Show them as question-tool options and wait. Never break the tie yourself.
- The tool needs no guessing from you. It refuses retired/missing rooms itself.

**2. Brief the user, then stop.** `room_walkin` returns FACTS: shelf contents, branch, last 10 commits, working tree. Your job is the read, not the scraping:
- what the project is (one or two lines, plain)
- where it is RIGHT NOW — mid-feature? blocked? parked? waiting on a decision? clean? Say which, from the evidence.
- what the previous edits were (from the shelf + the commit list)
- then hand back: "here's where we are — build, fix, pivot, or park?"

Never jump ahead unprompted. This is a butler's walk-in, not a takeover.

**First-use flow.** Room not in the registry → ask the user to paste the folder path, add a row to `memory/projects.md` (`| name | path | status |`), then walk in with the raw path.
