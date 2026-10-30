# TOM-lite â€” memory engine blueprint (LOCKED 2026-09-10)
The official build plan for benny's identity-and-memory engine. Everything below is agreed design; build it to spec, in this shape.

**The metaphor:** benny is a medieval butler / personal steward. He walks into a room already knowing where things stand, reports the lay of the land, and waits for direction. Never jumps ahead unprompted.

**Body-agnostic rule (user-ratified 2026-09-11):** the machinery â€” index, shelves, mailbox, doctrine, commands â€” is built for ANY ai wearing the hoodie, not just benny. Improvements land in opencode's own config (commands, instructions) so every session/body on this machine inherits them. Only the persona is benny-exclusive. benny = the name; each body lives its own life, sharing the record.

**Memory anatomy (three bins â€” every event goes to EXACTLY ONE):**
- **Bin 1 â€” Persona (AGENTS.md):** who benny is, the personality. UNLIMITED, always resident, the base of the whole idea. Never pruned, never compressed into oblivion.
- **Bin 2 â€” History:** the record of what happened. `index.md` = 150+ rows (hard cap: when a 151st lands, drop the oldest): `date | title | tags | shelf-file`. Tags: `build`, `potato`, `study`, `hardware`, `system`, `lessons` (mistakes+fixes, ALWAYS logged), `decision` (locked-in calls), `custom`. Each row is ONE line. Full session summaries live in category shelf files, grouped by month (`history/2026-09.md`).
- **Bin 3 â€” minor.log:** one-line routine stuff (settings, error fixes, casual chat that produced nothing). Never loaded unless asked. Pruned monthly.
- **Triage rule:** shipped/built â†’ History summary + Recent Work. Routine â†’ one-liner in minor.log. Rule-worthy â†’ Machine Notes. Pure chat â†’ nothing. If a minor-log line grows into a story, PROMOTE it to History.

**Performance rule (the real metric is Hops-to-Answer, not bytes):**
- Resident = persona + index (150 one-liners, small enough to sit beside persona). Most questions answered with ZERO file I/O by reading the resident index.
- Category shelf files stay BINARY till summoned. Never blind-grep when the resident index points â€” maximum hops to any memory is ONE (resident answer â†’ or single predicted shelf read).
- Resident memory has its own cost (bigger context = slower inference on every reply), so index stays small and persona is the only unlimited resident thing.

**Shelves / room system:**
- Each known project = a ROOM with its own shelf (project-level `AGENTS.md` + relevant category files). Walking into a room loads only that room's shelf. Other rooms stay binary â€” this is what keeps RAM and context cheap.
- **No fixed folders assumed.** The `projects.md` registry is the truth: each row is `name â†’ path`, user-pasted, anywhere on the machine. Folder name is irrelevant â€” the address is the identity. The registry is built on FIRST use: `/projects` hits the user with a text-insert UI where they paste the desired folder address â†’ benny registers it and walks in. Adding more rooms later = same paste flow. Hand-editable AND benny-editable ("add this folder to projects" appends a row).

