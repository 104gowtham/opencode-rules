// mod layout test — proves the benny mod can actually be installed.
// Run: node tests/mod.test.mjs
import { readFileSync, existsSync, statSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "mod");
let pass = 0, fail = 0;
const ok = (c, m) => (c ? (pass++, console.log("  ok   " + m)) : (fail++, console.log("  FAIL " + m)));

const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));

console.log("manifest");
ok(manifest.name === "benny", "name is benny");
ok(/^\d+\.\d+\.\d+$/.test(manifest.version), "version looks semver: " + manifest.version);
ok(Array.isArray(manifest.install) && manifest.install.length > 0, "install list present");

console.log("payload sources exist");
for (const item of manifest.install) {
  const p = join(root, item.from);
  ok(existsSync(p), item.from);
}
for (const item of manifest.restore_into_share || []) {
  ok(existsSync(join(root, item.from)), item.from + " (share restore)");
}

console.log("templates resolve");
for (const [placeholder, src] of Object.entries(manifest.templates || {})) {
  const jsonc = readFileSync(join(root, "payload", "opencode.jsonc"), "utf8");
  ok(jsonc.includes(placeholder), "opencode.jsonc carries " + placeholder);
  ok(existsSync(join(root, src)), "template value file " + src);
}

console.log("scripts present");
for (const s of ["install.ps1", "uninstall.ps1"]) ok(existsSync(join(root, s)), s);

console.log("payload mirrors the config dir");
for (const d of ["payload/command", "payload/agents", "payload/plugins", "payload/vision-mcp"]) {
  const p = join(root, d);
  ok(existsSync(p) && statSync(p).isDirectory() && readdirSync(p).length > 0, d + " (non-empty)");
}
ok(readdirSync(join(root, "payload", "command")).filter((f) => f.endsWith(".md")).length === 12,
  "12 slash commands");

console.log("payload has no dead weight");
ok(!existsSync(join(root, "payload", "node_modules")), "no node_modules in payload");
ok(!existsSync(join(root, "payload", "vision-mcp", "node_modules")), "no vision-mcp node_modules");

console.log("secrets are git-ignored");
ok(existsSync(join(root, "secrets", ".gitignore")), "secrets/.gitignore present");
const gi = readFileSync(join(root, "..", ".gitignore"), "utf8");
ok(gi.includes("mod/secrets"), "repo .gitignore excludes mod/secrets");

console.log("ledger copy is byte-identical to the live config ledger");
const live = join(process.env.USERPROFILE || "", ".config", "opencode", "AGENTS.md");
if (existsSync(live)) {
  ok(readFileSync(live, "utf8") === readFileSync(join(root, "payload", "AGENTS.md"), "utf8"),
    "live AGENTS.md == payload/AGENTS.md");
} else {
  console.log("  skip  live config not present");
}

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

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
