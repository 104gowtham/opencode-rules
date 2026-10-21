# Gaming Advisor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn benny into a personal gacha advisor that knows the player's per-account rosters, tracks live banners/pity/free income, and answers every pull question with a dated, source-cited, money-free plan across six games.

**Architecture:** A deterministic data layer (`plugins/gaming-lib.mjs`) owns three JSON files under `~/.config/opencode/gaming/`: a generic `games.json` (six games: routes, currencies, F2P rules, rosters — ships in the mod payload), and two runtime files `ledger.json` (the player's accounts/characters/resources/pity) and `state.json` (live banner snapshots stamped `as_of`). The `gacha` tool in the existing `plugins/toolbelt.js` exposes that data locally; the plugin does **no** network I/O. Live checks are done by benny via `curl.exe` with a desktop browser User-Agent, then written back with `gacha record`. A `/gacha` command file encodes the advisor loop and the F2P doctrine; `memory/shelves/gaming.md` holds the doctrine and a git-backed snapshot of the ledger.

**Tech Stack:** plain ESM JavaScript (Bun runtime for the plugin, Node for tests — both load `.mjs` natively), `node:fs` only, no dependencies, no framework. Tests follow the existing `tests/mod.test.mjs` style (plain `node <file>`, hand-rolled `ok()` harness).

**Spec:** `docs/superpowers/specs/2026-10-21-gaming-advisor-design.md`

## Global Constraints

- **F2P is absolute.** No output may ever propose spending money. A paid-only option is answered with verdict `skip` + the free alternative. (Spec R6, §5.7)
- **The ledger key is `game + account`, never `game`.** The player runs multiple accounts per game (one per server, same email). (Spec R7)
- **The plugin performs zero network I/O.** Live checks run through `curl.exe` with a desktop browser UA, because plain `Invoke-WebRequest` gets 403 from prydwen.gg and game8.co.
- **Dead domains, never referenced:** `api.ambr.top`, `api.hakush.in` (DNS failure, verified 2026-10-21).
- **No number enters `state.json` without a source label** — `source: "official" | "community-estimate"`. Estimates are phrased as estimates in prose.
- **Every volatile fact carries `as_of`.** Data older than 7 days is marked stale in output, never presented as current.
- **The personal ledger never ships in the mod payload.** `mod/payload/gaming/` contains `games.json` only; `ledger.json` and `state.json` are created at runtime in the config dir and survive mod reinstalls.
- **Plugin files hot-reload on save.** After editing `gaming-lib.mjs`, touch `toolbelt.js` so the plugin re-imports the lib.
- **Payload mirror discipline:** `mod/payload/` is a byte-identical mirror of the live config dir. The repo copy is canonical; edits land in `mod/payload/**` first, then get copied to `~/.config/opencode/**`. `tests/mod.test.mjs` asserts byte-identity for `AGENTS.md` — extend it to the new files.
- **Repo:** `C:/Users/Hp/git/opencode-rules` (branch `main`, commits use conventional prefixes: `feat:`, `docs:`, `test:`, `fix:`).
- **Live config:** `C:/Users/Hp/.config/opencode`.

## Review Focus

Five input classes the spec implies that a naive implementation gets wrong. Each has a test pinned to the task that owns the code.

1. **A corrupt or hand-edited `ledger.json`.** The tool must not crash *and* must not silently return an empty ledger — an empty ledger reads as "he owns nothing", which silently produces wrong pull advice. Expected: report the corruption, point at the git snapshot, keep serving `state.json`.
2. **The same character owned on one account but not the other.** Ownership is per account. Expected: `account` output shows the character on the owning account only, and any pull recommendation names the specific account label.
3. **A character name that exists in two games.** Expected: `find` returns every game that has it and never picks one silently.
4. **A `state.json` entry older than 7 days.** Expected: output marks it stale ("as of <date>, 12 days old — verify before acting"), rather than presenting a stale banner as current.
5. **A banner the player cannot afford before it ends.** Expected: the answer states the shortfall and the date the free route becomes viable, never a purchase suggestion.

---

## File Structure

| Path | Responsibility | Task |
|---|---|---|
| `mod/payload/gaming/games.json` | generic per-game registry: routes, currencies, F2P rules, aliases, blocklists, rosters | 1, 2 |
| `mod/payload/plugins/gaming-lib.mjs` | all deterministic logic: JSON store, game resolution, roster lookup, ownership, facts merge, snapshot render | 1, 3, 4, 5 |
| `mod/payload/plugins/toolbelt.js` | registers the `gacha` tool (9 ops) that wraps the lib | 3, 4, 5 |
| `mod/tools/seed-roster.mjs` | pulls character lists from the fandom APIs, filters junk, merges curated seeds into `games.json` | 2 |
| `mod/tools/f2p-lint.mjs` | smoke test over benny's own output: flags imperative purchase language | 6 |
| `mod/payload/command/gacha.md` | the `/gacha` command: advisor loop, doctrine, curl recipe | 6 |
| `memory/shelves/gaming.md` | doctrine, advice rules, routing, git-backed ledger snapshot | 5 |
| `mod/install.ps1` | copies `payload/gaming` → `config/gaming`; creates the dir | 7 |
| `mod/manifest.json` | install entry + verify list for the new tool/command | 7 |
| `tests/gaming.test.mjs` | unit tests for the lib + roster/f2p assertions | 1–6 |
| `tests/mod.test.mjs` | extended: payload mirror integrity, 12 slash commands, `gaming/` dir | 7 |

---

### Task 1: Data layer foundation — `games.json` + the store

**Files:**
- Create: `mod/payload/gaming/games.json`
- Create: `mod/payload/plugins/gaming-lib.mjs`
- Test: `tests/gaming.test.mjs`

**Interfaces:**
- Consumes: nothing (first task).
- Produces (from `gaming-lib.mjs`):
  - `gamingDir(): string` — resolution order: `process.env.TOM_GAMING_DIR` → `<lib dir>/../gaming` if it holds `games.json` → `C:/Users/Hp/.config/opencode/gaming`.
  - `gamesPath(): string`, `ledgerPath(): string`, `statePath(): string`
  - `readJson(file, fallback): any`, `writeJson(file, data): void`
  - `loadGames(): object`, `saveGames(obj): void`
  - `loadLedger(): object`, `saveLedger(obj): void`
  - `loadState(): object`, `saveState(obj): void`
  - `norm(s): string` — lowercase alphanumeric-only slug
  - `findGame(games, q): { id, ...game } | { ambiguous: [{id,display}] } | null`

- [ ] **Step 1: Write the failing test**

Create `tests/gaming.test.mjs`:

```js
// gaming data layer tests — run: node tests/gaming.test.mjs
import { readFileSync, existsSync, mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = mkdtempSync(join(tmpdir(), "benny-gaming-"));
process.env.TOM_GAMING_DIR = tmp;

const { gamingDir, readJson, writeJson, loadGames, loadLedger, saveLedger,
        loadState, saveState, norm, findGame } =
  await import(join(root, "mod", "payload", "plugins", "gaming-lib.mjs"));

let pass = 0, fail = 0;
const ok = (c, m) => (c ? (pass++, console.log("  ok   " + m)) : (fail++, console.log("  FAIL " + m)));

// --- games.json is the shipped registry ---------------------------------
console.log("games registry");
const games = JSON.parse(readFileSync(join(root, "mod", "payload", "gaming", "games.json"), "utf8"));
const ids = Object.keys(games.games ?? {});
ok(ids.length === 6, "six games registered: " + ids.join(", "));
for (const need of ["genshin", "wuwa", "zzz", "hsr", "endfield", "nte"])
  ok(ids.includes(need), "has " + need);
for (const [id, g] of Object.entries(games.games ?? {})) {
  ok(typeof g.display === "string" && g.display.length > 0, id + " has a display name");
  ok(Array.isArray(g.routes?.tier) && g.routes.tier.length > 0, id + " has tier routes");
  ok(Array.isArray(g.routes?.official) || Array.isArray(g.routes?.api), id + " has a primary source route");
  ok(g.currencies?.cost_per_pull > 0, id + " knows its pull cost");
  const blob = JSON.stringify(g);
  ok(!/api\.ambr\.top|api\.hakush\.in/.test(blob), id + " references no dead domain");
  ok(/prydwen\.gg|game8\.co/.test(blob), id + " references prydwen or game8");
}
ok(games.games.ake === undefined && games.games.endfield.f2p.free_pulls_per_cycle === 40,
  "endfield carries its 40 free beginner pulls");
ok(games.games.nte.f2p.hard_guarantee_pulls === 90, "NTE carries its 90-pull S-class guarantee");
ok(games.games.nte.f2p.pity_carries_between_boards === true, "NTE pity carries between boards");
ok(games.games.endfield.f2p.rate_up_leaves_pool_after === 3, "endfield rate-up leaves the pool after 3 chartered banners");
ok(games.games.endfield.f2p.token_every_pulls === 240, "endfield token every 240 pulls");

// --- the store -----------------------------------------------------------
console.log("json store");
ok(gamingDir() === tmp, "gamingDir honours TOM_GAMING_DIR");
writeJson(join(tmp, "x.json"), { a: 1 });
ok(readJson(join(tmp, "x.json"), null).a === 1, "writeJson -> readJson round-trips");
ok(readJson(join(tmp, "missing.json"), { d: 2 }).d === 2, "readJson falls back on a missing file");
writeFileSync(join(tmp, "bad.json"), "{ not json");
ok(readJson(join(tmp, "bad.json"), { d: 3 }).d === 3, "readJson falls back on corrupt JSON");

// --- ledgers -------------------------------------------------------------
console.log("ledger store");
saveLedger({ version: 1, games: { genshin: { accounts: [{ label: "eu", characters: ["skirk"] }] } } });
ok(loadLedger().games.genshin.accounts[0].label === "eu", "ledger round-trips");
ok(loadLedger().version === 1, "ledger carries a version");
saveState({ version: 1, games: {} });
ok(Object.keys(loadState().games).length === 0, "state round-trips");

// --- game resolution -----------------------------------------------------
console.log("game resolution");
const g = games.games;
ok(findGame(g, "genshin").id === "genshin", "exact id resolves");
ok(findGame(g, "Genshin Impact").id === "genshin", "display name resolves");
ok(findGame(g, "zzz").id === "zzz", "alias resolves");
ok(findGame(g, "nte").id === "nte", "nte alias resolves");
ok(findGame(g, "wuw").id === "wuwa", "wuw alias resolves");
ok(findGame(g, "endfield").id === "endfield", "endfield alias resolves");
ok(findGame(g, "totally-not-a-game") === null, "unknown game returns null");
const amb = findGame(g, "star");
ok(amb && amb.ambiguous && amb.ambiguous.length >= 2, "ambiguous query returns candidates, not a pick");

// --- normalisation -------------------------------------------------------
console.log("normalisation");
ok(norm("Yumemizuki Mizuki") === "yumemizukimizuki", "norm strips spaces and case");
ok(norm("Nekomata (Nekomiya)") === "nekomatanekomiya", "norm strips punctuation");

console.log("\n" + pass + " passed, " + fail + " failed");
rmSync(tmp, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node tests/gaming.test.mjs`
Expected: FAIL — `ERR_MODULE_NOT_FOUND` for `mod/payload/plugins/gaming-lib.mjs`.

- [ ] **Step 3: Create `mod/payload/gaming/games.json`**

Create the directory `mod/payload/gaming/` and write `games.json`:

```json
{
  "version": 1,
  "as_of": "2026-10-21",
  "notes": "Generic per-game registry. Ships with the mod. Personal data lives in ledger.json/state.json, which are NOT in this file.",
  "games": {
    "genshin": {
      "display": "Genshin Impact",
      "family": "HoYoverse",
      "aliases": ["genshin", "gi", "原神"],
      "currencies": { "premium": "primogems", "pull": "Wish", "cost_per_pull": 160 },
      "f2p": {
        "free_pulls_per_cycle": 86,
        "cycle_days": 42,
        "income_source": "community-estimate",
        "endgame": [
          { "mode": "Spiral Abyss", "resets": "1st & 16th of each month", "reward": "800 primogems per 12-star clear" },
          { "mode": "Imaginarium Theater", "resets": "seasonal — next Hydro/Cryo/Anemo season", "reward": "seasonal" },
          { "mode": "Stygian Onslaught", "resets": "monthly", "reward": "~450 primogems per cycle" }
        ]
      },
      "routes": {
        "official": ["https://genshin.hoyoverse.com/en/news"],
        "api": [{ "name": "fandom", "url": "https://genshin-impact.fandom.com/api.php", "category": "Characters" }],
        "tier": ["https://www.prydwen.gg/genshin-impact/characters", "https://game8.co/games/Genshin-Impact/archives/297465"],
        "news": ["https://timesaver.gg/blog/genshin-banner-schedule-october-2026"]
      },
      "fandom_blocklist": ["Character", "Apocalypse", "Achupalla", "List"],
      "roster": { "as_of": null, "characters": [] }
    },
    "wuwa": {
      "display": "Wuthering Waves",
      "family": "Kuro Games",
      "aliases": ["wuwa", "wuw", "wuthering waves", "鸣潮"],
      "currencies": { "premium": "astrite", "pull": "Convenient Store", "cost_per_pull": 160 },
      "f2p": {
        "free_pulls_per_cycle": null,
        "cycle_days": 28,
        "income_source": "unverified — compute from ToA/Endstate income at time of use",
        "endgame": [
          { "mode": "Tower of Adversity", "resets": "Hazard Zone every ~28 days", "reward": "~800 astrite per cycle" },
          { "mode": "Whimpering Wastes", "resets": "Forbidden Waters per cycle", "reward": "~800 astrite per cycle" },
          { "mode": "Endstate Matrix", "resets": "4-version cycle", "reward": "~400 astrite per cycle" }
        ]
      },
      "routes": {
        "official": ["https://wutheringwaves.kurogames.com/en/main/news"],
        "api": [
          { "name": "fandom", "url": "https://wuthering-waves.fandom.com/api.php", "category": "Characters" },
          { "name": "wuthering.gg", "url": "https://wuthering.gg/characters", "kind": "html" }
        ],
        "tier": ["https://www.prydwen.gg/wuthering-waves/tier-list", "https://game8.co/games/Wuthering-Waves/archives/494979"],
        "news": ["https://game8.co/games/Wuthering-Waves/archives/494979"]
      },
      "fandom_blocklist": ["Peach", "Eris", "Hydra", "List", "Character"],
      "roster": { "as_of": null, "characters": [] }
    },
    "zzz": {
      "display": "Zenless Zone Zero",
      "family": "HoYoverse",
      "aliases": ["zzz", "zenless", "zenless zone zero", "绝区零"],
      "currencies": { "premium": "polychrome", "pull": "W-Engine Banner", "cost_per_pull": 300 },
      "f2p": {
        "free_pulls_per_cycle": 1440,
        "cycle_days": 14,
        "income_source": "community-estimate",
        "endgame": [
          { "mode": "Deadly Assault", "resets": "every other Friday (staggered)", "reward": "~300 polychrome per clear" },
          { "mode": "Shiyu Defense", "resets": "Critical Node, staggered", "reward": "~780 polychrome per clear" },
          { "mode": "Hollow Zero / Notorious Hunt", "resets": "weekly", "reward": "~160 polychrome per week" }
        ]
      },
      "routes": {
        "official": ["https://zenless.hoyoverse.com/en-us/news"],
        "api": [{ "name": "fandom", "url": "https://zenless-zone-zero.fandom.com/api.php", "category": "Agents" }],
        "tier": ["https://www.prydwen.gg/zenless/banners", "https://game8.co/games/Zenless-Zone-Zero/archives/435685"],
        "news": ["https://zenless.hoyoverse.com/en-us/news"]
      },
      "fandom_blocklist": ["Agent", "List", "Character"],
      "roster": { "as_of": null, "characters": [] }
    },
    "hsr": {
      "display": "Honkai: Star Rail",
      "family": "HoYoverse",
      "aliases": ["hsr", "honkai", "honkai star rail", "崩铁"],
      "currencies": { "premium": "stellar jade", "pull": "Warps", "cost_per_pull": 300 },
      "f2p": {
        "free_pulls_per_cycle": null,
        "cycle_days": 42,
        "income_source": "unverified — sum MoC/PF/AS/ASh cleared rewards at time of use",
        "endgame": [
          { "mode": "Memory of Chaos", "resets": "42-day phases, Monday 04:00 server time", "reward": "stellar jade" },
          { "mode": "Apocalyptic Shadow", "resets": "42-day phases", "reward": "stellar jade" },
          { "mode": "Pure Fiction", "resets": "42-day phases", "reward": "800 + 100 Starward per full clear" },
          { "mode": "Anomaly Arbitration", "resets": "42-day phases", "reward": "stellar jade" }
        ]
      },
      "routes": {
        "official": ["https://hsr.hoyoverse.com/en-us/news"],
        "api": [{ "name": "fandom", "url": "https://honkai-star-rail.fandom.com/api.php", "category": "Characters" }],
        "tier": ["https://game8.co/games/Honkai-Star-Rail/archives/408381", "https://www.prydwen.gg/honkai-star-rail/characters"],
        "news": ["https://allthings.how/honkai-star-rail-4-6-endgame-mode-release-dates"]
      },
      "fandom_blocklist": ["List", "Character"],
      "roster": { "as_of": null, "characters": [] }
    },
    "endfield": {
      "display": "Arknights: Endfield",
      "family": "Gryphline",
      "aliases": ["endfield", "ake", "arknights endfield", "明日方舟"],
      "currencies": { "premium": "headhunting permits / Oroberyl", "pull": "Headhunting", "cost_per_pull": null },
      "f2p": {
        "free_pulls_per_cycle": 40,
        "cycle_days": null,
        "income_source": "official",
        "free_pulls_per_cycle_note": "40 free beginner pulls in New Horizons Headhunting (starter banner), one-time per account",
        "hard_guarantee_pulls": 80,
        "independent_5050": true,
        "rate_up_leaves_pool_after": 3,
        "token_every_pulls": 240,
        "endgame": []
      },
      "routes": {
        "official": ["https://endfield.gryphline.com/en-us/operator", "https://endfield.gryphline.com/en-us/news"],
        "api": [{ "name": "endfield.gg", "url": "https://endfield.gg/banners", "kind": "html" }],
        "tier": ["https://endfield.gg/tier-list"],
        "news": ["https://endfield.gg/articles"]
      },
      "fandom_blocklist": ["List", "Character"],
      "tier_data_status": "none — game too new for reliable community tier data; answer 'unranked'",
      "roster": { "as_of": null, "characters": [] }
    },
    "nte": {
      "display": "Neverness to Everness",
      "family": "Hotta Studio / Perfect World Games",
      "aliases": ["nte", "neverness", "neverness to everness"],
      "currencies": { "premium": "annulith", "pull": "Scarborough Fair", "cost_per_pull": 160 },
      "f2p": {
        "free_pulls_per_cycle": null,
        "cycle_days": null,
        "income_source": "official",
        "hard_guarantee_pulls": 90,
        "hard_guarantee_is_featured": true,
        "pity_carries_between_boards": true,
        "first_50_pulls_discount": 0.2,
        "free_selector": "Puka Membership (City Tycoon Lv16) grants 2 S-Class Standard selectors; first 50 standard pulls carry a one-time free Standard S-class selector",
        "free_character": "Chiz is obtainable free via City Tycoon",
        "endgame": []
      },
      "routes": {
        "official": ["https://nevernesstoeverness.com"],
        "api": [{ "name": "fandom", "url": "https://nevernesstoeverness.fandom.com/api.php", "category": "Characters" }],
        "tier": ["https://twistedvoxel.com/neverness-to-everness-version-14/", "https://game8.co/games/Neverness-to-Everness"],
        "news": ["https://twistedvoxel.com/neverness-to-everness-version-14/"]
      },
      "fandom_blocklist": ["List", "Character"],
      "roster": { "as_of": null, "characters": [] }
    }
  }
}
```

- [ ] **Step 4: Create `mod/payload/plugins/gaming-lib.mjs`**

```js
// gaming-lib.mjs — the deterministic layer behind the `gacha` tool.
// Pure data functions over three JSON files. NO network, NO opencode imports.
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const here = path.dirname(fileURLToPath(import.meta.url))

export function gamingDir() {
  if (process.env.TOM_GAMING_DIR) return process.env.TOM_GAMING_DIR
  const sibling = path.join(here, "..", "gaming")
  if (fs.existsSync(path.join(sibling, "games.json"))) return sibling
  return "C:/Users/Hp/.config/opencode/gaming"
}
export const gamesPath = () => path.join(gamingDir(), "games.json")
export const ledgerPath = () => path.join(gamingDir(), "ledger.json")
export const statePath = () => path.join(gamingDir(), "state.json")

export function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"))
  } catch {
    return fallback
  }
}
export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n", "utf8")
}

export const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "")

export const EMPTY_LEDGER = { version: 1, updated_at: null, games: {} }
export const EMPTY_STATE = { version: 1, games: {} }

export const loadGames = () => readJson(gamesPath(), { version: 1, games: {} })
export const saveGames = (o) => writeJson(gamesPath(), o)
export const loadLedger = () => readJson(ledgerPath(), structuredClone(EMPTY_LEDGER))
export const saveLedger = (o) => writeJson(ledgerPath(), o)
export const loadState = () => readJson(statePath(), structuredClone(EMPTY_STATE))
export const saveState = (o) => writeJson(statePath(), o)

// A game id resolves by exact id, then display name, then alias/fuzzy.
// Ambiguity is returned, never guessed (same rule as room_walkin).
export function findGame(games, q) {
  const key = String(q ?? "").trim().toLowerCase()
  if (!key) return null
  const all = Object.entries(games?.games ?? {})
  const exact = all.find(([id]) => id === key)
  if (exact) return { id: exact[0], ...exact[1] }
  const disp = all.filter(([, g]) => String(g.display ?? "").toLowerCase() === key)
  if (disp.length === 1) return { id: disp[0][0], ...disp[0][1] }
  const alias = all.filter(([, g]) => (g.aliases ?? []).some((a) => a.toLowerCase() === key))
  if (alias.length === 1) return { id: alias[0][0], ...alias[0][1] }
  const fuzzy = all.filter(([id, g]) => id.includes(key) || String(g.display ?? "").toLowerCase().includes(key))
  if (fuzzy.length === 1) return { id: fuzzy[0][0], ...fuzzy[0][1] }
  if (fuzzy.length > 1) return { ambiguous: fuzzy.map(([id, g]) => ({ id, display: g.display })) }
  return null
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `node tests/gaming.test.mjs`
Expected: PASS — all assertions green ("N passed, 0 failed").

- [ ] **Step 6: Commit**

```bash
git add mod/payload/gaming/games.json mod/payload/plugins/gaming-lib.mjs tests/gaming.test.mjs
git commit -m "feat(gaming): game registry + json data layer for the gacha advisor"
```

---

### Task 2: Roster seeding — pull real character lists, filter the junk

**Files:**
- Create: `mod/tools/seed-roster.mjs`
- Modify: `mod/payload/gaming/games.json` (fills each `roster.characters`)
- Test: `tests/gaming.test.mjs`

**Interfaces:**
- Consumes: `games.json` (routes + blocklists) from Task 1.
- Produces: `roster.characters[]` per game — `{ name, rarity?, element?, weapon?, source }`. Also exports `filt()` and `parseFandom()` for testing.

- [ ] **Step 1: Write the failing test**

Append to `tests/gaming.test.mjs` (before the summary print):

```js
// --- roster seeding ------------------------------------------------------
console.log("rosters");
const { parseFandom, filt } = await import(join(root, "mod", "tools", "seed-roster.mjs"));
const junk = JSON.parse('{"query":{"categorymembers":[{"pageid":1,"ns":0,"title":"Escoffier"},{"pageid":2,"ns":14,"title":"Playable Characters"},{"pageid":3,"ns":0,"title":"Apocalypse"},{"pageid":4,"ns":0,"title":"Escoffier"}]}}');
const parsed = parseFandom(junk);
ok(parsed.includes("Escoffier"), "fandom parse keeps a real character");
ok(!parsed.includes("Apocalypse"), "fandom parse drops blocklisted junk");
ok(!parsed.includes("Playable Characters"), "fandom parse drops subcategory pages");
ok(parsed.length === 1, "fandom parse de-duplicates");
ok(filt(["Escoffier", "Apocalypse"], ["Apocalypse"]).length === 1, "filt drops blocklist hits");

for (const [id, g] of Object.entries(games.games ?? {})) {
  ok(Array.isArray(g.roster?.characters), id + " has a roster array");
  ok(g.roster.characters.length > 0, id + " roster is seeded (" + g.roster.characters.length + " entries)");
  ok(!!g.roster.as_of, id + " roster is stamped as_of");
  ok(g.roster.characters.every((c) => typeof c.name === "string" && c.name.length > 0), id + " roster entries are named");
  const names = g.roster.characters.map((c) => norm(c.name));
  ok(new Set(names).size === names.length, id + " roster has no duplicate names");
}
ok(games.games.wuwa.roster.characters.length >= 40, "wuwa roster is substantial");
ok(games.games.endfield.roster.characters.length >= 25, "endfield roster is substantial");
ok(games.games.nte.roster.characters.length >= 10, "nte roster is substantial");
ok(games.games.genshin.roster.characters.length >= 25, "genshin roster is substantial");
ok(games.games.zzz.roster.characters.length >= 25, "zzz roster is substantial");
ok(games.games.hsr.roster.characters.length >= 25, "hsr roster is substantial");
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node tests/gaming.test.mjs`
Expected: FAIL — `ERR_MODULE_NOT_FOUND` for `mod/tools/seed-roster.mjs`.

- [ ] **Step 3: Create `mod/tools/seed-roster.mjs`**

```js
// seed-roster.mjs — fills games.json rosters from the fandom MediaWiki APIs.
// Run: node mod/tools/seed-roster.mjs [--offline]
// Filter rules: drop subcategory pages (ns 14), drop the per-game blocklist,
// de-duplicate by normalised name.
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const here = path.dirname(fileURLToPath(import.meta.url))
const gamesPath = path.join(here, "..", "payload", "gaming", "games.json")
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

export const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "")

