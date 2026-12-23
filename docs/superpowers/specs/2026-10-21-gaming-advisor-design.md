# benny's gaming advisor — design spec

Date: 2026-10-21
Status: approved in chat (design locked 2026-10-21, ledger filled via screenshots)
Author: benny

---

## 1. Purpose

benny becomes a **personal gacha advisor for one player** — not a generic assistant that
happens to know about gacha games. The difference is three things:

1. **It knows his roster** (per account, per server) without him retyping it.
2. **It knows what is live right now** — banners, dates, pity math, free income — via live
   lookup, never from memory.
3. **Its advice is free-only by construction** — a recommendation that requires money is
   not a recommendation; it is a "skip".

## 2. Requirements (from the user, verbatim where it matters)

| # | Requirement | Source |
|---|---|---|
| R1 | "upadate your knowledge on gacha game news and lists" | user |
| R2 | "id really like a personal advisor for my gaming side too" | user |
| R3 | Games: **Genshin, Wuthering Waves, Zenless Zone Zero, Honkai: Star Rail, Arknights: Endfield, Neverness to Everness** | user (matches AGENTS.md roster) |
| R4 | "everything" → ledger + tracker + advisor | user |
| R5 | "just a rough ledger of my character set for each account, and generally a tracker+advisor" | user |
| R6 | **"dont dowim F2P at all times, at any cost, no matter what i wont pay a penny"** | user — HARD RULE |
| R7 | "i have multiple accounts in the same email in a single game, as in one account across each server, but saved under the same email" | user |
| R8 | Freshness = **live lookup every time** (not a static weekly digest) | user |
| R9 | Ledger captured from **screenshots** (vision) | user |
| R10 | game8 and prydwen.gg are approved reference sources | user |

**Derived requirement (R7 → data model):** the ledger key is `game + account`, never
`game`. Account labels are free-form (server names, e.g. `cn`, `global-eu`, `global-amer`).
Account creation date and server are stored because pity rules, beginner-pull rewards,
and banner schedules can differ per server/account.

## 3. Non-goals

- No spending advice, no "top up", no paid-tier suggestions — ever (R6).
- No game-client automation, no account trading/selling, no login-scraping behind auth.
- No per-character min-max spreadsheets. He picks by vibe; the advisor's job is
  "is this a good banner for *you*", not "is this character top 3".
- No paid APIs. Everything is free-tier, public, and fetchable.

## 4. Source routing (verified live 2026-10-21)

**Dead — do not use:** `api.ambr.top` (DNS fail), `api.hakush.in` (DNS fail).

**Fetch path:** `curl.exe` with a desktop browser `User-Agent`, `--max-time 25`, `-L`.
Plain `Invoke-WebRequest` gets **403** from prydwen and game8 (UA-based block); with the
browser UA they return 200. This is the one fetch recipe benny uses.

| Game | Official | Structured/API | Tier & meta | News / schedule |
|---|---|---|---|---|
| Genshin | genshin.hoyoverse.com | `genshin-impact.fandom.com/api.php` | game8, prydwen.gg/genshin-impact/characters | timesaver.gg banner schedule |
| Wuthering Waves | wutheringwaves.kurogames.com | `wuthering-waves.fandom.com/api.php`, wuthering.gg/characters | prydwen.gg/wuthering-waves/tier-list, game8 | game8 banner history |
| ZZZ | zenless.hoyoverse.com | `zenless-zone-zero.fandom.com/api.php` (`Category:Agents`) | prydwen.gg/zenless, game8 | prydwen banners |
| HSR | hsr.hoyoverse.com | `honkai-star-rail.fandom.com/api.php` | game8, prydwen.gg/honkai-star-rail | allthings.how reset dates |
| Endfield | endfield.gryphline.com/en-us/operator | endfield.gryphline.com operator index | endfield.gg/tier-list, endfield.gg/banners | endfield.gg/articles |
| NTE | — | `nevernesstoeverness.fandom.com/api.php` | twistedvoxel.com, game8 | twistedvoxel version posts |

