#!/usr/bin/env node
/**
 * benny generator — builds host adapters from canonical identity
 * Usage: node scripts/generate.mjs <host> [--verify]
 * Hosts: opencode, qoder
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync, cpSync } from "node:fs";
import { join, dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..");
const CANONICAL_AGENTS = join(REPO_ROOT, "AGENTS.md");
const PERSONA_SHELF = join(REPO_ROOT, "memory", "shelves", "persona.md");
const HOSTS_DIR = join(REPO_ROOT, "hosts");

function parseSections(content) {
  // Split by top-level headers (# ) - handle CRLF
  const sections = {};
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  let currentHeader = null;
  let currentContent = [];

  for (const line of lines) {
    const match = line.match(/^#\s+(.+?)\r?$/);
    if (match) {
      if (currentHeader) {
        sections[currentHeader] = currentContent.join("\n").trim();
      }
      // Normalize: lowercase, replace non-alphanumeric with dash
      currentHeader = match[1].toLowerCase().replace(/[^a-z0-9]+/g, "-");
      currentContent = [line];
    } else if (currentHeader) {
      currentContent.push(line);
    }
  }
  if (currentHeader) {
    sections[currentHeader] = currentContent.join("\n").trim();
  }
  return sections;
}

function loadManifest(host) {
  const path = join(HOSTS_DIR, host, "MANIFEST.json");
  if (!existsSync(path)) throw new Error(`Manifest not found: ${path}`);
  return JSON.parse(readFileSync(path, "utf8"));
}

function liveConfigDir(manifest) {
  if (process.env.BENNY_CONFIG_DIR) return process.env.BENNY_CONFIG_DIR.replace(/\\/g, "/");
  if (manifest.config_dir_default) return manifest.config_dir_default;
  if (manifest.config_file) {
    const file = manifest.config_file.replace(/^~(?=[\\/])/, process.env.USERPROFILE || "");
    return dirname(file).replace(/\\/g, "/");
  }
  return "";
}

function maskSecrets(text) {
  return text
    .replace(/(?<="apiKey":\s*")[^"]+(?=")/g, "***")
    .replace(/(?<="NVIDIA_API_KEY":\s*")[^"]+(?=")/g, "***")
    .replace(/\$\{NVIDIA_API_KEY\}/g, "***");
}

function buildBootStrap(canonical, persona, manifest) {
  const includes = manifest.boot_strap?.includes || [];
  const excludes = manifest.boot_strap?.excludes || [];

  let out = "";
  for (const key of includes) {
    if (excludes.includes(key)) continue;

    if (key === "persona-fingerprint") {
      // Full persona from shelf (for Qoder curated mode)
      out += persona + "\n\n";
    } else if (canonical[key]) {
      out += canonical[key] + "\n\n";
    } else {
      // Try fuzzy match
      const found = Object.keys(canonical).find(k => k.includes(key) || key.includes(k));
      if (found) out += canonical[found] + "\n\n";
      else console.warn(`  [warn] Section not found: ${key}`);
    }
  }
  return out.trim() + "\n";
}

function buildConfigFragment(manifest, env) {
  const frag = manifest.config_fragment;
  if (!frag) return "";

  // This is a simplified template resolver for the config fragment
  // Full implementation would recursively resolve ${VAR} in the JSON structure
  let json = JSON.stringify(frag, null, 2);
  for (const [key, value] of Object.entries(env)) {
    json = json.replace(new RegExp(`\\$\\{${key}\\}`, "g"), value);
  }
  return json;
}

function copyGeneratedFromLive(manifest, env, outputDir, verifyOnly) {
  const gfl = manifest.generated_from_live;
  if (!gfl?.files?.length) return;

  for (const file of gfl.files) {
    const source = file.source
      .replace(/\$\{OPENCODE_CONFIG_DIR\}/g, "C:/Users/Hp/.config/opencode")
      .replace(/\$\{OPENCODE_SHARE_DIR\}/g, "C:/Users/Hp/.local/share/opencode");
    const target = join(outputDir, file.target);

    if (!existsSync(source)) {
      console.warn(`  [warn] generated_from_live source not found: ${source}`);
      continue;
    }

    const isDir = file.recursive || statSync(source).isDirectory();
    if (!verifyOnly) {
      if (isDir) {
        mkdirSync(target, { recursive: true });
        cpSync(source, target, { recursive: true, force: true });
      } else {
        mkdirSync(dirname(target), { recursive: true });
        cpSync(source, target, { force: true });
      }
      console.log(`  Copied live → generated: ${file.target}`);
    }
  }
}

function generateHost(host, verifyOnly = false) {
  console.log(`\n=== Generating for ${host} ===`);

  const manifest = loadManifest(host);
  const canonicalContent = readFileSync(CANONICAL_AGENTS, "utf8");
  const canonicalSections = parseSections(canonicalContent);
  const personaContent = readFileSync(PERSONA_SHELF, "utf8");

  // Parse persona shelf sections too
  const personaSections = parseSections(personaContent);

  // Environment for template resolution
  const env = {
    BENNY_ROOT: REPO_ROOT.replace(/\\/g, "/"),
    OPENCODE_CONFIG_DIR: "${OPENCODE_CONFIG_DIR}",  // left as placeholder for install
    OPENCODE_SHARE_DIR: "${OPENCODE_SHARE_DIR}",
    NVIDIA_API_KEY: "${NVIDIA_API_KEY}"
  };

  const outputDir = join(HOSTS_DIR, host, "output");
  if (!verifyOnly) {
    mkdirSync(outputDir, { recursive: true });
  }

  // 1. Boot strap
  const bootStrap = buildBootStrap(canonicalSections, personaContent, manifest);
  const bootStrapPath = join(outputDir, "AGENTS.md");

  const configDir = liveConfigDir(manifest);
  let healthy = true;

  if (verifyOnly) {
    const livePath = join(configDir, "AGENTS.md");
    if (existsSync(livePath)) {
      const live = readFileSync(livePath, "utf8");
      const match = live.trim() === bootStrap.trim();
      console.log(`  Boot strap: ${match ? "MATCH" : "DRIFT"} (live: ${livePath})`);
      if (!match) {
        console.log(`    Expected ${bootStrap.length} chars, got ${live.length}`);
      }
      healthy = healthy && match;
    } else {
      console.log(`  Boot strap: LIVE NOT FOUND (${livePath})`);
      healthy = false;
    }
  } else {
    writeFileSync(bootStrapPath, bootStrap);
    console.log(`  Wrote boot strap: ${bootStrapPath}`);
  }

  // 2. Config fragment (opencode only)
  if (host === "opencode") {
    const configFrag = buildConfigFragment(manifest, env);
    const configPath = join(outputDir, "opencode.jsonc");
    if (!verifyOnly) {
      writeFileSync(configPath, configFrag);
      console.log(`  Wrote config fragment: ${configPath}`);
    } else {
      const livePath = join(configDir, "opencode.jsonc");
      if (existsSync(livePath)) {
        // Generated keeps placeholders for the installer; resolve them to live paths before comparing.
        // Secrets are masked on both sides - never print a key.
        const resolvedEnv = {
          ...env,
          OPENCODE_CONFIG_DIR: configDir,
          OPENCODE_SHARE_DIR: (process.env.USERPROFILE || "") + "/.local/share/opencode"
        };
        const expected = maskSecrets(buildConfigFragment(manifest, resolvedEnv));
        const actual = maskSecrets(readFileSync(livePath, "utf8"));
        const match = expected.trim() === actual.trim();
        console.log(`  Config fragment: ${match ? "MATCH" : "DRIFT"} (live: ${livePath})`);
        healthy = healthy && match;
      } else {
        console.log(`  Config fragment: LIVE NOT FOUND (${livePath})`);
        healthy = false;
      }
    }

    // 2b. Copy live-only generated files (voice.js, voice/)
    copyGeneratedFromLive(manifest, env, outputDir, verifyOnly);
  }

  // 3. Tool map doc
  const toolMap = `# Tool Map — ${host}\n\n` +
    `Generated from canonical + ${host}/MANIFEST.json\n\n` +
    `## Canonical Tools\n` +
    (manifest.tool_map?.canonical_tools?.map(t => `- ${t}`).join("\n") || "none") + "\n\n" +
    `## Host Tool Names\n` +
    Object.entries(manifest.tool_map?.host_tool_names || {}).map(([k, v]) => `- ${k} → ${v}`).join("\n") + "\n\n" +
    `## ${host}-only Tools\n` +
    (manifest.tool_map?.opencode_only_tools?.map(t => `- ${t}`).join("\n") || "none") + "\n";
  const toolMapPath = join(outputDir, "tool-map.md");
  if (!verifyOnly) writeFileSync(toolMapPath, toolMap);

  // 4. Verify checklist
  const checklist = `# Verify Checklist — ${host}\n\n` +
    (manifest.verify_checklist?.map((c, i) => `${i + 1}. ${c}`).join("\n") || "none") + "\n";
  const checklistPath = join(outputDir, "verify-checklist.md");
  if (!verifyOnly) writeFileSync(checklistPath, checklist);

  console.log(`  Wrote tool-map.md, verify-checklist.md`);
  return verifyOnly ? healthy : true;
}

function walkTextFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const p = join(dir, entry.name);
    if (entry.isDirectory()) walkTextFiles(p, out);
    else if (/\.(md|json|jsonc|js|mjs|txt)$/i.test(entry.name)) out.push(p);
  }
  return out;
}

function checkSecrets() {
  const keyFile = join(REPO_ROOT, "mod", "secrets", "nvidia-api-key.txt");
  const keyPresent = existsSync(keyFile);
  const leaks = [];
  for (const dir of [
    join(REPO_ROOT, "memory"),
    join(HOSTS_DIR, "opencode", "output"),
    join(HOSTS_DIR, "qoder", "output")
  ]) {
    for (const file of walkTextFiles(dir)) {
      if (/nvapi-[A-Za-z0-9_-]{12,}/.test(readFileSync(file, "utf8"))) {
        leaks.push(relative(REPO_ROOT, file).replace(/\\/g, "/"));
      }
    }
  }
  const ok = keyPresent && leaks.length === 0;
  console.log(`  Secrets: ${ok ? "OK" : "LEAK"} (key file ${keyPresent ? "present" : "MISSING"}, ${leaks.length} leaked ${leaks.length === 1 ? "file" : "files"})`);
  if (leaks.length) console.log(`    leaked: ${leaks.join(", ")}`);
  return ok;
}

function checkStaleForks() {
  const quarantine = join(HOSTS_DIR, "codex", "QUARANTINE.md");
  const deprecation = join(REPO_ROOT, "mod", "payload", "DEPRECATED.md");
  const stray = [];
  for (const host of ["opencode", "qoder", "codex"]) {
    const p = join(HOSTS_DIR, host, "AGENTS.md");
    if (existsSync(p)) stray.push(`hosts/${host}/AGENTS.md`);
  }
  const ok = existsSync(quarantine) && existsSync(deprecation) && stray.length === 0;
  console.log(`  Stale forks: ${ok ? "OK" : "STRAY"} (codex quarantine ${existsSync(quarantine) ? "present" : "MISSING"}, payload deprecation ${existsSync(deprecation) ? "present" : "MISSING"}, ${stray.length} stray boot straps)`);
  if (stray.length) console.log(`    stray: ${stray.join(", ")}`);
  return ok;
}

function verifyAll() {
  console.log("\n=== benny doctor — verifying active hosts ===");
  let allOk = true;
  for (const host of ["opencode", "qoder"]) {
    const manifest = loadManifest(host);
    if (manifest.status === "retired") {
      console.log(`\n=== Skipping ${host} — retired ${manifest.retired_on || ""} (QUARANTINE.md) ===`);
      continue;
    }
    try {
      const ok = generateHost(host, true);
      allOk = allOk && ok;
    } catch (e) {
      console.error(`  ${host}: ERROR - ${e.message}`);
      allOk = false;
    }
  }
  allOk = checkSecrets() && allOk;
  allOk = checkStaleForks() && allOk;
  console.log(allOk ? "\n✓ All hosts in sync" : "\n✗ Drift detected");
  process.exit(allOk ? 0 : 1);
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes("--verify") || args.includes("-v")) {
    verifyAll();
    return;
  }
  const host = args[0];
  if (!host || !["opencode", "qoder"].includes(host)) {
    console.error("Usage: node scripts/generate.mjs <opencode|qoder> [--verify]");
    console.error("       node scripts/generate.mjs --verify");
    process.exit(1);
  }
  generateHost(host);
}

main();