// Drop blocklist hits (case-insensitive, exact match on the title).
export function filt(names, blocklist) {
  const bad = new Set((blocklist ?? []).map(norm))
  return [...new Set(names)].filter((n) => !bad.has(norm(n)))
}

// Pull category members out of a fandom MediaWiki response.
export function parseFandom(json) {
  const members = json?.query?.categorymembers ?? []
  return filt(
    members.filter((m) => m.ns === 0).map((m) => m.title),
    json?.__blocklist ?? []
  )
}

async function fetchNames(api) {
  const url = `${api.url}?action=query&list=categorymembers&cmtitle=Category:${encodeURIComponent(api.category)}&cmlimit=500&format=json`
  const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(25000) })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return await res.json()
}

const offline = process.argv.includes("--offline")
const games = JSON.parse(fs.readFileSync(gamesPath, "utf8"))
const today = new Date().toISOString().slice(0, 10)

for (const [id, g] of Object.entries(games.games ?? {})) {
  const block = g.fandom_blocklist ?? []
  const out = []
  for (const api of g.routes?.api ?? []) {
    if (api.name !== "fandom") continue
    if (offline) continue
    try {
      const json = await fetchNames(api)
      json.__blocklist = block
      for (const name of parseFandom(json)) out.push({ name, source: "fandom" })
      console.log(`${id}: ${out.length} names from fandom`)
    } catch (e) {
      console.log(`${id}: fandom fetch FAILED (${e.message}) — keeping seeded roster`)
    }
  }
  if (out.length) {
    // Curated entries win on name conflicts; they carry rarity/element/weapon.
    const curated = g.roster.characters ?? []
    const seen = new Set()
    const merged = []
    for (const c of [...curated, ...out]) {
      const k = norm(c.name)
      if (!k || seen.has(k)) continue
      seen.add(k)
      merged.push(typeof c === "string" ? { name: c, source: "fandom" } : c)
    }
    g.roster = { as_of: today, characters: merged }
  } else {
    g.roster.as_of = g.roster.as_of ?? today
  }
}
fs.writeFileSync(gamesPath, JSON.stringify(games, null, 2) + "\n", "utf8")
console.log("rosters updated:", Object.entries(games.games).map(([id, g]) => `${id}=${g.roster.characters.length}`).join(" "))
```

- [ ] **Step 4: Seed the curated entries first**

The script merges fandom names into whatever `roster.characters` already holds, so the curated seed (name + rarity + element + weapon) must be written into `games.json` **before** running it. Write these arrays into each game's `roster.characters`, replacing the empty array:

`genshin`: Vesna (5, Anemo, Sword), Sandrone (5, Cryo, Claymore), Escoffier (5, Cryo, Polearm), Yumemizuki Mizuki (5, Hydro, Sword), Vodyanitsa (5, Hydro, Catalyst), Ineffa (5, Anemo, Catalyst), Lauma (5, Anemo, Polearm), Nefer (5, Electro, Bow), Columbina (5, Cryo, Sword), Flins (5, Electro, Claymore), Skirk (5, Cryo, Sword), Wriothesley (5, Electro, Claymore), Mavuika (5, Pyro, Claymore), Odette (5, Cryo, Sword), Alyosha (5, Electro, Claymore), Mitya (5, Electro, Sword), Ningguang (5, Geo, Polearm), Klee (5, Pyro, Sword), Jean (5, Anemo, Sword), Diluc (5, Pyro, Claymore), Mona (5, Hydro, Catalyst), Qiqi (5, Cryo, Sword), Keqing (5, Electro, Sword), Dehya (5, Pyro, Claymore), Tighnari (5, Electro, Bow), Tartaglia (5, Hydro, Sword), Nilou (5, Hydro, Sword), Baizhu (5, Dendro, Catalyst), Chiori (5, Geo, Sword), Clorinde (5, Electro, Sword), Varesa (5, Electro, Claymore), Fischl (4, Electro, Bow), Bennett (4, Pyro, Sword), Xiangling (4, Pyro, Polearm), Xingqiu (4, Hydro, Sword), Diona (4, Hydro, Bow), Kuki Shinobu (4, Electro, Sword), Sucrose (4, Anemo, Catalyst), Ororon (4, Electro, Polearm)

`wuwa`: Shorekeeper (5, Spectro, Rectifier), Jinhsi (5, Spectro, Broadblade), Verina (5, Spectro, Rectifier), Zani (5, Spectro, Gauntlets), Camellya (5, Havoc, Sword), Cartethyia (5, Aero, Sword), Zhezhi (5, Glacio, Rectifier), Carlotta (5, Glacio, Pistols), Galbrena (5, Fusion, Pistols), Mornye (5, Fusion, Broadblade), Aemeath (5, Fusion, Sword), Denia (5, Fusion, Rectifier), Changli (5, Fusion, Sword), Encore (5, Fusion, Rectifier), Lupa (5, Fusion, Broadblade), Hsin (5, Electro, Rectifier), Suoming (5, Electro, Sword), Calcharo (5, Electro, Broadblade), Yinlin (5, Electro, Rectifier), Xiangli Yao (5, Electro, Gauntlets), Augusta (5, Electro, Broadblade), Rebecca (5, Electro, Pistols), Jiyan (5, Aero, Broadblade), Jianxin (5, Aero, Gauntlets), Ciaccona (5, Aero, Pistols), Iuno (5, Aero, Gauntlets), Qiuyuan (5, Aero, Sword), Sigrika (5, Aero, Gauntlets), Qingxiao (5, Aero, Sword), Hiyuki (5, Glacio, Sword), Suisui (5, Glacio, Rectifier), Lingyang (5, Glacio, Gauntlets), Lucilla (5, Glacio, Rectifier), Phoebe (5, Spectro, Rectifier), Lynae (5, Spectro, Pistols), Luuk Herssen (5, Spectro, Gauntlets), Lucy (5, Spectro, Pistols), Phrolova (5, Havoc, Rectifier), Cantarella (5, Havoc, Rectifier), Roccia (5, Havoc, Gauntlets), Chisa (5, Havoc, Broadblade), Yangyang: Xuanling (5, Havoc, Sword), Sanhua (4, Glacio, Sword), Youhu (4, Glacio, Sword), Chixia (4, Glacio, Pistols), Danjin (4, Havoc, Sword), Mortefi (4, Havoc, Sword), Taoqi (4, Havoc, Sword), Jianxin (4, Aero, Gauntlets)

`zzz`: Phoenix (S, Fire), Velina (S, Wind), Severian (S, Unknown), Norma (S, Fire), Pyrois (S, Fire), Sigrid (S, Unknown), Remielle Dan (S, Lumiflux), Claret Flint (S, Unknown), Roxy (S, Wind), Starlight-Billy (S, Unknown), Promeia (S, Fire), Nangong Yu (S, Electric), Cissia (S, Electric), Sunna (S, Physical), Aria (S, Unknown), Ye Shunguang (S, Unknown), Zhao (S, Unknown), Dialyn (S, Unknown), Astra Yao (S, Ice), Ellen Joe (S, Ice), Ukinami Yuzuha (S, Unknown), Qingyi (S, Electric), Yanagi (S, Electric), Miyabi (S, Frost), Burnice (S, Fire), Caesar (S, Physical), Nicole (S, Electric), Anby (S, Electric), Nekomata (S, Physical), Soldier 11 (S, Physical), Koleda (S, Physical), Ben (S, Physical), Grace Howard (S, Physical), Anton Ivanov (S, Physical), Billy (S, Physical)

`hsr`: Pearl (5, Ice, Elation), Mortenax Blade (5, Nihility, Fire), Evanescia (5, Unknown, Unknown), Silver Wolf Lv.999 (5, Quantum, Unknown), Elation Trailblazer (5, Unknown, Elation), Himeko Nova (5, Unknown, Unknown), Summeretto (5, Unknown, Unknown), Waveflair (5, Unknown, Unknown), Ashveil (5, Unknown, Unknown), Hyacine (5, Unknown, Unknown), Cyrene (5, Unknown, Unknown), Castorice (5, Unknown, Unknown), Tribbie (5, Ice, Harmony), Aglaea (5, Physical, Harmony), Anaxa (5, Unknown, Erudition), Phainon (5, Unknown, Destruction), Evernight (5, Unknown, Unknown), The Dahlia (5, Unknown, Unknown), The Herta (5, Ice, Erudition), Sparxie (5, Unknown, Unknown), Hysilens (5, Wind, Nihility), Cerydra (5, Unknown, Unknown), Rappa (5, Imaginary, Erudition), Feixiao (5, Wind, Destruction), Sunday (5, Harmony, Harmony), Aventurine (5, Imaginary, Preservation), Robin (5, Physical, Harmony), Topaz & Numby (5, Fire, Erudition), Sparkle (5, Quantum, Nihility), Yao Guang (5, Ice, Erudition), Archer (5, Unknown, Unknown), Jinxi (4, Physical, Harmony), Tingyun (4, Lightning, Harmony), Hanya (4, Physical, Harmony)

`endfield`: Endministrator (6, free via story), Ardelia (6), Laevatain (6), Yvonne (6), Gilberta (6), Last Rite (6), Pogranichnik (6), Antal (6), Si (6), Argent Flow (6), Perlica (5), Chen Qianyu (5), Snowshine (5), Lifeng (5), Ember (5), Xaihi (5), Wulfgard (5), Avywenna (5), Akekuri (4, guaranteed in beginner 10-pull), Fluorite (4), Da Pan (4), Catcher (4), Estella (4), Alesh (4), Arclight (4)

`nte`: Akane Rin (S, Lakshana main DPS), Nanally (S), Hotori (S), Iroi (S), Jiuyuan (S), Lacrimosa (S), Linko (S), Sakiri (S), Shinku (S), Zankou (S), Chiz (S, free via City Tycoon), Hathor (S, healer), Blackbird (S), Haniel (A), Aurelia (A), Skia (A), Mint (A), Edgar (A), Adler (A), Baicang (A), Fadia (A), Daffodill (A)

- [ ] **Step 5: Run the seeder**

Run: `node mod/tools/seed-roster.mjs`
Expected: a line per game (`genshin: NN names from fandom`) and a final `rosters updated:` summary. Any fandom fetch that fails prints `fandom fetch FAILED` and keeps the curated seed — that is a pass, not a crash.

- [ ] **Step 6: Run the test to verify it passes**

Run: `node tests/gaming.test.mjs`
Expected: PASS, including the per-game roster size assertions.

- [ ] **Step 7: Commit**

```bash
git add mod/tools/seed-roster.mjs mod/payload/gaming/games.json tests/gaming.test.mjs
git commit -m "feat(gaming): seed character rosters from fandom + curated lists"
```

---

### Task 3: Ledger ops — `init`, `roster`, `find`, `account`, `note`

**Files:**
- Modify: `mod/payload/plugins/gaming-lib.mjs`
- Modify: `mod/payload/plugins/toolbelt.js`
- Test: `tests/gaming.test.mjs`

**Interfaces:**
- Consumes: Task 1 store, Task 2 rosters.
- Produces (lib):
  - `listAccounts(ledger, gameId): Array<{ label, server?, ar?, characters[], resources{}, pity{}, notes[] }>`
  - `ownerOf(ledger, gameId, charName): { name, owned: boolean, accounts: string[] }`
  - `findCharacter(games, ledger, name): Array<{ game, display, name, rarity?, owned, accounts[] }>`
  - `addNote(ledger, gameId, text, accountLabel?): ledger` — pure, returns a new ledger
  - `addAccount(ledger, gameId, account): ledger`
- Produces (tool): the `gacha` tool with `op` enum `init|roster|find|account|note` wired to the lib.

- [ ] **Step 1: Write the failing test**

Append to `tests/gaming.test.mjs`:

```js
// --- ledger ops ----------------------------------------------------------
console.log("ledger ops");
const lib = await import(join(root, "mod", "payload", "plugins", "gaming-lib.mjs"));
const L = {
  version: 1,
  games: {
    genshin: {
      accounts: [
        { label: "eu", server: "Europe", ar: 58, characters: ["skirk", "escoffier"], resources: { primogems: 4820 }, pity: { since_5star: 34 }, notes: [] },
        { label: "asia", server: "Asia", ar: 45, characters: ["escoffier"], resources: { primogems: 300 }, pity: { since_5star: 72 }, notes: [] }
      ],
    },
  },
};
const accts = lib.listAccounts(L, "genshin");
ok(accts.length === 2, "both accounts listed");
ok(accts[0].label === "eu" && accts[1].label === "asia", "accounts keep their labels");
const own = lib.ownerOf(L, "genshin", "Escoffier");
ok(own.owned === true, "escoffier is owned");
ok(own.accounts.length === 2, "escoffier is owned on BOTH accounts");
ok(lib.ownerOf(L, "genshin", "Skirk").accounts.length === 1, "skirk is owned on one account only");
ok(lib.ownerOf(L, "genshin", "Skirk").accounts[0] === "eu", "the owning account is named");
ok(lib.ownerOf(L, "genshin", "Nobody").owned === false, "unowned character reports false");