**Fandom API filtering rules** (verified: category listings contain noise):
- Exclude `namespace == 14` (subcategory pages).
- Exclude known junk/placeholder pages (`Apocalypse`, `Achupalla`, `Peach`, `Eris`,
  `Hydra`, `Agent`, `Character`, `…/List`) — keep a per-game blocklist in `games.json`.
- Fandom is a **refresh** route, not the roster source of truth (see §5.3).

## 5. Architecture

### 5.1 Files

| Path | Role | Ships in mod payload | Git-tracked |
|---|---|---|---|
| `~/.config/opencode/gaming/games.json` | generic per-game registry: rosters, sources, F2P facts, routes | **yes** (payload copy) | yes (payload) |
| `~/.config/opencode/gaming/ledger.json` | **personal**: accounts, characters, resources, pity, notes | **no** — created at runtime | no (git-ignored) |
| `~/.config/opencode/gaming/state.json` | live snapshot: banners, dates, income, resets, meta, `as_of` | **no** — created at runtime | no |
| `~/.config/opencode/command/gacha.md` | the `/gacha` command: advisor procedure | **yes** | yes (payload) |
| `~/.config/opencode/plugins/toolbelt.js` | gains the `gacha` tool (9 ops) | **yes** | yes (payload) |
| `memory/shelves/gaming.md` (repo) | doctrine, advice rules, routing, **ledger snapshot** (git backup) | no | yes |

Install flow stays intact: `install.ps1` copies `payload/*` into the config dir. The two
runtime JSON files live in the config dir but **outside** the payload tree, so a mod
reinstall never overwrites the player's roster.

### 5.2 Component responsibilities

```
  /gacha command  ──►  gacha tool (plugin)  ──►  gaming/*.json (local, fast)
        │                      │
        │                      └──► ledger.json / state.json  (structured facts)
        │
        └──► shell: curl.exe + browser UA ──► live pages ──► benny extracts
                        │
                        └──► gacha record  ──► state.json (fresh, with as_of)
```

- **Plugin does NO network I/O.** It is local-only (read/write JSON). Live checks are done
  by benny via shell + `curl.exe` (proven recipe), then written back through
  `gacha record`. Rationale: no hang risk, no UA games inside the plugin, and benny
  (an LLM) is the only thing that can actually parse a 600 KB HTML tier list into facts.
- **Extraction is benny's job**, guided by the command file: fetch → extract → record.

### 5.3 Roster strategy (refinement of the approved design)

Approved design said "roster from live source". Refinement: **seeded local roster + live
refresh.**

- `games.json` carries a curated roster per game (gacha-relevant population: 5★/S-class,
  A-class, notable 4★ support), each with `roster.as_of` date. Seeded from the verified
  research (WuWa 48 verified 5★ + the existing `~/.config/wuwa/characters_detailed.json`
  57-name list; Endfield 35 operators; NTE 13 S-class; Genshin/ZZZ/HSR 5★ lists).
- Why: fandom category listings contain junk and change shape; a curated seed is
  reliable, fast, and offline. Live refresh is available on demand
  (`gacha roster --refresh` → benny hits the fandom API, filters, and patches `games.json`).
- **Self-healing rule:** if a live banner check shows a character not in the roster,
  benny adds them to `games.json` and bumps `roster.as_of`.

### 5.4 Data schemas

**`ledger.json`**
```json
{
  "version": 1,
  "updated_at": "2026-10-21T18:00:00Z",
  "games": {
    "genshin": {
      "accounts": [
        {
          "label": "global-eu",
          "server": "Europe",
          "created": "2025-02-11",
          "ar": 58,
          "characters": ["skirk", "escoffier", "fischl"],
          "resources": { "primogems": 4820, "intertwined_fates": 12 },
          "pity": { "since_5star": 34, "featured_wins": 1, "guaranteed": false },
          "notes": ["pulled escoffier C0 on 10/18"]
        }
      ]
    }
  }
}
```

