// gaming data layer tests — run: node tests/gaming.test.mjs
import { readFileSync, existsSync, mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = mkdtempSync(join(tmpdir(), "benny-gaming-"));
process.env.TOM_GAMING_DIR = tmp;

// Windows ESM needs a file:// URL for an absolute path specifier.
const { gamingDir, readJson, writeJson, loadGames, loadLedger, saveLedger,
        loadState, saveState, norm, findGame } =
  await import(pathToFileURL(join(root, "mod", "payload", "plugins", "gaming-lib.mjs")).href);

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
  // A pull cost is either known or explicitly declared unknown — never silently absent.
  ok(g.currencies?.cost_per_pull > 0 || typeof g.currencies?.cost_per_pull_note === "string",
     id + " knows its pull cost or says it does not");
  const blob = JSON.stringify(g);
  ok(!/api\.ambr\.top|api\.hakush\.in/.test(blob), id + " references no dead domain");
  // A game with no community tier data (endfield) declares that explicitly
  // instead of pretending prydwen/game8 cover it.
  ok(/prydwen\.gg|game8\.co/.test(blob) || typeof g.tier_data_status === "string",
     id + " references prydwen/game8 or declares its tier-data status");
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
// "star" only ever hits Honkai: Star Rail, so it resolves cleanly.
// "en" hits Genshin Impact, Zenless Zone Zero and Arknights: Endfield —
// that is the ambiguous case, and it must return candidates, never a pick.
const amb = findGame(g, "en");
ok(amb && amb.ambiguous && amb.ambiguous.length >= 2, "ambiguous query returns candidates, not a pick");

// --- normalisation -------------------------------------------------------
console.log("normalisation");
ok(norm("Yumemizuki Mizuki") === "yumemizukimizuki", "norm strips spaces and case");
ok(norm("Nekomata (Nekomiya)") === "nekomatanekomiya", "norm strips punctuation");

// --- roster seeding ------------------------------------------------------
console.log("rosters");
const { parseFandom, filt } = await import(pathToFileURL(join(root, "mod", "tools", "seed-roster.mjs")).href);
const junk = JSON.parse('{"query":{"categorymembers":[{"pageid":1,"ns":0,"title":"Escoffier"},{"pageid":2,"ns":14,"title":"Playable Characters"},{"pageid":3,"ns":0,"title":"Apocalypse"},{"pageid":4,"ns":0,"title":"Escoffier"}]}}');
// The blocklist rides on the response object — that is how the seeder calls it.
junk.__blocklist = ["Apocalypse"];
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

// --- ledger ops ----------------------------------------------------------
console.log("ledger ops");
const lib = await import(pathToFileURL(join(root, "mod", "payload", "plugins", "gaming-lib.mjs")).href);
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

// naming an existing account must not blank what is already recorded
// (2026-11-12: `gacha account <label>` with no other args wiped a full HSR import)
const seededAcc = lib.addAccount(L, "genshin", { label: "eu", server: "Europe", characters: ["skirk"], pity: { banners: { character: { count: 12, guarantee: false, fate: 0, fives: [] } } }, notes: ["UID 123"] });
const relabelledAcc = lib.addAccount(seededAcc, "genshin", { label: "eu" });
const euAcc = relabelledAcc.games.genshin.accounts.find((a) => a.label === "eu");
ok(euAcc.characters.length === 1 && euAcc.characters[0] === "skirk", "re-naming an account keeps its characters");
ok(euAcc.server === "Europe", "re-naming an account keeps its server");
ok(euAcc.pity.banners.character.count === 12, "re-naming an account keeps its pity");
ok(euAcc.notes.length === 1, "re-naming an account keeps its notes");
const patchedAcc = lib.addAccount(seededAcc, "genshin", { label: "eu", server: "Asia" });
ok(patchedAcc.games.genshin.accounts.find((a) => a.label === "eu").server === "Asia", "a passed field still updates");
ok(patchedAcc.games.genshin.accounts.find((a) => a.label === "eu").characters.length === 1, "an unpassed field is left alone");
const brandNewAcc = lib.addAccount(L, "genshin", { label: "new" });
ok(brandNewAcc.games.genshin.accounts.find((a) => a.label === "new").characters.length === 0, "a brand new account still gets shaped defaults");

// a corrupt ledger must be reported, never read as "owns nothing"
writeFileSync(join(tmp, "ledger.json"), "{ broken");
const corrupt = lib.loadLedger();
ok(corrupt === null || corrupt.corrupt === true, "a corrupt ledger is flagged, not silently emptied");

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

// --- snapshot ------------------------------------------------------------
console.log("snapshot");
const snap = lib.renderSnapshot(L);
ok(snap.includes("eu") && snap.includes("asia"), "snapshot names every account");
ok(snap.includes("escoffier") || snap.includes("Escoffier"), "snapshot lists characters");
ok(snap.includes("2026"), "snapshot is dated");
ok(snap.split("\n").length < 60, "snapshot stays compact");
ok(/ledger snapshot/i.test(snap), "snapshot has a heading");

// --- income rendering ----------------------------------------------------
console.log("income rendering");
const inc1 = lib.renderIncome({ unit: "primogems", per_day: null, per_cycle: 13760, per_cycle_pulls: 86, source: "community-estimate" });
ok(inc1.includes("13760"), "cycle figure is used when per-day is absent");
ok(inc1.includes("86"), "pull count is quoted");
ok(inc1.includes("community-estimate"), "income carries its source label");
ok(lib.renderIncome({ unit: "polychrome", per_day: 60, source: "community-estimate" }).includes("60/polychrome"), "per-day figure renders as 60/polychrome");
ok(lib.renderIncome(null) === "unknown", "absent income is unknown");
ok(lib.renderIncome({ unit: "oroberyl", per_pull: null, per_cycle: null, source: "official" }) === "unknown", "all-null income is unknown");

// --- f2p lint ------------------------------------------------------------
console.log("f2p lint");
const lint = await import(pathToFileURL(join(root, "mod", "tools", "f2p-lint.mjs")).href);
ok(lint.scan("Top up 1600 gems and pull Escoffier.").length > 0, "imperative purchase is flagged");
ok(lint.scan("You can't afford this banner until Nov 12 — save up.").length === 0, "affordability talk is NOT flagged");
ok(lint.scan("Save your primogems for the next run.").length === 0, "saving advice is NOT flagged");
ok(lint.scan("The Welkin Moon is a good deal if you ever spend.").length > 0, "welkin mention is flagged");
ok(lint.scan("This banner is a skip — free pulls only.").length === 0, "a skip verdict is NOT flagged");
ok(lint.scan("I would buy the battle pass.").length > 0, "purchase language is flagged");

// --- state rendering -----------------------------------------------------
console.log("state rendering");
const bannerDated = { phase: "7.1 P1", from: "2026-10-13", to: "2026-11-03", characters: ["Escoffier", "Skirk"], confidence: "community-estimate" };
const bannerUndated = { phase: "Severian + Norma", characters: ["Severian"], confidence: "teased" };
const rs1 = lib.renderState("Zenless Zone Zero", { version: "3.3", banners: [bannerDated, bannerUndated],
  free_income: { unit: "polychrome", per_day: 60, source: "community-estimate" } }, "as of 2026-10-21");
ok(rs1.includes("2026-10-13 → 2026-11-03"), "dated banner shows both dates");
ok(!/null/.test(rs1), "undated banner never prints null");
ok(rs1.includes("dates not announced"), "undated banner says so in words");
ok(rs1.includes("[community-estimate]") && rs1.includes("[teased]"), "confidence is shown per banner");
ok(rs1.includes("as of 2026-10-21"), "the as-of line passes through");
const rs2 = lib.renderState("Arknights: Endfield", { version: "1.6", banners: [], free_income: null, tier_data_status: "none" });
ok(/tier data: none/i.test(rs2), "tier-data status surfaces");
ok(/unknown/i.test(rs2), "unknown income says unknown");
ok(rs2.includes("banners: none recorded"), "no banners says so instead of an empty block");
ok(rs2.includes("Arknights: Endfield — 1.6"), "header carries display + version");
const rs3 = lib.renderState("Genshin Impact", { version: "7.1", banners: [{ phase: "Weapon - Epitome Invocation", from: "2026-10-13", to: "2026-11-03", characters: [] }] });
const weaponRow = rs3.split("\n").find((l) => l.startsWith("• Weapon"));
ok(weaponRow && weaponRow.endsWith(")"), "a banner with no characters does not print a dangling dash");
ok(!/\s{2}/.test(weaponRow ?? ""), "no double spaces in a banner row");

// --- pity: scope locked 2026-11-02 (count + 50/50 only) ------------------
console.log("pity tracking");
const GR = lib.pityBanners(games, "genshin");
ok(GR.character?.hard === 90, "genshin character hard pity is 90");
ok(GR.character?.rate_up_split === 0.5, "genshin character is a 50/50");
ok(lib.pityBanners(games, "wuwa").weapon?.rate_up_split === 1, "wuwa weapon has no 50/50");
ok(lib.pityBanners(games, "nte").limited?.rate_up_split === 1, "nte limited has no 50/50");
ok(lib.pityBanners(games, "zzz").bangboo?.verified === false, "zzz bangboo rules are flagged unverified, not guessed");
ok(lib.pityBanners(games, "endfield").headhunt?.hard === 80, "endfield 6-star guaranteed by 80");

const pl = { version: 1, updated_at: null, games: { genshin: { accounts: [{ label: "asia", server: "Asia", characters: [] }] } } };
ok(!!lib.addPull(pl, "genshin", { account: "eu", banner: "character", name: "Skirk", won: true }).error, "pull on a missing account errors instead of creating a ghost");
ok(!!lib.addPull(pl, "genshin", { account: "asia", banner: "character" }).error, "pull needs a name or a count");

const won = lib.addPull(pl, "genshin", { account: "asia", banner: "character", rule: GR.character, name: "Skirk", pulls: 78, won: true, date: "2026-10-30" });
ok(won.games.genshin.accounts[0].pity.banners.character.count === 0, "a won 5-star resets the counter");
ok(won.games.genshin.accounts[0].pity.banners.character.guarantee === false, "winning clears the guarantee");
ok(won.games.genshin.accounts[0].pity.banners.character.fives.length === 1, "the 5-star is logged as one row");

const lost = lib.addPull(won, "genshin", { account: "asia", banner: "character", rule: GR.character, name: "Diluc", pulls: 81, won: false, date: "2026-11-01" });
ok(lost.games.genshin.accounts[0].pity.banners.character.guarantee === true, "losing the 50/50 sets the guarantee");

const bare = lib.addPull(pl, "genshin", { account: "asia", banner: "character", count: 42 });
ok(bare.games.genshin.accounts[0].pity.banners.character.count === 42, "a bare count is accepted without history");

const fated = lib.addPull(lib.addPull(bare, "genshin", { account: "asia", banner: "weapon", fate: 2 }), "genshin", { account: "asia", banner: "weapon", rule: GR.weapon, name: "Staff of Homa", pulls: 65, won: false });
ok(fated.games.genshin.accounts[0].pity.banners.weapon.fate === 0, "a 5-star weapon resets Epitomized Path fate points");
ok(fated.games.genshin.accounts[0].pity.banners.weapon.guarantee === false, "genshin weapon loss does NOT set a rate-up guarantee (fate points instead)");

const render = lib.renderPity(games, "genshin", bare.games.genshin.accounts[0]);
ok(render.includes("42/90"), "render shows count over hard pity");
ok(render.includes("48 to hard"), "render shows pulls to hard pity");
ok(render.includes("50/50"), "render names the 50/50");
const renderLost = lib.renderPity(games, "genshin", lost.games.genshin.accounts[0]);
ok(/guaranteed rate-up/.test(renderLost), "guarantee is stated in plain words");
ok(/LOST the split/.test(renderLost), "a lost split is recorded in the log line");

const wl = { version: 1, games: { wuwa: { accounts: [{ label: "asia" }] } } };
const ww = lib.addPull(wl, "wuwa", { account: "asia", banner: "weapon", rule: lib.pityBanners(games, "wuwa").weapon, name: "Ages of Harvest", pulls: 40, won: false });
ok(ww.games.wuwa.accounts[0].pity.banners.weapon.guarantee === false, "wuwa weapon has nothing to guarantee");

const pitySnap = lib.renderSnapshot(bare);
ok(/character 42/.test(pitySnap), "snapshot carries the pity count");

console.log("\n" + pass + " passed, " + fail + " failed");
rmSync(tmp, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