// character names that collide across games must NOT be silently picked
const G = { games: { genshin: { display: "Genshin Impact", roster: { characters: [{ name: "Aurora" }] } },
                    zzz: { display: "Zenless Zone Zero", roster: { characters: [{ name: "Aurora" }] } } } };
const hits = lib.findCharacter(G, L, "Aurora");
ok(hits.length === 2, "find returns every game that has the name");
ok(hits.map((h) => h.game).sort().join(",") === "genshin,zzz", "find lists both games");

// notes are per account and never silently land on the wrong one
const L2 = lib.addNote(L, "genshin", "pulled escoffier C0 on 10/18", "asia");
ok(L2.games.genshin.accounts[1].notes.length === 1, "note lands on the named account");
ok(L2.games.genshin.accounts[0].notes.length === 0, "note does not leak to the other account");
const L3 = lib.addNote(L, "genshin", "no account on file");
ok(L3.games.genshin.accounts.length === 2, "note without an account does not create one");
ok(L3.games.genshin.accounts.every((a) => a.notes.length === 0), "note without an account is not silently attached");

// a corrupt ledger must be reported, never read as "owns nothing"
fs.writeFileSync(join(tmp, "ledger.json"), "{ broken");
const corrupt = lib.loadLedger();
ok(corrupt === null || corrupt.corrupt === true, "a corrupt ledger is flagged, not silently emptied");
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node tests/gaming.test.mjs`
Expected: FAIL — `listAccounts is not a function`.

- [ ] **Step 3: Implement the ledger ops in `gaming-lib.mjs`**

Append to `gaming-lib.mjs`:

```js
// A corrupt ledger is flagged, not silently read as an empty roster.
export function loadLedger() {
  const raw = readJson(ledgerPath(), null)
  if (raw === null) return structuredClone(EMPTY_LEDGER)
  if (!raw || typeof raw !== "object" || typeof raw.games !== "object")
    return { ...structuredClone(EMPTY_LEDGER), corrupt: true }
  return raw
}
export const saveLedger = (o) => writeJson(ledgerPath(), o)