**`state.json`**
```json
{
  "version": 1,
  "games": {
    "zzz": {
      "as_of": "2026-10-21",
      "version": "3.3 Journey to the Sky",
      "banners": [
        { "phase": "3.3 P1", "from": "2026-10-21", "to": "2026-11-11",
          "characters": ["phoenix", "velina"], "confidence": "official" }
      ],
      "free_income": { "unit": "polychrome", "per_day": 60, "per_cycle": 1440,
                       "source": "community-estimate" },
      "resets": [ { "mode": "Deadly Assault", "every": "14 days", "next": "2026-10-23" } ],
      "meta": [ { "character": "velina", "note": "tier 0 anomaly" } ],
      "sources_used": ["https://zenless.hoyoverse.com/en-us/news/166000"]
    }
  }
}
```

**`games.json` entry**
```json
{
  "id": "genshin",
  "display": "Genshin Impact",
  "family": "HoYoverse",
  "currencies": { "premium": "primogems", "cost_per_pull": 160 },
  "roster": { "as_of": "2026-10-21",
              "characters": [ { "name": "Escoffier", "rarity": 5, "element": "Cryo", "weapon": "Polearm" } ] },
  "routes": { "official": [], "api": [], "tier": [], "news": [], "fandom_blocklist": [] },
  "f2p": { "free_pulls_per_cycle": 86, "endgame": [ { "mode": "Spiral Abyss", "resets": "1st & 16th" } ] }
}
```

Every `state.json` game block carries `as_of` and every income figure carries a
`source` field (`official` | `community-estimate`). **No number enters state.json
without a source label.**

### 5.5 `gacha` tool (plugin, 9 ops)

| Op | Input | Output |
|---|---|---|
| `init` | — | creates `ledger.json` + `state.json` if missing |
| `roster` | `game`, `refresh?` | seeded roster + which accounts own which |
| `find` | `name` | every game containing that character + his ownership |
| `account` | `game` | accounts of a game: label, server, AR, chars, resources, pity |
| `state` | `game?` | live snapshot + `as_of` staleness |
| `record` | `game`, `facts` (json) | merge facts into `state.json`, stamp `as_of` |
| `note` | `game`, `text`, `account?` | append to ledger notes |
| `sources` | `game?` | routing table + exact curl recipe for the user to run |
| `snapshot` | — | write compact ledger summary into repo `memory/shelves/gaming.md` |

Tool returns `{ content: [{ type: "text", text: "…" }] }` — matching the existing
toolbelt convention. Input schemas are plain JSON Schema (V2 plugin API).

### 5.6 `/gacha` command — the advisor loop

Steps, in order:
1. **Classify** the question: roster-gap / pull advice / banner-info / meta / income /
   account-state / new-account-exploit.
2. **Load doctrine** (`memory/shelves/gaming.md`) + his ledger for the relevant game.
3. **Live-check anything volatile** — banners, dates, pity rules, meta, income. Use
   `gacha sources <game>` for the route, fetch with the curl recipe, extract, then
   `gacha record`. Stable facts (character kits, element/weapon) come from the local roster.
4. **Compute the free plan**: pulls affordable, date the next pull lands, which account.
5. **Answer in his voice** — vibe-first, receipts second, plan third, date-stamped last.
6. **Cite** "as of `<date>`" + the sources used. If a fact is a community estimate, say so.

### 5.7 F2P rules (enforced, not aspirational)

1. Never propose spending. No exceptions, no "if you ever feel like…".
2. Every answer ends with the **free route** and **when it becomes affordable**
   (a date and/or a pull count, derived from his free income).
3. A paid-only option gets verdict **"skip"** + the free alternative.
4. New-account exploits are encouraged where they exist:
   - Endfield: 40 free beginner pulls, guaranteed 6★ by 80.
   - NTE: first 50 standard pulls at −20% + one free Standard S-class selector.
5. If his ledger shows a banner he cannot afford before it ends, the answer says so
   **with the date**, and proposes saving for the next one.
6. Free-income figures with `source: community-estimate` are labelled as estimates in
   prose, never stated as fact.

### 5.8 Voice rules

