// mod layout test — proves the benny mod can actually be installed.
// Run: node tests/mod.test.mjs
import { readFileSync, existsSync, statSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "mod");
const repoRoot = join(root, "..");
const generatedDir = join(repoRoot, "hosts", "opencode", "output");
const liveConfigDir = join(process.env.USERPROFILE || "", ".config", "opencode");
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
for (const d of ["payload/benny/commands", "payload/benny/launcher", "payload/agents", "payload/plugins", "payload/vision-mcp"]) {
  const p = join(root, d);
  ok(existsSync(p) && statSync(p).isDirectory() && readdirSync(p).length > 0, d + " (non-empty)");
}
ok(readdirSync(join(root, "payload", "benny", "commands")).filter((f) => f.endsWith(".md")).length === 12,
  "12 private benny commands");
ok(existsSync(join(root, "payload", "benny", "launcher", "tui.ts")), "TUI launcher plugin exists");
const cliFragment = JSON.parse(readFileSync(join(root, "payload", "cli.json"), "utf8"));
ok(cliFragment.plugins?.includes("./benny/launcher"), "cli.json registers the TUI launcher");

console.log("payload has no dead weight");
ok(!existsSync(join(root, "payload", "node_modules")), "no node_modules in payload");
ok(!existsSync(join(root, "payload", "vision-mcp", "node_modules")), "no vision-mcp node_modules");

console.log("secrets are git-ignored");
ok(existsSync(join(root, "secrets", ".gitignore")), "secrets/.gitignore present");
const gi = readFileSync(join(root, "..", ".gitignore"), "utf8");
ok(gi.includes("mod/secrets"), "repo .gitignore excludes mod/secrets");

console.log("canonical → generated → live chain");
const canonicalAgents = join(repoRoot, "AGENTS.md");
const generatedAgents = join(generatedDir, "AGENTS.md");
const liveAgents = join(liveConfigDir, "AGENTS.md");
ok(existsSync(generatedAgents), "generated AGENTS.md exists");
ok(existsSync(liveAgents), "live AGENTS.md exists");

// Canonical is the full ledger (21KB), generated is slim (21KB), live is slim (5.9KB)
// After install, generated should match live (both slim)
const genAgents = readFileSync(generatedAgents, "utf8");
const liveAgentsContent = readFileSync(liveAgents, "utf8");
ok(genAgents.trim() === liveAgentsContent.trim(), "generated AGENTS.md == live AGENTS.md (post-install)");

// Generated opencode.jsonc should match live after env resolution
const generatedJsonc = join(generatedDir, "opencode.jsonc");
const liveJsonc = join(liveConfigDir, "opencode.jsonc");
ok(existsSync(generatedJsonc), "generated opencode.jsonc exists");
ok(existsSync(liveJsonc), "live opencode.jsonc exists");

const genJsonc = readFileSync(generatedJsonc, "utf8");
const liveJsoncContent = readFileSync(liveJsonc, "utf8");
// Resolve placeholders in both for comparison
const resolvedGen = genJsonc
  .replace(/\$\{OPENCODE_CONFIG_DIR\}/g, liveConfigDir.replace(/\\/g, "/"))
  .replace(/\$\{OPENCODE_SHARE_DIR\}/g, (process.env.USERPROFILE || "") + "/.local/share/opencode")
  .replace(/\$\{NVIDIA_API_KEY\}/g, "***")  // live has real key
  .replace(/\$\{BENNY_ROOT\}/g, repoRoot.replace(/\\/g, "/"));
const maskKeys = s => s
  .replace(/(?<="apiKey":\s*")[^"]+(?=")/g, "***")
  .replace(/(?<="NVIDIA_API_KEY":\s*")[^"]+(?=")/g, "***");
const resolvedLive = maskKeys(liveJsoncContent);  // mask real keys in both fields
ok(resolvedGen.trim() === resolvedLive.trim(), "generated opencode.jsonc == live opencode.jsonc (post-install, env-resolved)");

console.log("generated output structure");
ok(existsSync(join(generatedDir, "plugins", "voice.js")), "generated plugins/voice.js exists");
ok(existsSync(join(generatedDir, "voice", "server.mjs")), "generated voice/server.mjs exists");
ok(existsSync(join(generatedDir, "tool-map.md")), "tool-map.md exists");
ok(existsSync(join(generatedDir, "verify-checklist.md")), "verify-checklist.md exists");

console.log("gaming layer");
ok(existsSync(join(root, "payload", "gaming", "games.json")), "payload/gaming/games.json present");
const gj = JSON.parse(readFileSync(join(root, "payload", "gaming", "games.json"), "utf8"));
ok(Object.keys(gj.games).length === 6, "payload ships all six games");
ok(!existsSync(join(root, "payload", "gaming", "ledger.json")), "payload carries NO personal ledger");
ok(!existsSync(join(root, "payload", "gaming", "state.json")), "payload carries NO personal state");
ok(existsSync(join(root, "payload", "plugins", "gaming-lib.mjs")), "payload carries gaming-lib.mjs");
ok(existsSync(join(root, "payload", "benny", "commands", "gacha.md")), "payload carries the gacha command");
const inst = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
ok(inst.install.some((i) => i.from === "payload/gaming" && i.to === "gaming"), "manifest installs the gaming dir");
ok(inst.verify.some((v) => v.includes("gacha")), "manifest verify mentions gacha");

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);