export function listAccounts(ledger, gameId) {
  return ledger?.games?.[gameId]?.accounts ?? []
}

export function ownerOf(ledger, gameId, charName) {
  const k = norm(charName)
  const accounts = listAccounts(ledger, gameId)
  const hits = accounts.filter((a) => (a.characters ?? []).some((c) => norm(c) === k)).map((a) => a.label)
  return { name: charName, owned: hits.length > 0, accounts: hits }
}

// Never pick one game when a name exists in several.
export function findCharacter(games, ledger, name) {
  const k = norm(name)
  const out = []
  for (const [gid, g] of Object.entries(games?.games ?? {})) {
    for (const c of g.roster?.characters ?? []) {
      if (norm(c.name) !== k) continue
      const own = ownerOf(ledger, gid, c.name)
      out.push({ game: gid, display: g.display, name: c.name, rarity: c.rarity ?? null, element: c.element ?? null, owned: own.owned, accounts: own.accounts })
    }
  }
  return out
}

export function addAccount(ledger, gameId, account) {
  const next = structuredClone(ledger ?? structuredClone(EMPTY_LEDGER))
  next.games ??= {}
  next.games[gameId] ??= { accounts: [] }
  const accounts = next.games[gameId].accounts
  const i = accounts.findIndex((a) => a.label === account.label)
  const shaped = { label: account.label, server: account.server ?? "", ar: account.ar ?? null, characters: account.characters ?? [], resources: account.resources ?? {}, pity: account.pity ?? {}, notes: account.notes ?? [] }
  if (i >= 0) accounts[i] = { ...accounts[i], ...shaped }
  else accounts.push(shaped)
  next.updated_at = new Date().toISOString()
  return next
}

