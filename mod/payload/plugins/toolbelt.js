// toolbelt — the deterministic half of the toolbelt (rooms_list, room_walkin, push_git, sys_status).
// V2 plugin API: default-export { id, setup }. No import needed — `Plugin.define` is an identity
// helper (throws away types), so a plain object loads and the file stays dependency-free.
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { execFileSync } from "node:child_process"
import * as gaming from "./gaming-lib.mjs"

const MEM = process.env.TOM_MEMORY_DIR || "C:/Users/Hp/git/opencode-rules/memory"
const REGISTRY = `${MEM}/projects.md`
const ROOM_STATE = `${MEM}/state/room.md`
const CAP = 6000

const read = (p) => {
  try {
    return fs.readFileSync(p, "utf8")
  } catch {
    return ""
  }
}
const clip = (s, n = CAP) =>
  s.length > n ? s.slice(0, n) + `\n…[clipped ${s.length - n} chars — read the file directly for the rest]` : s
const isDir = (p) => {
  try {
    return fs.statSync(p).isDirectory()
  } catch {
    return false
  }
}
const gitRun = (args, cwd) => {
  try {
    const out = execFileSync("git", args, { cwd, encoding: "utf8", timeout: 20000, stdio: ["ignore", "pipe", "pipe"] })
    return { ok: true, out: out.trim(), err: "" }
  } catch (e) {
    return { ok: false, out: String(e.stdout ?? "").trim(), err: String(e.stderr ?? e.message ?? "").trim() }
  }
}
const git = (args, cwd) => gitRun(args, cwd).out

// The markdown table IS the datastore. No sidecar DB, no schema to migrate.
function rooms() {
  const out = []
  for (const line of read(REGISTRY).split(/\r?\n/)) {
    const t = line.trim()
    if (!t.startsWith("|")) continue
    const cells = t.split("|").slice(1, -1).map((c) => c.trim())
    if (cells.length < 2) continue
    const [name, pathCell, status = ""] = cells
    if (!name || /^-+$/.test(name) || /^name$/i.test(name)) continue
    // Path can be backticked in its own cell, or buried in prose ("see X", "path: C:\…").
    // Accept BOTH separators — a row written C:/Users/… must not read as "retired".
    const hit = (pathCell + " | " + status).match(/[A-Za-z]:[\\/][^\|`')]+/)
    const p = hit ? hit[0].replace(/[`|,;.)]+$/, "").trim() : ""
    out.push({ name, path: p, status, exists: p ? isDir(p) : false })
  }
  return out
}

function resolveRoom(q) {
  const all = rooms()
  const needle = q.trim().toLowerCase()
  const byName = all.find((r) => r.name.toLowerCase() === needle)
  if (byName) return byName
  // Partial match must NEVER guess. "jigsaw" could be jigsaw_source OR jigsaw-protocol;
  // first-match-wins sent "M" to cms-college-source. Ambiguity is a question, not a pick.
  const hits = all.filter((r) => r.name.toLowerCase().includes(needle))
  if (hits.length === 1) return hits[0]
  if (hits.length > 1) return { ambiguous: hits, name: q }
  if (isDir(q)) return { name: q.split(/[\\/]/).pop(), path: q, status: "ad-hoc (not in registry)", exists: true }
  return null
}

const fmt = (list) =>
  list
    .map((r) => {
      const where = r.exists ? r.path : r.path ? `${r.path}  ⚠ MISSING ON DISK` : "no local path (retired / GitHub-only)"
      return `• ${r.name} — ${where}\n    ${clip(r.status, 200)}`
    })
    .join("\n")

