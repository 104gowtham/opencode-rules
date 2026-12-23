// benny doctor integration test — the doctor must be a real check, not a false green.
// Run: node tests/generator.test.mjs
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, cpSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const genScript = join(repoRoot, "scripts", "generate.mjs");
const generatedDir = join(repoRoot, "hosts", "opencode", "output");
let pass = 0, fail = 0;
const ok = (c, m) => (c ? (pass++, console.log("  ok   " + m)) : (fail++, console.log("  FAIL " + m)));

const runDoctor = extraEnv => spawnSync(process.execPath, [genScript, "--verify"], {
  cwd: repoRoot,
  encoding: "utf8",
  env: { ...process.env, ...(extraEnv || {}) }
});

console.log("doctor — live config");
const live = runDoctor();
ok(live.status === 0, "doctor exits 0 on live config");
ok(live.stdout.includes("✓ All hosts in sync"), "reports all hosts in sync");
ok(live.stdout.includes("Skipping qoder — retired"), "skips retired Qoder host");
ok(live.stdout.includes("Boot strap: MATCH"), "checks boot strap");
ok(live.stdout.includes("Config fragment: MATCH"), "checks config fragment, not just boot strap");
ok(!/LIVE NOT FOUND|DRIFT/.test(live.stdout), "no hidden drift in output");
ok(live.stdout.includes("Secrets: OK"), "checks secrets without leaking the key");
ok(live.stdout.includes("Stale forks: OK"), "checks quarantine + payload deprecation markers");

console.log("doctor — drift detection (sandbox with unresolved placeholders)");
const sandbox = join(tmpdir(), "opencode", "benny-phase4", "doctor-sandbox");
mkdirSync(sandbox, { recursive: true });
for (const f of ["AGENTS.md", "opencode.jsonc"]) {
  const src = join(generatedDir, f);
  if (existsSync(src)) cpSync(src, join(sandbox, f));
}
const drift = runDoctor({ BENNY_CONFIG_DIR: sandbox.replace(/\\/g, "/") });
ok(drift.status === 1, "doctor exits 1 on drifted config");
ok(drift.stdout.includes("Config fragment: DRIFT"), "doctor detects config drift");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