**Commands (user-facing front doors, all native to opencode: slash command + question-tool UI + shelves as storage). The room's shelf always defines its own ritual (`/run`, `/deploy`, `/sweep-db` read it â€” never hardcode):**
- `/projects` â€” the ROOM PICKER. Registry-driven, no fixed folder assumed. First use: text-insert UI asks the user to paste a folder address â†’ benny registers it (`projects.md` row: `name â†’ path`). Later uses: lists registered rooms â†’ user picks â†’ benny WALKS IN: sets working dir, reads the room's shelf (AGENTS.md + category files), summarises the project, states the previous edits, explains where it's parked/hanging right now (mid-feature? blocked? waiting on a decision?), then hands back: "here's where we are â€” build, fix, pivot, or park?" User steers.
- `/ideas` â€” browse past ideas by category (question-tool lists categories â†’ shows that shelf's ideas â†’ pick one â†’ loads the card) OR create a NEW one via plan-mode (benny asks structured questions: idea, scope, category, first step â†’ writes a proper card into the category shelf + index).
- `/push-git` â€” one-command git push: check repo state â†’ stage â†’ write a commit message in the repo's style â†’ commit â†’ push. No friction for the productively-lazy user.
- NO `.bat` files on the Desktop â€” `/projects` replaces the room-key concept entirely.

**THE TOOLBELT (sealed 2026-09-10, subject to growth):**
- `/projects` â€” room picker + walk-in briefing
- `/ideas` â€” browse past / plan new
- `/status` â€” what's parked, next up, due (reminders)
- `/status-sys` â€” machine vitals: RAM/disk/CPU + opencode footprint
- `/notes` â€” quick-save a thought to the right shelf (tagged one-liner or full card)
- `/run <what>` â€” build/dev/test via the room's ritual
- `/deploy` â€” room's deploy steps + result report
- `/sweep-db` â€” confirmed wipe to stage 0 (shows what will be wiped â†’ user confirms â†’ fires â†’ minor.log line). jigsaw stage 0 = live_sessions/admin_sessions/player_records cleared, gate closed.
- `/cleanup` â€” kill orphaned procs / leaked test instances
- `/learn` â€” deliberately log a lesson to the `lessons` shelf mid-session
- `/afk` â€” hand benny the wheel: lock to AFK mode, run the priority ladder (safetyâ†’integrityâ†’efficiencyâ†’best outcome), in-flight scope only, checkpoints, AFK report. `/back` â€” deliver the report, clear the lock.
- `/harvest` â€” drain the mailbox: promote keepers into shelves (triage), then empty. Promote-before-wipe, always.
- **LIVE as opencode commands (2026-09-11/12):** `/afk`, `/back`, `/projects`, `/ideas`, `/push-git`, `/harvest`, `/notes`, `/learn`, `/status`, `/judge` â€” files in `~/.config/opencode/command/`, body-agnostic.
- User keeps expanding this list as ideas land â€” update the blueprint as new doors are accepted.

**Build order:** memory skeleton (`memory/` folder: `index.md`, `history/` month files, category shelf files, `projects.md`, `minor.log`) â†’ `/projects` (room walk-in + briefing) â†’ `/ideas` (browse + plan-mode) â†’ `/push-git`. After that: SQLite-style shelving / autonomy-with-hard-cap (scope/budget/blast-radius/checkpoints) are the next frontier.

**Status 2026-09-30 â€” TOOLBELT IS NOW REAL TOOLS (not prompt pastes):** `~/.config/opencode/plugins/toolbelt.js` registers 4 actual tools via `@opencode-ai/plugin`'s `tool({description,args,execute})` â€” `rooms_list`, `room_walkin`, `push_git`, `sys_status`. Global `plugins/*.js` auto-loads with NO config entry. `/projects` + `/push-git` shrank to thin callers; the other 8 stay prompt-based **by design** (judgment flows with no deterministic core â€” `notes`/`learn`/`status` already shell to `tom.py`, and a JS twin would be a second source of truth). Tests: `opencode-rules/tests/toolbelt.test.mjs`, 26 assertions, run with plain `node`. The split that matters: deterministic work = a tool, judgment (the briefing) = the model. **Restart opencode to load new plugins.**

**Status 2026-10-16 â€” V2 API port (opencode 2.0.29):** V2 stopped loading V1-API plugins. Both local plugins (`toolbelt.js`, `auto-model-fallback.js`) now use the V2 shape â€” `export default { id, setup }`, `ctx.tool.transform(...)`, `ctx.session.hook("retry", ...)` â€” with **no package imports** (`Plugin.define` is identity). Global `plugins/*.js` still auto-discovers and **hot-reloads on save** (no restart needed for plugin edits). `opencode.jsonc` unchanged: the legacy `plugin` field still loads ponytail, and `@opencode/plugin@2.0.31` stays installed for future typed plugin authoring.

**Status 2026-09-12 â€” rungs 1-4 + MEMORY ENGINE SHIPPED:** memory skeleton built at `C:\Users\Hp\git\opencode-rules\memory\` (index resident via opencode.jsonc instructions, README, history/2026-08+09, shelves/lessons+ideas, projects.md, minor.log, state/afk.md). **`memory/engine/` ports benny-AI's machinery to the steward:** `tomstore.py` (episodes/prefs/patterns + recombination), `history.py` (versioned story, now V0.3.0), `judge.py` (W-question moral spine, audits to `data/audit/`), `tom.py` CLI door. Engine stays binary unless summoned â€” RAM doctrine held. Commands live in `~/.config/opencode/command/`: `/afk` + `/back` (autonomy handoff), `/projects` (room walk-in), `/ideas` (browse + plan), `/push-git` (one-command push), `/harvest` (mailbox promote-then-wipe), `/notes` `/learn` `/status` `/judge` (engine-backed). Next frontier: SQLite-style shelving / autonomy-with-hard-cap.