// No judgment in here: facts only. The briefing prose is the model's job.
function gatherRoom(r) {
  const p = r.path
  const parts = [`ROOM: ${r.name}`, `PATH: ${p || "(none)"}`, `REGISTRY STATUS: ${clip(r.status, 300)}`]

  const shelf = ["AGENTS.md", "README.md"].map((f) => `${p}/${f}`).find((f) => fs.existsSync(f))
  if (shelf) parts.push(`\n=== ${shelf.split("/").pop()} ===\n${clip(read(shelf))}`)
  else parts.push(`\n(no AGENTS.md or README.md — room has no shelf; brief from git + package.json)`)

  const pkg = `${p}/package.json`
  if (fs.existsSync(pkg)) {
    try {
      const j = JSON.parse(read(pkg))
      parts.push(`\n=== package.json ===\nname: ${j.name ?? "?"}  version: ${j.version ?? "?"}\nscripts: ${Object.keys(j.scripts ?? {}).join(", ") || "none"}\ndeps: ${Object.keys(j.dependencies ?? {}).length + Object.keys(j.devDependencies ?? {}).length}`)
    } catch {
      parts.push(`\n=== package.json ===\n(unparseable)`)
    }
  }

  const memDir = ["memory", ".memory", "docs"].map((d) => `${p}/${d}`).find(isDir)
  if (memDir)
    parts.push(
      `\n=== room-local shelf (${memDir}) ===\n` +
        fs
          .readdirSync(memDir)
          .slice(0, 40)
          .join(", ")
    )

  if (isDir(`${p}/.git`)) {
    const sb = git(["status", "-sb"], p)
    const branch = (sb.split("\n")[0] ?? "").replace(/^##\s*/, "")
    const log = git(["log", "--oneline", "-10"], p)
    const stat = git(["status", "--short"], p)
    parts.push(`\n=== git ===\nbranch: ${branch || "?"}\nrecent:\n${log || "(no commits)"}`)
    parts.push(`working tree:\n${stat || "  clean"}`)
  } else {
    parts.push(`\n=== git ===\n(not a git repo)`)
  }

  return parts.join("\n")
}

const NO_ARGS = { type: "object", properties: {}, additionalProperties: false }

export default {
  id: "toolbelt",
  async setup(ctx) {
    // A global plugin's ctx.location is the CONFIG dir (~/.config/opencode), not the project.
    // The session is the thing that knows which folder the user is working in.
    const sessionDir = async (sessionID) => {
      try {
        return (await ctx.session.get({ sessionID })).directory
      } catch {
        return process.cwd()
      }
    }

    await ctx.tool.transform((editor) => {
      editor.add({
        name: "rooms_list",
        description:
          "List every registered project room from the memory registry (name, resolved path, status, whether it exists on disk). Use this instead of hand-reading the registry when the user asks what rooms exist or where a project lives.",
        input: NO_ARGS,
        execute: async () => {
          const list = rooms()
          if (!list.length) return { content: `Registry unreadable or empty: ${REGISTRY}` }
          return { content: `${list.length} registered rooms:\n\n${fmt(list)}\n\nRegistry: ${REGISTRY}` }
        },
      })

      editor.add({
        name: "room_walkin",
        description:
          "Walk into a project room: resolve its name (or a raw path) against the memory registry, read its shelf (AGENTS.md/README/package.json/room-local memory), and report git branch + last 10 commits + working tree. Returns FACTS ONLY — write the human briefing yourself from this.",
        input: {
          type: "object",
          properties: {
            room: {
              type: "string",
              description: "Room name from the registry (fuzzy match ok) or an absolute folder path",
            },
          },
          required: ["room"],
          additionalProperties: false,
        },
        execute: async (input) => {
          const r = resolveRoom(String(input.room ?? ""))
          if (r?.ambiguous)
            return {
              content: `"${input.room}" matches ${r.ambiguous.length} rooms — I won't guess. Ask the user which one (use the question tool with these as options):\n${fmt(r.ambiguous)}\n\nIf none of them are right, ask for the folder path and add a row to ${REGISTRY}.`,
            }
          if (!r)
            return {
              content: `No room matches "${input.room}".\n\nKnown rooms:\n${fmt(rooms())}\n\nIf it's a new project, get the folder path from the user and add a row to ${REGISTRY} (| name | path | status |).`,
            }
          if (r.path && !r.exists)
            return {
              content: `Room "${r.name}" is registered at ${r.path} but that folder does NOT exist on disk.\nRegistry says: ${clip(r.status, 300)}\n\nTreat it as retired, or ask the user for the current path before walking in.`,
            }
          if (!r.path)
            return {
              content: `Room "${r.name}" has no local path (retired or GitHub-only).\nRegistry says: ${clip(r.status, 400)}`,
            }

          const body = gatherRoom(r)
          try {
            fs.mkdirSync(`${MEM}/state`, { recursive: true })
            fs.writeFileSync(
              ROOM_STATE,
              `# Current room\n\n- room: ${r.name}\n- path: ${r.path}\n- walked in: ${new Date().toISOString()}\n`
            )
          } catch {}
          return { content: `${body}\n\n(Current room recorded at ${ROOM_STATE})` }
        },
      })

      editor.add({
        name: "push_git",
        description:
          "One-command git push: scan for secrets, stage (excluding build artifacts), commit with the given message, push, report. BLOCKS and unstages if a secret pattern is found. Call this instead of running git add/commit/push by hand.",
        input: {
          type: "object",
          properties: {
            message: {
              type: "string",
              description:
                "Commit message in repo style. Omit to get the diff summary and detected style back without committing.",
            },
            dir: { type: "string", description: "Repo path. Defaults to the session directory." },
          },
          additionalProperties: false,
        },
        execute: async (input, context) => {
          const p = input.dir || (await sessionDir(context.sessionID))
          if (!isDir(p)) return { content: `Not a directory: ${p}` }
          if (!isDir(`${p}/.git`) && !git(["rev-parse", "--git-dir"], p)) return { content: `${p} is not a git repository.` }

          const before = git(["status", "-sb"], p)
          const ahead = (before.split("\n")[0] ?? "").match(/ahead (\d+)/)?.[1]
          if (!git(["status", "--short"], p)) {
            if (ahead && ahead !== "0")
              return { content: `Working tree clean, but ${ahead} commit(s) ahead of remote. Run: git -C "${p}" push` }
            return { content: "Clean tree, nothing to push." }
          }

          // Exclusions = this user's own stated convention (build artifacts never committed).
          // NOTE: .env is deliberately NOT excluded — let the scanner below block it loudly
          // rather than silently skipping it, so the user always learns it was there.
          git(
            ["add", "-A", "--", ".", ":(exclude)*.tsbuildinfo", ":(exclude)dist", ":(exclude)node_modules", ":(exclude)*.log"],
            p
          )

          // Trust boundary: never commit secrets. Machine-checked, not model diligence.
          // Scan ADDED lines only — a commit that REMOVES a secret must not be blocked by
          // the removal line itself (the text is already in history either way; blocking
          // here would only stop the cleanup).
          const staged = git(["diff", "--cached", "--unified=0"], p)
            .split("\n")
            .filter((l) => l.startsWith("+") && !l.startsWith("+++"))
            .join("\n")
          const names = git(["diff", "--cached", "--name-only"], p)
            .split("\n")
            .filter(Boolean)
          const SECRETS = [
            [/sbp_[A-Za-z0-9]{16,}/, "supabase PAT"],
            [/nvapi-[A-Za-z0-9_-]{16,}/, "nvidia api key"],
            [/\bsk-[A-Za-z0-9_-]{20,}/, "secret key"],
            [/\bghp_[A-Za-z0-9]{20,}/, "github PAT"],
            [/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/, "JWT"],
            [/\bAKIA[0-9A-Z]{16}\b/, "aws key"],
          ]
          const hits = SECRETS.filter(([re]) => re.test(staged)).map(([, n]) => n)
          const secretFiles = names.filter((f) => /(^|\/)\.env(\..+)?$|\.pem$|\.p12$|id_rsa$|\.key$|credentials\.json$/i.test(f))
          if (secretFiles.length) hits.push(`secret-named file(s): ${secretFiles.join(", ")}`)
          if (hits.length) {
            git(["reset"], p)
            return {
              content: `🛑 BLOCKED — nothing committed, nothing pushed.\nFound: ${[...new Set(hits)].join("; ")}\nStaging rolled back. Remove the secret (and rotate it if it was ever exposed) or tell me to skip it, then call again.`,
            }
          }

          const files = git(["diff", "--cached", "--name-only"], p).split("\n").filter(Boolean)
          const stat = git(["diff", "--cached", "--stat"], p).split("\n").pop()
          if (!input.message) {
            const style = [...new Set(git(["log", "--pretty=%s", "-20"], p).split("\n").map((l) => l.match(/^(\w+)(?:\([^)]*\))?!?:/)?.[1]).filter(Boolean))]
            git(["reset"], p)
            return {
              content: `Staged ${files.length} file(s) — then reset (no message given, so nothing was committed).\n\n${stat}\n\nfiles:\n${files.map((f) => "  " + f).join("\n")}\n\ndetected commit style: ${style.join(", ") || "(no conventional prefixes — plain messages)"}\n\nRe-call with a one-line message in that style.`,
            }
          }

          const c = gitRun(["commit", "-m", input.message], p)
          if (!c.ok) return { content: `❌ Commit FAILED, nothing pushed:\n${c.err || c.out}\n\nStaged changes are still in place.` }
          const hash = git(["log", "--oneline", "-1"], p)

          const push = gitRun(["push"], p)
          if (!push.ok) {
            return {
              content: `⚠️ Committed locally, but PUSH FAILED.\n${hash}\n\ngit said: ${push.err || push.out}\n\nNothing was lost — the commit is safe locally. Fix the remote/auth/rebase situation, then run: git -C "${p}" push`,
            }
          }
          return {
            content: `Pushed.\n${hash}\nbranch: ${(git(["status", "-sb"], p).split("\n")[0] ?? "").replace(/^##\s*/, "")}`,
          }
        },
      })

      editor.add({
        name: "sys_status",
        description: "Machine vitals: RAM used/total, disk free on the system drive, and this opencode process's own footprint. Use instead of hand-rolling a PowerShell probe.",
        input: NO_ARGS,
        execute: async () => {
          const gb = (n) => (n / 1024 ** 3).toFixed(1)
          const total = os.totalmem()
          const free = os.freemem()
          let disk = "unavailable"
          try {
            const s = fs.statfsSync("C:/")
            disk = `${gb(s.bavail * s.bsize)} GB free of ${gb(s.blocks * s.bsize)} GB`
          } catch {}
          const mu = process.memoryUsage()
          return {
            content: [
              `RAM:      ${gb(total - free)} GB used / ${gb(total)} GB  (${Math.round(((total - free) / total) * 100)}%)`,
              `Disk C:   ${disk}`,
              `opencode: rss ${gb(mu.rss)} GB, heap ${gb(mu.heapUsed)} GB`,
              `uptime:   ${Math.round(os.uptime() / 60)} min`,
            ].join("\n"),
          }
        },
      })

      editor.add({
        name: "gacha",
        description:
          "Personal gacha advisor data: per-game registries and rosters, the player's per-account ledger (characters, resources, pity), and the live state snapshot (banners, free income, resets, as-of dates). Ops: init | roster | find | account | state | record | note | sources | snapshot | pull. Local data only — live checks are fetched by the model and written back with `record`.",
        input: {
          type: "object",
          properties: {
            op: {
              type: "string",
              enum: ["init", "roster", "find", "account", "state", "record", "note", "sources", "snapshot", "pull"],
              description: "Which operation to run",
            },
            game: { type: "string", description: "Game id or name: genshin | wuwa | zzz | hsr | endfield | nte" },
            account: { type: "string", description: "Account label, e.g. eu / asia / cn (for note, account, pull)" },
            text: { type: "string", description: "Note text (for note)" },
            facts: { type: "string", description: "JSON string of facts to merge into state (for record)" },
            banner: { type: "string", description: "Banner key for pull: genshin/hsr/zzz character|weapon|lightcone|wengine|agent|standard, wuwa character|weapon|standard, endfield headhunt, nte limited|standard" },
            name: { type: "string", description: "Character name — for find, or for pull the 5★/S/6★ you just got (resets the count)" },
            pulls: { type: "number", description: "For pull: how many pulls it took to get that 5★" },
            won: { type: "boolean", description: "For pull: did you win the rate-up split (true) or lose it (false)?" },
            count: { type: "number", description: "For pull: bare pity count, when you know the number but not the history" },
            guarantee: { type: "boolean", description: "For pull: is the next 5★ guaranteed rate-up?" },
            fate: { type: "number", description: "For pull: Genshin Epitomized Path fate points (0-2)" },
            server: { type: "string", description: "For account: the server, e.g. Asia / Europe / America / TW-HK-MO" },
            ar: { type: "number", description: "For account: adventure rank / level, if you know it" },
          },
          required: ["op"],
          additionalProperties: false,
        },
        execute: async (input) => {
          const op = String(input.op ?? "")
          const games = gaming.loadGames()
          // A corrupt ledger is surfaced, never silently treated as "nothing owned".
          const ledger = gaming.loadLedger()
          if (ledger?.corrupt)
            return { content: `Ledger file at ${gaming.ledgerPath()} is corrupt — it was NOT read as empty. Restore or fix it, then retry.` }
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
              const hits = gaming.findCharacter(games, ledger, input.name ?? "")
              if (!hits.length) return { content: `No character matches "${input.name}" in the seeded rosters. Say "refresh roster" to pull a live list.` }
              return { content: hits.map((h) => `${h.name} — ${h.display}${h.rarity ? " [" + h.rarity + "]" : ""} — ${h.owned ? "owned on: " + h.accounts.join(", ") : "not owned"}`).join("\n") }
            }
            case "account": {
              const g = gaming.findGame(games, input.game)
              if (!g) return { content: `Unknown game "${input.game}". Known: ${Object.keys(games.games ?? {}).join(", ")}` }
              // Naming an account creates/updates it; no label = read-only listing.
              if (input.account) {
                const next = gaming.addAccount(ledger, g.id, { label: input.account, server: input.server, ar: input.ar })
                gaming.saveLedger(next)
                return { content: `Account "${input.account}" saved for ${g.display}${input.server ? ` (${input.server})` : ""}.\n${gaming.renderPity(games, g.id, gaming.findAccount(next, g.id, input.account))}` }
              }
              const accounts = gaming.listAccounts(ledger, g.id)
              if (!accounts.length) return { content: `No account on file for ${g.display}. Capture one from a screenshot of the character list.` }
              return { content: accounts.map((a) => `${g.display} · ${a.label}${a.server ? " (" + a.server + ")" : ""} — AR ${a.ar ?? "?"} — ${(a.characters ?? []).length} characters — ${Object.entries(a.resources ?? {}).map(([k, v]) => v + " " + k).join(", ") || "no balances"}${a.notes?.length ? "\n  notes: " + a.notes.join(" | ") : ""}\n${gaming.renderPity(games, g.id, a).split("\n").map((l) => "  " + l).join("\n")}`).join("\n") }
            }
            case "note": {
              if (!input.game || !input.text) return { content: "note needs `game` and `text`." }
              const g = gaming.findGame(games, input.game)
              if (!g) return { content: `Unknown game "${input.game}".` }
              const next = gaming.addNote(ledger, g.id, input.text, input.account)
              if (next.error) return { content: next.error }
              gaming.saveLedger(next)
              return { content: `Noted in ${g.display}${input.account ? " · " + input.account : " (game level)"}.` }
            }
            case "pull": {
              if (!input.game) return { content: "pull needs `game`." }
              const g = gaming.findGame(games, input.game)
              if (!g) return { content: `Unknown game "${input.game}". Known: ${Object.keys(games.games ?? {}).join(", ")}` }
              const rules = gaming.pityBanners(games, g.id)
              const banner = String(input.banner ?? "")
              if (banner && !rules[banner]) return { content: `${g.display} has no banner "${banner}". Known: ${Object.keys(rules).join(", ")}` }
              if (!banner) return { content: `pull needs \`banner\`. ${g.display}: ${Object.keys(rules).join(", ")}` }
              const acctLabel = input.account ?? gaming.findAccount(ledger, g.id)?.label
              const next = gaming.addPull(ledger, g.id, {
                account: acctLabel,
                rule: rules[banner] ?? null,
                banner,
                name: input.name,
                pulls: input.pulls,
                won: input.won,
                count: input.count,
                guarantee: input.guarantee,
                fate: input.fate,
              })
              if (next.error) return { content: next.error }
              gaming.saveLedger(next)
              return { content: gaming.renderPity(games, g.id, gaming.findAccount(next, g.id, acctLabel)) }
            }
            case "state": {
              const g = gaming.findGame(games, input.game)
              if (!g) return { content: `Unknown game "${input.game}". Known: ${Object.keys(games.games ?? {}).join(", ")}` }
              const state = gaming.loadState()
              const block = state.games?.[g.id]
              const st = gaming.staleness(state, g.id)
              if (!block) return { content: `No live state for ${g.display} yet. Run gacha sources, fetch, then gacha record.` }
              const head = st.stale ? `⚠ STALE — as of ${st.as_of} (${st.days_old} days old). Verify before acting.` : `as of ${st.as_of}`
              return { content: gaming.renderState(g.display, block, head) }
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
            case "snapshot": {
              const ledger = gaming.loadLedger()
              const body = gaming.renderSnapshot(ledger)
              const shelf = path.join(MEM, "shelves", "gaming.md")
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
            default:
              return { content: `Unknown op "${op}". Use: init | roster | find | account | state | record | note | sources | snapshot` }
          }
        },
      })
    })
  },
}