export function addNote(ledger, gameId, text, accountLabel) {
  const next = structuredClone(ledger ?? structuredClone(EMPTY_LEDGER))
  next.games ??= {}
  next.games[gameId] ??= { accounts: [] }
  const accounts = next.games[gameId].accounts
  if (accountLabel) {
    const a = accounts.find((x) => x.label === accountLabel)
    if (!a) return { ...next, error: `no account labelled "${accountLabel}" in ${gameId}` }
    a.notes ??= []
    a.notes.push(text)
  }
  // No account label -> a game-level note, never attached to a random account.
  next.games[gameId].notes ??= []
  next.games[gameId].notes.push(text)
  next.updated_at = new Date().toISOString()
  return next
}
```

**Note:** `loadLedger` is now defined twice (Task 1 and here). Delete the Task 1 one — keep only this version, and delete `EMPTY_LEDGER`'s duplicate `saveLedger` from Task 1.

- [ ] **Step 4: Register the `gacha` tool in `toolbelt.js`**

Add at the top of `toolbelt.js` (after the existing imports):

```js
import * as gaming from "./gaming-lib.mjs"
```

Add inside `setup(ctx)`, before the closing of `ctx.tool.transform((editor) => { ... })`:

```js
      editor.add({
        name: "gacha",
        description:
          "Personal gacha advisor data: per-game registries and rosters, the player's per-account ledger (characters, resources, pity), and the live state snapshot (banners, free income, resets, as-of dates). Ops: init | roster | find | account | state | record | note | sources | snapshot. Local data only — live checks are fetched by the model and written back with `record`.",
        input: {
          type: "object",
          properties: {
            op: {
              type: "string",
              enum: ["init", "roster", "find", "account", "state", "record", "note", "sources", "snapshot"],
              description: "Which operation to run",
            },
            game: { type: "string", description: "Game id or name: genshin | wuwa | zzz | hsr | endfield | nte" },
            name: { type: "string", description: "Character name (for find)" },
            account: { type: "string", description: "Account label, e.g. eu / asia / cn (for note, account)" },
            text: { type: "string", description: "Note text (for note)" },
            facts: { type: "string", description: "JSON string of facts to merge into state (for record)" },
          },
          required: ["op"],
          additionalProperties: false,
        },
        execute: async (input) => {
          const op = String(input.op ?? "")
          const games = gaming.loadGames()
          switch (op) {
            case "init": {
              gaming.saveLedger({ version: 1, updated_at: new Date().toISOString(), games: {} })
              gaming.saveState({ version: 1, games: {} })
              return { content: `Gaming data ready.\ngames: ${gaming.gamingDir()}\nledger: ${gaming.ledgerPath()}\nstate:  ${gaming.statePath()}` }
            }
            case "roster": {
              const g = gaming.findGame(games, input.game)
              if (!g) return { content: `Unknown game "${input.game}". Known: ${Object.keys(games.games ?? {}).join(", ")}` }
              const roster = g.roster?.characters ?? []
              return { content: `${g.display} — ${roster.length} characters (roster as of ${g.roster?.as_of ?? "unknown"}):\n${roster.map((c) => `• ${c.name}${c.rarity ? " [" + c.rarity + "]" : ""}${c.element ? " " + c.element : ""}`).join("\n")}` }
            }
            case "find": {
              const hits = gaming.findCharacter(games, gaming.loadLedger(), input.name ?? "")
              if (!hits.length) return { content: `No character matches "${input.name}" in the seeded rosters. Say "refresh roster" to pull a live list.` }
              return { content: hits.map((h) => `${h.name} — ${h.display}${h.rarity ? " [" + h.rarity + "]" : ""} — ${h.owned ? "owned on: " + h.accounts.join(", ") : "not owned"}`).join("\n") }
            }
            case "account": {
              const g = gaming.findGame(games, input.game)
              if (!g) return { content: `Unknown game "${input.game}". Known: ${Object.keys(games.games ?? {}).join(", ")}` }
              const ledger = gaming.loadLedger()
              const accounts = gaming.listAccounts(ledger, g.id)
              if (!accounts.length) return { content: `No account on file for ${g.display}. Capture one from a screenshot of the character list.` }
              return { content: accounts.map((a) => `${g.display} · ${a.label}${a.server ? " (" + a.server + ")" : ""} — AR ${a.ar ?? "?"} — ${(a.characters ?? []).length} characters — ${Object.entries(a.resources ?? {}).map(([k, v]) => v + " " + k).join(", ") || "no balances"}${a.notes?.length ? "\n  notes: " + a.notes.join(" | ") : ""}`).join("\n") }
            }
            case "note": {
              if (!input.game || !input.text) return { content: "note needs `game` and `text`." }
              const g = gaming.findGame(games, input.game)
              if (!g) return { content: `Unknown game "${input.game}".` }
              const next = gaming.addNote(gaming.loadLedger(), g.id, input.text, input.account)
              if (next.error) return { content: next.error }
              gaming.saveLedger(next)
              return { content: `Noted in ${g.display}${input.account ? " · " + input.account : " (game level)"}.` }
            }
            default:
              return { content: `Unknown op "${op}". Use: init | roster | find | account | state | record | note | sources | snapshot` }
          }
        },
      })
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `node tests/gaming.test.mjs`
Expected: PASS.

- [ ] **Step 6: Smoke-test the tool live**

Copy the payload files into the live config and confirm opencode loads them:

```bash
cp mod/payload/plugins/gaming-lib.mjs "$HOME/.config/opencode/plugins/gaming-lib.mjs"
cp mod/payload/plugins/toolbelt.js "$HOME/.config/opencode/plugins/toolbelt.js"
```

In opencode, call `gacha` with `{"op":"roster","game":"genshin"}` → expect a roster listing. Call `{"op":"account","game":"genshin"}` → expect "No account on file" (the ledger is empty until capture).

- [ ] **Step 7: Commit**

```bash
git add mod/payload/plugins/gaming-lib.mjs mod/payload/plugins/toolbelt.js tests/gaming.test.mjs
git commit -m "feat(gaming): ledger ops (init/roster/find/account/note) on the gacha tool"
```

---

### Task 4: Tracker ops — `state`, `record`, `sources`

**Files:**
- Modify: `mod/payload/plugins/gaming-lib.mjs`
- Modify: `mod/payload/plugins/toolbelt.js`
- Test: `tests/gaming.test.mjs`

**Interfaces:**
- Consumes: Task 1 store, Task 3 patterns.
- Produces (lib):
  - `recordFacts(state, gameId, facts): state` — merges banners (keyed by phase/name), replaces `free_income`/`version`/`resets`, appends unique `meta`, sets `as_of` to today, records `sources_used`.
  - `staleness(state, gameId, now?): { as_of, days_old, stale }`
  - `sourcesFor(games, gameId): { display, curl, routes }` — the exact curl recipe per source.
- Produces (tool): `gacha` gains `state`, `record`, `sources`.

- [ ] **Step 1: Write the failing test**

Append to `tests/gaming.test.mjs`:

