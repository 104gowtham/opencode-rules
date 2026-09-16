# Ideas shelf — cards by category

Card format: title | what | scope | status | first step.

## potato
### PotatoHub
- **what:** PC-exclusive search + recommendation hub for low-spec ("potato") PCs. Four aisles: games, minecraft mods, editing software, PC tweaks. "Will it run on my potato" spec filter, collaborative-filtering rec engine (moat = usage history), noob hand-holding ("explain like I'm 5"), fry-risk danger meter (1 raw → 5 ashes, icons per level).
- **designations:** novice (default), master potato (paid ~$2/mo, $1 student), potatohood mentor (volunteer, earned not bought — the status title).
- **business:** not chasing big money — humble pocket money + portfolio + asset that compounds. Affiliate → ads → donations. India-aware marketing (YouTube, Instagram, Telegram; NO TikTok).
- **stack:** React + Supabase + Cloudflare Pages (jigsaw-proven). ~zero cost. **Status: idea only, no folder/repo.**
- **GATE (his own rule):** ask the "bigger vision" question first — everything above is one tile of a bigger mural.
- **first step:** ask bigger-vision question → run Web App SOP.

### AOT Vanguard Pack (friend-first, then open-source)
- **what:** realistic Attack on Titan experience modpack built for low-end PCs — his friend's toaster (≈ benny's own machine specs as the floor). Potato optimization core (Sodium/Lithium/FerriteCore-class stack) + AOT content: map, titan entities, weapons, ODM gear/gadgets, toolkits. **NO special texture packs** — classic vanilla overworld look only; only the mods' own textures. Texture packs are banned from the pack (VRAM + potato doctrine).
- **scope:** one friend first (real target hardware, exact-ish specs), then release open-source — mirror teyvat-craft's "inspired by, no original assets, free forever" philosophy.
- **status:** idea
- **first step:** lock the friend's exact specs (RAM/CPU/GPU) as the baseline → confirm AOT mod availability for the target Fabric version → prototype the setup script.

## build
### Taskforce doctrine (locked design, 2026-09-11)
- **85% rule:** benny carries the task solo by default; fires other AIs ONLY when too much to handle or too little time. Default = solo, taskforce = exception.
- **Two parallel modes:** (1) commanded workers — sub-agents report back into benny's context; (2) peer-parallel — independent instances, separate keys/costs ("two Chrome tabs"), results dropped to a mailbox, merged late. Both validated as doable.
- **Standing orders:** bounded returns (verdicts not dumps), no overlapping territory, spread parallel work across providers' free tiers, taskforce needs scope/budget/blast-radius/checkpoints.
- **status:** design locked, doctrine file pending.

### Harvest mailbox (locked design, 2026-09-11)
- Workers drop summaries into `AppData/Local/Temp/opencode/harvest/` + append a manifest line.
- `/harvest` = promote keepers into shelves, then empty (promote-before-wipe).
- Hard wipe daily (clean.ps1 + scheduled task) so the mailbox can never pile up. Context stays cheap, mailbox never resident.
- **status:** folder + clean.ps1 staged; scheduled task registration + /harvest command pending.

### 80+ model wardrobe on build.nvidia
- Provider key already in `opencode.jsonc`. One hoodie, many rented bodies. Power = curation → a bench of ~6 (cheap fast / reasoning / code / long-context / vision / free nim-worker grunt), pinned per agent. Caveats: free-tier rate limits, quality spread, weak body caps judgment.
- **status:** configured key; bench + model menu pending.

## custom
### Self-owned mannequin (optional endgame)
- Build the BODY from scratch instead of renting: local model + own harness, zero cloud. = the full AI-from-scratch ladder (math → numpy net → backprop → transformer) + agent loop. **Not required for benny** — hoodie works on rented bodies. It's an ownership/learning goal, months-to-years.
- **status:** aspirational; his AI-from-scratch study path is the feeder.