- Fan-friendly and vibe-first, with receipts. He picks by feel, not min-max.
- No lectures, no "optimal rotation", no walls of stats.
- Scored opinions are welcome (he asks for brutal honesty); soft hedging is not.
- One number that matters beats five numbers that don't.
- If the data is unverified or missing, say **"unranked"** / **"no reliable data"**
  instead of inventing a ranking.

### 5.9 Ledger capture (screenshots)

1. He pastes screenshots of the in-game character list (one per account, or one per game
   if he plays one account there).
2. benny reads them with the **vision MCP** (already live) and transcribes names.
3. `gacha note`/`gacha record` writes them into the ledger, keyed by account.
4. He confirms a quick echo-back of the parsed list before it's committed.
5. Rough is acceptable — the ledger only needs to be good enough for pull advice.

### 5.10 Snapshot / backup

`gacha snapshot` writes a compact markdown summary of `ledger.json` into
`memory/shelves/gaming.md` (repo) → git-backed backup. Runs on demand and after
significant ledger changes.

## 6. Error handling

| Situation | Behaviour |
|---|---|
| Source down / 403 | retry once with the browser UA recipe; if still failing, use the last cached value and say "stale — as of `<date>`" |
| Fandom returns junk | apply the filter rules (§4) + per-game blocklist; if the result is unusable, fall back to the seeded roster |
| Unknown game id | list known ids from `games.json`; suggest the closest match |
| Ambiguous character name | show all matches across games with game + element, ask which |
| Ledger missing for a game | report "no account on file", offer to capture via screenshot |
| `state.json` older than ~7 days for a volatile field | mark it stale in the answer |
| AKE tier data does not exist yet | answer "unranked (no reliable tier data yet)" |
| Account label ambiguity | never guess — ask which account, list them |

## 7. Testing & verification

- **Plugin unit tests** (existing `tests/` dir pattern): schema validation for
  ledger/state writes, roster lookup, `find` across games, ownership join, `snapshot`
  output shape, malformed-JSON recovery.
- **Source liveness check**: a script that hits every route in `games.json` with the
  browser UA and reports status + byte size — run once at build, then on demand.
- **F2P lint**: assert no produced recommendation contains spending language
  (checked against a fixed verb list) — a guardrail on benny's own output.
- **End-to-end**: three scripted questions (pull advice, banner info, roster gap) run
  against the real ledger and produce a dated, source-cited, money-free answer.

## 8. Acceptance criteria (the stop condition)

The feature is done when:

1. `gacha` tool is live in opencode with all 9 ops working, and the payload copy is
   in sync with the live config file.
2. `/gacha` is a working command with the advisor loop.
3. His ledger holds **every account across all six games**, captured from screenshots,
   with ownership, resources, and pity.
4. A question like *"should I pull Escoffier on the account with 72 pity?"* returns:
   a dated answer, a pull plan derived from free income, a source citation, and **no
   money option**.
5. A paid-only path returns verdict "skip" + the free alternative.
6. `gacha snapshot` writes a git-tracked backup of the ledger.

## 9. Risks & unknowns

| Risk | Mitigation |
|---|---|
| Community sites restructure pages → extraction breaks | per-source fallback: seeded roster + official page; report staleness honestly |
| Fandom blocks automated traffic | already verified working; if it breaks, official sites carry the load |
| His ledger drifts from reality (he pulls without telling benny) | notes are cheap ("pulled X"); benny asks for a delta at the start of advice |
| Local JSON corrupt | tool validates and repairs from `snapshot` backup |
| Scope creep into min-max spreadsheets | R5 explicitly says "rough ledger + tracker + advisor" |

## 10. Build order

1. `games.json` (seeded registry, 6 games, verified routes) + `init`.
2. `gacha` tool in `toolbelt.js` (9 ops) + tests.
3. `/gacha` command file (advisor loop, doctrine, curl recipe).
4. `memory/shelves/gaming.md` (doctrine + rules).
5. Ledger capture via screenshots → `ledger.json` → `gacha snapshot`.
6. Live-state seeding: run the live checks for all six games → `state.json`.
7. Payload sync (`mod/payload/**`), mod install verification, end-to-end test.

**Next step after this spec is approved:** invoke the `writing-plans` skill to produce the
implementation plan for §10.