```js
// --- tracker ops ---------------------------------------------------------
console.log("tracker ops");
const T = { version: 1, games: {} };
let S = lib.recordFacts(T, "zzz", {
  version: "3.3 Journey to the Sky",
  banners: [{ phase: "3.3 P1", from: "2026-10-21", to: "2026-11-11", characters: ["phoenix", "velina"], confidence: "official" }],
  free_income: { unit: "polychrome", per_day: 60, per_cycle: 1440, source: "community-estimate" },
  meta: [{ character: "velina", note: "tier 0 anomaly" }],
  sources_used: ["https://zenless.hoyoverse.com/en-us/news/166000"],
});
ok(S.games.zzz.version === "3.3 Journey to the Sky", "version recorded");
ok(S.games.zzz.banners.length === 1, "banner recorded");
ok(S.games.zzz.banners[0].characters.length === 2, "banner characters recorded");
ok(S.games.zzz.free_income.source === "community-estimate", "income keeps its source label");
ok(S.games.zzz.sources_used.length === 1, "sources recorded");
ok(/^\d{4}-\d{2}-\d{2}$/.test(S.games.zzz.as_of), "as_of stamped as a date");

// re-recording the same banner replaces it instead of duplicating
S = lib.recordFacts(S, "zzz", { banners: [{ phase: "3.3 P1", from: "2026-10-21", to: "2026-11-11", characters: ["phoenix"], confidence: "official" }] });
ok(S.games.zzz.banners.length === 1, "the same banner phase is replaced, not duplicated");
ok(S.games.zzz.banners[0].characters.length === 1, "the banner update lands");

// meta entries are unique per character
S = lib.recordFacts(S, "zzz", { meta: [{ character: "velina", note: "tier 0 anomaly" }, { character: "norma", note: "stun support" }] });
ok(S.games.zzz.meta.length === 2, "meta de-duplicates by character");

// staleness
const fresh = lib.staleness({ games: { zzz: { as_of: new Date().toISOString().slice(0, 10) } } }, "zzz");
ok(fresh.stale === false, "today's data is fresh");
const old = lib.staleness({ games: { zzz: { as_of: "2026-09-01" } } }, "zzz");
ok(old.stale === true && old.days_old > 7, "9-day-old data is stale");
const missing = lib.staleness({ games: {} }, "zzz");
ok(missing.stale === true, "missing data counts as stale");

// the curl recipe is handed over, not executed
const src = lib.sourcesFor(games, "genshin");
ok(src.curl.includes("curl.exe"), "sources hand over a curl recipe");
ok(src.curl.includes("-A "), "the curl recipe carries a browser User-Agent");
ok(!/api\.ambr\.top|api\.hakush\.in/.test(src.curl), "the recipe references no dead domain");
ok(src.routes.tier.length > 0, "the recipe lists tier sources");
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node tests/gaming.test.mjs`
Expected: FAIL — `recordFacts is not a function`.

- [ ] **Step 3: Implement the tracker ops in `gaming-lib.mjs`**

Append to `gaming-lib.mjs`:

```js
export const today = () => new Date().toISOString().slice(0, 10)

export function recordFacts(state, gameId, facts) {
  const next = structuredClone(state ?? { version: 1, games: {} })
  next.games ??= {}
  const g = (next.games[gameId] ??= {})
  if (facts.version) g.version = facts.version
  if (facts.free_income) g.free_income = facts.free_income
  if (facts.resets) g.resets = facts.resets
  if (Array.isArray(facts.banners)) {
    g.banners ??= []
    for (const b of facts.banners) {
      const key = b.phase ?? b.name ?? `${b.from}-${b.to}`
      const i = g.banners.findIndex((x) => (x.phase ?? x.name ?? `${x.from}-${x.to}`) === key)
      if (i >= 0) g.banners[i] = { ...g.banners[i], ...b }
      else g.banners.push(b)
    }
  }
  if (Array.isArray(facts.meta)) {
    g.meta ??= []
    for (const m of facts.meta) {
      const i = g.meta.findIndex((x) => x.character === m.character)
      if (i >= 0) g.meta[i] = { ...g.meta[i], ...m }
      else g.meta.push(m)
    }
  }
  if (Array.isArray(facts.sources_used)) {
    g.sources_used = [...new Set([...(g.sources_used ?? []), ...facts.sources_used])]
  }
  g.as_of = today()
  return next
}

export function staleness(state, gameId, now = new Date()) {
  const asOf = state?.games?.[gameId]?.as_of
  if (!asOf) return { as_of: null, days_old: null, stale: true }
  const d = Math.floor((now.getTime() - new Date(`${asOf}T00:00:00Z`).getTime()) / 86400000)
  return { as_of: asOf, days_old: d, stale: d > 7 }
}

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

// The plugin never fetches. It hands over the exact recipe and lets the model run it.
export function sourcesFor(games, gameId) {
  const g = findGame(games, gameId)
  if (!g) return null
  const routes = g.routes ?? {}
  const all = [...(routes.official ?? []), ...(routes.api ?? []).map((a) => a.url), ...(routes.tier ?? []), ...(routes.news ?? [])]
  const lines = all.map((u) => `curl.exe -s -A "${UA}" --max-time 25 -L "${u}"`)
  return {
    display: g.display,
    routes,
    curl: lines.join("\n"),
    note: "Run these, extract the facts, then write them back with gacha record {op:\"record\"}. Do not paste raw pages into the answer.",
  }
}
```

- [ ] **Step 4: Wire `state`, `record`, `sources` into the tool**

In `toolbelt.js`, extend the `gacha` switch:

```js
            case "state": {
              const g = gaming.findGame(games, input.game)
              if (!g) return { content: `Unknown game "${input.game}". Known: ${Object.keys(games.games ?? {}).join(", ")}` }
              const state = gaming.loadState()
              const block = state.games?.[g.id]
              const st = gaming.staleness(state, g.id)
              if (!block) return { content: `No live state for ${g.display} yet. Run gacha sources, fetch, then gacha record.` }
              const head = st.stale ? `⚠ STALE — as of ${st.as_of} (${st.days_old} days old). Verify before acting.` : `as of ${st.as_of}`
              return { content: `${g.display} — ${block.version ?? "?"}\n${head}\nbanners:\n${(block.banners ?? []).map((b) => `• ${b.phase ?? b.name} (${b.from} → ${b.to}) — ${(b.characters ?? []).join(", ")}${b.confidence ? " [" + b.confidence + "]" : ""}`).join("\n")}\nfree income: ${block.free_income ? `${block.free_income.per_day ?? "?"}/${block.free_income.unit ?? "?"} per day — source: ${block.free_income.source}` : "unknown"}\nsources: ${(block.sources_used ?? []).join(", ")}` }
            }
            case "record": {
              if (!input.game || !input.facts) return { content: "record needs `game` and `facts` (a JSON string)." }
              const g = gaming.findGame(games, input.game)
              if (!g) return { content: `Unknown game "${input.game}".` }
              let facts
              try {
                facts = JSON.parse(input.facts)
              } catch (e) {
                return { content: `facts is not valid JSON: ${e.message}` }
              }
              const next = gaming.recordFacts(gaming.loadState(), g.id, facts)
              gaming.saveState(next)
              return { content: `Recorded for ${g.display} — as of ${next.games[g.id].as_of}.` }
            }
            case "sources": {
              const src = input.game ? gaming.sourcesFor(games, input.game) : null
              if (input.game && !src) return { content: `Unknown game "${input.game}". Known: ${Object.keys(games.games ?? {}).join(", ")}` }
              if (src) return { content: `${src.display}\n\n${src.curl}\n\n${src.note}` }
              const all = Object.keys(games.games ?? {}).map((id) => `${id}: ${gaming.sourcesFor(games, id).routes.tier.join(", ")}`).join("\n")
              return { content: `All games:\n${all}\n\nAsk again with a game id for the exact curl recipe.` }
            }
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `node tests/gaming.test.mjs`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add mod/payload/plugins/gaming-lib.mjs mod/payload/plugins/toolbelt.js tests/gaming.test.mjs
git commit -m "feat(gaming): tracker ops (state/record/sources) with as-of staleness"
```

---

### Task 5: Snapshot + the doctrine shelf

**Files:**
- Modify: `mod/payload/plugins/gaming-lib.mjs`
- Modify: `mod/payload/plugins/toolbelt.js`
- Create: `memory/shelves/gaming.md`
- Test: `tests/gaming.test.mjs`

**Interfaces:**
- Consumes: Task 3 ledger.
- Produces (lib): `renderSnapshot(ledger): string` — compact markdown.
- Produces (tool): `gacha snapshot` writes the snapshot into `memory/shelves/gaming.md` under a `## Ledger snapshot` heading, replacing any previous snapshot block.

- [ ] **Step 1: Write the failing test**

Append to `tests/gaming.test.mjs`:

```js
// --- snapshot ------------------------------------------------------------
console.log("snapshot");
const snap = lib.renderSnapshot(L);
ok(snap.includes("eu") && snap.includes("asia"), "snapshot names every account");
ok(snap.includes("escoffier") || snap.includes("Escoffier"), "snapshot lists characters");
ok(snap.includes("2026"), "snapshot is dated");
ok(snap.split("\n").length < 60, "snapshot stays compact");
ok(/ledger snapshot/i.test(snap), "snapshot has a heading");
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node tests/gaming.test.mjs`
Expected: FAIL — `renderSnapshot is not a function`.

- [ ] **Step 3: Implement `renderSnapshot`**

Append to `gaming-lib.mjs`:

```js
export function renderSnapshot(ledger) {
  const lines = [`## Ledger snapshot — ${today()}`]
  for (const [gid, block] of Object.entries(ledger?.games ?? {})) {
    const accounts = block.accounts ?? []
    if (!accounts.length) {
      lines.push(`- ${gid}: no accounts on file`)
      continue
    }
    for (const a of accounts) {
      const res = Object.entries(a.resources ?? {}).map(([k, v]) => `${v} ${k}`).join(", ")
      lines.push(`- ${gid} · ${a.label}${a.server ? ` (${a.server})` : ""} — AR ${a.ar ?? "?"} — ${(a.characters ?? []).length} chars — ${res || "no balances"}${a.pity?.since_5star != null ? ` — pity ${a.pity.since_5star}` : ""}`)
      if (a.notes?.length) lines.push(`  - notes: ${a.notes.join(" | ")}`)
    }
  }
  return lines.join("\n")
}
```

- [ ] **Step 4: Wire `snapshot` into the tool**

```js
            case "snapshot": {
              const ledger = gaming.loadLedger()
              const body = gaming.renderSnapshot(ledger)
              const shelf = "C:/Users/Hp/git/opencode-rules/memory/shelves/gaming.md"
              const marker = "## Ledger snapshot"
              let text = ""
              try {
                text = fs.readFileSync(shelf, "utf8")
              } catch {}
              const block = `${marker} — ${gaming.today()}\n${body.split("\n").slice(1).join("\n")}`
              const next = text.includes(marker)
                ? text.replace(/## Ledger snapshot[^\n]*\n[\s\S]*$/, "") + block + "\n"
                : (text.trimEnd() ? text.trimEnd() + "\n\n" : "") + block + "\n"
              fs.mkdirSync(path.dirname(shelf), { recursive: true })
              fs.writeFileSync(shelf, next, "utf8")
              return { content: `Snapshot written to ${shelf}\n\n${body}` }
            }
```

`toolbelt.js` already imports `fs` and `os`; add `import path from "node:path"` if it is not already imported.

- [ ] **Step 5: Create `memory/shelves/gaming.md`**

Write the shelf: the doctrine, the advice rules, the routing summary, and a placeholder heading for the snapshot. Content:

```markdown
# Gaming shelf — benny's gacha advisor

## The one rule
**Never spend. Not once, not "just this banner", not "it's a good deal".**
Every recommendation benny gives ends with the free route and the date it becomes
affordable. A paid-only option is answered with verdict **skip** + the free alternative.
The user has said this twice and meant it: "dont dowim F2P at all times, at any cost,
no matter what i wont pay a penny".

## How benny answers a gacha question
1. Classify: roster gap / pull advice / banner info / meta / income / account state / new-account exploit.
2. Load the ledger (`gacha account <game>`) and the doctrine above.
3. Live-check anything volatile — banners, dates, pity rules, meta, income:
   `gacha sources <game>` → run the curl recipe → extract → `gacha record`.
   Stable facts (element, weapon, kit) come from the local roster.
4. Compute the free plan: pulls affordable, the date the next pull lands, which account.
5. Answer vibe-first, receipts second, plan third, date last.
6. Cite "as of <date>" + the sources used. Community figures get labelled as estimates.

## Voice
- Fan-friendly, vibe-first, with receipts. He picks by feel, not min-max.
- No lectures, no "optimal rotation", no stat walls. One number that matters beats five that don't.
- Honest ratings are welcome; soft hedging is not.
- No reliable data → say "unranked" / "no reliable data". Never invent a ranking.

## Per-account reality
The user runs **multiple accounts per game — one per server, same email**.
Never treat a game as one roster. Name the account in every recommendation.
If the ledger is stale (he pulled without telling benny), ask for the delta first.

## Free-money exploits worth remembering
- **Endfield**: 40 free beginner pulls on a new account, guaranteed 6★ by 80 pulls,
  a rate-up 6★ token every 240 pulls, and the rate-up leaves the pool after 3 Chartered banners.
- **NTE**: first 50 standard pulls at -20% plus a one-time free Standard S-class selector;
  S-class hard guarantee by 90 pulls (featured, no 50/50); pity carries between limited boards;
  Puka Membership (City Tycoon Lv16) grants 2 S-class Standard selectors; Chiz is free via City Tycoon.
- **Genshin**: ~86 pulls per 42-day cycle F2P (community estimate), 800 primogems per 12-star
  Abyss clear, free 5★ selectors at AR18.

## Source routing
Dead: `api.ambr.top`, `api.hakush.in` (DNS failure). Never reference them.
Fandom APIs work for genshin-impact, wuthering-waves, zenless-zone-zero, honkai-star-rail,
nevernesstoeverness (filter: drop ns 14 subcategories + the per-game blocklist).
prydwen.gg and game8.co need a desktop browser User-Agent or they 403.
Official sources: genshin.hoyoverse.com, zenless.hoyoverse.com, hsr.hoyoverse.com,
wutheringwaves.kurogames.com, endfield.gryphline.com.
```

- [ ] **Step 6: Run the test to verify it passes**

Run: `node tests/gaming.test.mjs`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add mod/payload/plugins/gaming-lib.mjs mod/payload/plugins/toolbelt.js memory/shelves/gaming.md tests/gaming.test.mjs
git commit -m "feat(gaming): ledger snapshot + doctrine shelf"
```

---

### Task 6: The `/gacha` command + the F2P lint

**Files:**
- Create: `mod/payload/command/gacha.md`
- Create: `mod/tools/f2p-lint.mjs`
- Test: `tests/gaming.test.mjs`

**Interfaces:**
- Consumes: the `gacha` tool (Tasks 3–5), the doctrine shelf (Task 5).
- Produces: the `/gacha` slash command; `f2p-lint.mjs` exporting `scan(text): string[]` (list of flagged phrases).

- [ ] **Step 1: Write the failing test**

Append to `tests/gaming.test.mjs`:

```js
// --- f2p lint ------------------------------------------------------------
console.log("f2p lint");
const lint = await import(join(root, "mod", "tools", "f2p-lint.mjs"));
ok(lint.scan("Top up 1600 gems and pull Escoffier.").length > 0, "imperative purchase is flagged");
ok(lint.scan("You can't afford this banner until Nov 12 — save up.").length === 0, "affordability talk is NOT flagged");
ok(lint.scan("Save your primogems for the next run.").length === 0, "saving advice is NOT flagged");
ok(lint.scan("The Welkin Moon is a good deal if you ever spend.").length > 0, "welkin mention is flagged");
ok(lint.scan("This banner is a skip — free pulls only.").length === 0, "a skip verdict is NOT flagged");
ok(lint.scan("I would buy the battle pass.").length > 0, "purchase language is flagged");
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node tests/gaming.test.mjs`
Expected: FAIL — `ERR_MODULE_NOT_FOUND` for `mod/tools/f2p-lint.mjs`.

- [ ] **Step 3: Create `mod/tools/f2p-lint.mjs`**

```js
// f2p-lint.mjs — smoke test over benny's own output.
// Flags IMPERATIVE purchase language. Affordability talk ("you can't afford X until
// Nov 12") and saving advice are FINE — they are the free plan, not a sale.
// Run: node mod/tools/f2p-lint.mjs <file.txt>   (or pipe text on stdin)
import fs from "node:fs"

const PATTERNS = [
  /\btop[\s-]?up\b/i,
  /\bbuy\b/i,
  /\bpurchase\b/i,
  /\bpay\b(?!\s*(?:off|with\s+starcrystal))/i,
  /\bpaying\b/i,
  /\bspend\b/i,
  /\bspending\b/i,
  /\bwelkin\b/i,
  /\bpaid\s+(?:battle\s+)?pass\b/i,
  /\bcredit\s+card\b/i,
  /\bmoney\b(?!\s*(?:isn'?t|is\s+not)\b)/i,
  /\breal[- ]money\b/i,
  /\bpc\s+(?:top|shards)\b/i,
]

export function scan(text) {
  const hits = []
  for (const re of PATTERNS) {
    const m = String(text ?? "").match(re)
    if (m) hits.push(m[0])
  }
  return hits
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop())
if (isMain) {
  const file = process.argv[2]
  const text = file ? fs.readFileSync(file, "utf8") : fs.readFileSync(0, "utf8")
  const hits = scan(text)
  if (hits.length) {
    console.log("F2P LINT FAILED — purchase language found:")
    for (const h of hits) console.log("  • " + h)
    process.exit(1)
  }
  console.log("F2P lint clean.")
}
```

- [ ] **Step 4: Create `mod/payload/command/gacha.md`**

```markdown
---
description: Gacha advisor — pull advice, banners, rosters and free income for Genshin, WuWa, ZZZ, HSR, Endfield and NTE.
agent: build
---

The user asks a gacha question. Answer as his personal advisor, not a wiki.

**0. Load the doctrine.** Read `C:/Users/Hp/git/opencode-rules/memory/shelves/gaming.md`.
The one rule: **never spend.** Every answer ends with the free route + the date it
becomes affordable. A paid-only option gets verdict **skip** + the free alternative.

**1. Classify** the question:
roster gap · pull advice · banner info · meta · free income · account state ·
new-account exploit · endgame/reset schedule.

**2. Load his state.** Use the `gacha` tool:
- `{"op":"account","game":"<game>"}` — his accounts, characters, balances, pity.
- `{"op":"state","game":"<game>"}` — live banners, free income, `as_of`.
He runs **multiple accounts per game (one per server)** — always name the account.

**3. Live-check anything volatile** (banners, dates, pity rules, meta, income):
- `{"op":"sources","game":"<game>"}` → run the returned `curl.exe` commands (they carry
  the browser User-Agent that prydwen/game8 require).
- Extract the facts yourself. **Do not paste raw pages into the answer.**
- Write them back: `{"op":"record","game":"<game>","facts":"<JSON string>"}`
  with `version`, `banners[]` (`phase`, `from`, `to`, `characters[]`, `confidence`),
  `free_income` (`unit`, `per_day`, `per_cycle`, `source`), `meta[]`, `sources_used[]`.
  `source` is `"official"` or `"community-estimate"` — never invent a number without one.
- If `gacha state` reports **STALE**, say so and treat the banner data as unverified.
- If a live character is missing from the roster, add them to `games.json` and bump `roster.as_of`.

**4. Compute the free plan.** Pulls affordable = floor(free currency ÷ cost per pull).
Compare against the banner end date. If he cannot make it, say so with the date it becomes
affordable, and point at the next banner instead. Never mention paying.

**5. Answer.** Vibe first, receipts second, plan third, date last. Then:
- Cite "as of <date>" and the sources used.
- Label community figures as estimates in prose.
- No reliable tier data (Endfield today) → say "unranked".

**6. Keep it tight.** One number that matters beats five that don't.

**Self-check before sending:** run your draft through
`node C:/Users/Hp/git/opencode-rules/mod/tools/f2p-lint.mjs` (pipe the text in).
If it flags anything, rewrite. "You can't afford it until Nov 12" is fine; "top up" is not.
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `node tests/gaming.test.mjs`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add mod/payload/command/gacha.md mod/tools/f2p-lint.mjs tests/gaming.test.mjs
git commit -m "feat(gaming): /gacha advisor command + f2p output lint"
```

---

### Task 7: Wire the mod — payload mirror, install script, manifest, tests

**Files:**
- Modify: `mod/install.ps1` (create `config/gaming`, copy `payload/gaming`)
- Modify: `mod/manifest.json` (install entry + verify list)
- Modify: `tests/mod.test.mjs` (12 commands, `payload/gaming` present, byte-identity)
- Sync: `~/.config/opencode/plugins/{toolbelt.js,gaming-lib.mjs}`, `~/.config/opencode/command/gacha.md`, `~/.config/opencode/gaming/games.json`

**Interfaces:**
- Consumes: everything above.
- Produces: a mod that installs the gaming layer without touching `ledger.json` / `state.json`.

- [ ] **Step 1: Write the failing test**

In `tests/mod.test.mjs`, replace the slash-command count assertion and add the gaming checks:

```js
ok(readdirSync(join(root, "payload", "command")).filter((f) => f.endsWith(".md")).length === 12,
  "12 slash commands");
```

and append:

```js
console.log("gaming layer");
ok(existsSync(join(root, "payload", "gaming", "games.json")), "payload/gaming/games.json present");
const gj = JSON.parse(readFileSync(join(root, "payload", "gaming", "games.json"), "utf8"));
ok(Object.keys(gj.games).length === 6, "payload ships all six games");
ok(!existsSync(join(root, "payload", "gaming", "ledger.json")), "payload carries NO personal ledger");
ok(!existsSync(join(root, "payload", "gaming", "state.json")), "payload carries NO personal state");
ok(existsSync(join(root, "payload", "plugins", "gaming-lib.mjs")), "payload carries gaming-lib.mjs");
ok(existsSync(join(root, "payload", "command", "gacha.md")), "payload carries the gacha command");
const inst = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
ok(inst.install.some((i) => i.from === "payload/gaming" && i.to === "gaming"), "manifest installs the gaming dir");
ok(inst.verify.some((v) => v.includes("gacha")), "manifest verify mentions gacha");
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node tests/mod.test.mjs`
Expected: FAIL — `payload/gaming/games.json` missing, command count is 11.

- [ ] **Step 3: Update `mod/install.ps1`**

In the directory-creation list, add `(Join-Path $Config 'gaming')`:

```powershell
foreach ($d in @($Config, $Share, (Join-Path $Config 'command'), (Join-Path $Config 'agents'), (Join-Path $Config 'plugins'), (Join-Path $Config 'vision-mcp'), (Join-Path $Config 'gaming'))) {
```

In the payload copy loop, add `'gaming'`:

```powershell
foreach ($sub in @('command', 'agents', 'plugins', 'vision-mcp', 'gaming')) {
```

The loop copies the *contents* (`Copy-Item (Join-Path $src '*')`) and never deletes the target
directory, so `ledger.json` and `state.json` in `config/gaming` survive a reinstall untouched.

- [ ] **Step 4: Update `mod/manifest.json`**

Add to `install`:

```json
{ "from": "payload/gaming", "to": "gaming", "kind": "dir" }
```

Add to `verify`:

```
"tools present: rooms_list, room_walkin, push_git, sys_status, gacha",
"commands present: /projects /push-git /afk /back /harvest /notes /learn /status /judge /ideas /wuwa /gacha",
"gaming data dir: ~/.config/opencode/gaming (games.json installed; ledger.json + state.json are personal and survive reinstalls)"
```

- [ ] **Step 5: Sync the payload to the live config**

```bash
cp mod/payload/plugins/toolbelt.js "$HOME/.config/opencode/plugins/toolbelt.js"
cp mod/payload/plugins/gaming-lib.mjs "$HOME/.config/opencode/plugins/gaming-lib.mjs"
cp mod/payload/command/gacha.md "$HOME/.config/opencode/command/gacha.md"
mkdir -p "$HOME/.config/opencode/gaming"
cp mod/payload/gaming/games.json "$HOME/.config/opencode/gaming/games.json"
```

- [ ] **Step 6: Run both test files**

Run: `node tests/mod.test.mjs` and `node tests/gaming.test.mjs`
Expected: both PASS.

- [ ] **Step 7: Verify the live tool in opencode**

Call `gacha` with `{"op":"sources","game":"zzz"}` → expect a curl recipe with the browser UA.
Call `gacha` with `{"op":"state","game":"genshin"}` → expect "No live state" (until Task 8).

- [ ] **Step 8: Commit**

```bash
git add mod/install.ps1 mod/manifest.json tests/mod.test.mjs mod/payload/
git commit -m "feat(gaming): wire the gaming layer into the mod install + manifest"
```

---

### Task 8: Seed the live state + capture the real ledger

**Files:**
- Create (runtime): `~/.config/opencode/gaming/state.json`
- Create (runtime): `~/.config/opencode/gaming/ledger.json`
- Modify: `memory/shelves/gaming.md` (snapshot written by `gacha snapshot`)

**Interfaces:**
- Consumes: the `gacha` tool, the source routing, the user's screenshots.
- Produces: a populated `state.json` for all six games and a real per-account ledger.

- [ ] **Step 1: Seed `state.json` for all six games**

For each game, in this order:
1. `gacha sources <game>` → run the returned curl commands.
2. Extract: current version, active banners (`phase`, `from`, `to`, `characters[]`, `confidence`),
   free income (`unit`, `per_day`, `per_cycle`, `source`), endgame reset schedule, top meta picks.
3. `gacha record` with those facts.

Known-good starting points (verified 2026-10-21 — **re-verify live before recording**):
- genshin 7.1 "A Rekviem for the Underworld": Skirk (Void Star's Advent) + Escoffier (La Chanson Cerise) + Azurelight/Symphonist of Scents (Epitome Invocation), all to 2026-11-03 14:59 server time. Special Program 2026-10-23 (Mitya teased). Abyss resets 1st & 16th.
- wuwa 3.7 "Prism's Illusion, Heart's Illumination" (2026-09-30 → 2026-11-12): Hsin to 2026-10-22, Suoming from 2026-10-22. ToA Hazard Zone resets ~2026-11-09.
- zzz 3.3 "Journey to the Sky" (live 2026-10-21): P1 Phoenix + Velina 2026-10-21 → 2026-11-11; P2 Severian + Norma 2026-11-11 → 2026-12-01. Deadly Assault resets every other Friday (2026-10-09).
- hsr 4.6 "Dance With the Beast Before Moonrise": Pearl + Mortenax Blade 2026-09-27 → 2026-11-10. MoC/AA reset 2026-09-28, AS 2026-10-05, PF 2026-10-19, 2nd MoC 2026-11-02. 4.7 P1 Nihilux-Aha 2026-11-10.
- endfield 1.6 "Sanctuary of Ink" (2026-10-15): Si + Argent Flow, 35 operators, 40 free beginner pulls, 6★ guarantee by 80, independent 50/50, rate-up leaves the pool after 3 Chartered banners, token every 240 pulls. **Tier data: none — record `tier_data_status: none`.**
- nte 1.4 Phase 2 (2026-10-21): Akane Rin on the Dazzling Star limited board, 160 Annulith per die, S-class 1.87% base → 19.59% at 70 pulls, hard guarantee S-class by 90 (featured, no 50/50), pity carries between limited boards, Chiz free via City Tycoon.

- [ ] **Step 2: Verify the seeded state reads back**

Call `gacha {"op":"state","game":"zzz"}` → expect the 3.3 banners and an `as of` date.
Call `gacha {"op":"state","game":"endfield"}` → expect the tier caveat recorded.

- [ ] **Step 3: Capture the ledger from screenshots**

**This step needs the user.** Ask for one screenshot per account (the in-game character list page
per game per server). For each image:
1. Read it with the vision MCP.
2. Transcribe the character names.
3. Echo the parsed list back to the user for confirmation before writing.
4. Write it with `gacha record`/`gacha note` into `ledger.json` under the right
   `game` → `accounts[].label` (his labels: whatever server each account is on — ask him once).

Account labels are free-form; ask him for the label set once (e.g. `cn`, `eu`, `amer`, `asia`)
and reuse it everywhere.

- [ ] **Step 4: Snapshot the ledger into the shelf**

Call `gacha {"op":"snapshot"}` → writes the snapshot into `memory/shelves/gaming.md`.

- [ ] **Step 5: End-to-end check — the stop condition**

Ask benny (in a fresh session) the exact question from the spec:
*"should I pull Escoffier on the account with 72 pity?"*
Expected: a dated answer naming the account, a pull plan derived from free income, a source
citation, and **no** money option. Then run the answer through `f2p-lint.mjs` → clean.

- [ ] **Step 6: Commit the runtime state (data only, no personal screenshots)**

```bash
git add memory/shelves/gaming.md
git commit -m "docs(gaming): ledger snapshot + seeded live state"
```

`ledger.json` and `state.json` stay in the config dir, untracked, by design.

---

## Self-Review

**1. Spec coverage**

| Spec section | Task |
|---|---|
| §5.1 files (games.json, ledger.json, state.json, command, toolbelt, shelf) | 1, 3–7 |
| §5.2 components / no plugin network I/O | 1, 4 (curl recipe handed over, never executed in-plugin) |
| §5.3 roster strategy (seeded + live refresh) | 2 (seeder), 3 (`roster` op), 6 (self-healing rule in the command) |
| §5.4 schemas | 1 (games.json), 3 (ledger ops), 4 (state ops) |
| §5.5 nine tool ops | 3 (init/roster/find/account/note), 4 (state/record/sources), 5 (snapshot) |
| §5.6 advisor loop | 6 (`/gacha`) |
| §5.7 F2P rules | 6 (command + lint), 8 (free-money exploits in the shelf) |
| §5.8 voice rules | 5 (shelf), 6 (command step 5) |
| §5.9 ledger capture from screenshots | 8 |
| §5.10 snapshot/backup | 5, 8 |
| §6 error handling | 3 (unknown game, corrupt ledger, ambiguous names), 4 (stale, bad JSON), 5 (unknown account label) |
| §7 testing | 1–6 (unit), 7 (mod layout), 8 (end-to-end) |
| §8 acceptance criteria | 7 (1–2), 8 (3–6) |

**2. Placeholder scan** — no TBD/TODO steps; every code block is complete; no "similar to Task N".

**3. Type consistency** — `loadLedger`/`saveLedger` are defined once (Task 3 supersedes Task 1 —
Task 3 explicitly says to delete the Task 1 copies). `norm`, `today`, `findGame`, `gamingDir`,
`recordFacts`, `staleness`, `sourcesFor`, `renderSnapshot`, `listAccounts`, `ownerOf`,
`findCharacter`, `addAccount`, `addNote` are each defined once and used by the same names in
the tool switch and the tests.

**4. Review Focus** — the five failure classes are pinned to tasks:
corrupt ledger → Task 3 Step 1; per-account ownership → Task 3 Step 1; cross-game name
collision → Task 3 Step 1; staleness → Task 4 Step 1; unaffordable banner → Task 4 (plan
math in the command, Task 6) plus the end-to-end check in Task 8 Step 5.
