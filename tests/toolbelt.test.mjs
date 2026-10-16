import fs from "node:fs"
import { execFileSync } from "node:child_process"

const TMP = "C:/Users/Hp/AppData/Local/Temp/opencode"
const FX = `${TMP}/tb-fixture`
const SEC = `${TMP}/tb-secret`
const MEM = `${TMP}/tb-mem`

const reset = (d) => {
  fs.rmSync(d, { recursive: true, force: true })
  fs.mkdirSync(d, { recursive: true })
}
const g = (a, cwd) => execFileSync("git", a, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
const init = (d) => {
  g(["init", "-b", "main"], d)
  g(["add", "-A"], d)
  g(["-c", "user.email=t@t.t", "-c", "user.name=t", "commit", "--allow-empty", "-m", "seed"], d)
}

for (const d of [FX, SEC]) reset(d)
fs.mkdirSync(`${MEM}/state`, { recursive: true })
fs.writeFileSync(
  `${MEM}/projects.md`,
  [
    "| name | path | status |",
    "|------|------|--------|",
    `| good | \`${FX}\` | active |`,
    "| gone | RETIRED 2026-09-20 (folder deleted) | was a thing |",
    "| missing | `C:/Users/Hp/Desktop/definitely-not-here` | registered but moved |",
    "| nope | path UNRESOLVED | need to ask the user |",
    "",
  ].join("\n")
)
process.env.TOM_MEMORY_DIR = MEM

// V2 plugin shape: default export { id, setup }; tools land via ctx.tool.transform(editor => editor.add(...)).
// Shim the plugin context, then hand back the same `t.<name>.execute(...)` surface the suite is written against.
const mod = await import("file:///C:/Users/Hp/.config/opencode/plugins/toolbelt.js")
const tools = {}
const dirs = { [FX]: FX, [SEC]: SEC } // sessionID -> directory, so a session resolves to its repo
await mod.default.setup({
  tool: {
    transform: async (cb) => {
      await cb({ namespace() {}, add: (tool) => (tools[tool.name] = tool) })
    },
  },
  session: { get: async ({ sessionID }) => ({ directory: dirs[sessionID] ?? process.cwd() }) },
})
const wrap = (name) => ({
  execute: async (input = {}, context = {}) => {
    const r = await tools[name].execute(input, { sessionID: context.sessionID ?? context.directory ?? "s1", ...context })
    return typeof r === "string" ? r : r.content
  },
})
const t = { rooms_list: wrap("rooms_list"), room_walkin: wrap("room_walkin"), push_git: wrap("push_git"), sys_status: wrap("sys_status") }

let fails = 0
const assert = (cond, msg) => {
  if (!cond) {
    console.error("FAIL  " + msg)
    fails++
  } else console.log("ok    " + msg)
}

console.log("=== registry parsing: all 4 row shapes ===")
const list = await t.rooms_list.execute({}, {})
assert(/• good — C:[/\\]Users/.test(list), "backticked path cell parsed (both separators)")
assert(/no local path/.test(list), "prose-only row -> no path, not a guess")
assert(/MISSING ON DISK/.test(list), "registered-but-absent path flagged")
assert(/4 registered rooms/.test(list), "header/separator rows skipped")

console.log("\n=== walk into live room ===")
fs.writeFileSync(`${FX}/README.md`, "# Fixture room\n\ndoes a thing\n")
init(FX)
const w = await t.room_walkin.execute({ room: "good" }, {})
assert(/^ROOM: good/.test(w), "exact name resolves")
assert(/=== README\.md ===/.test(w), "shelf read (README fallback when no AGENTS.md)")
assert(/branch: main/.test(w), "git branch reported")
assert(/working tree:\n  clean/.test(w), "clean tree reported as clean")
assert(fs.readFileSync(`${MEM}/state/room.md`, "utf8").includes("room: good"), "current-room state written")
fs.writeFileSync(`${FX}/src.ts`, "x")
assert(/\?\? src\.ts/.test(await t.room_walkin.execute({ room: "good" }, {})), "uncommitted files listed")
assert(/^ROOM: tb-fixture/.test(await t.room_walkin.execute({ room: FX }, {})), "raw path accepted (first-use flow)")

console.log("\n=== walk-in refuses broken rooms, never guesses ===")
for (const [room, want] of [
  ["gone", /no local path/],
  ["missing", /does NOT exist/],
  ["nope", /no local path/],
]) assert(want.test(await t.room_walkin.execute({ room }, {})), `"${room}" refuses cleanly`)
const unk = await t.room_walkin.execute({ room: "zzzz" }, {})
assert(/No room matches/.test(unk) && /Known rooms/.test(unk), "unknown room asks instead of crashing")

console.log("\n=== FUZZY NAMES MUST NEVER GUESS ===")
// Swap in a registry full of near-collisions, THEN test. Order matters.
fs.writeFileSync(
  `${MEM}/projects.md`,
  [
    "| name | path | status |",
    "|------|------|--------|",
    `| jigsaw_source | \`${FX}\` | active app |`,
    `| jigsaw-protocol | \`${FX}\` | repo only |`,
    `| cms-college-source | \`${FX}\` | inactive |`,
    `| potatohub | \`${FX}\` | parked at design |`,
    `| mindmatrix | \`${FX}\` | private |`,
    `| Mind-Matrix | \`${FX}\` | repo only |`,
    "",
  ].join("\n")
)
for (const n of ["jigsaw_source", "jigsaw-protocol", "potatohub", "PotatoHub", "POTATOHUB"])
  assert(/^ROOM: /.test(await t.room_walkin.execute({ room: n }, {})), `exact "${n}" resolves (case-insensitive)`)
assert(/^ROOM: potatohub/.test(await t.room_walkin.execute({ room: "potato" }, {})), 'unique partial "potato" resolves')

// Every partial name that hits 2+ rooms must ASK, never pick the first.
for (const q of ["jigsaw", "jig", "source", "matrix", "M", "-", "s"]) {
  const a = await t.room_walkin.execute({ room: q }, {})
  const asks = /matches \d+ rooms — I won't guess/.test(a)
  const exact = /^ROOM: /.test(a)
  assert(asks || exact, `"${q}" either resolves exactly or asks — never silently picks (${asks ? "asks" : "exact"})`)
  if (asks) assert(/Ask the user which one/.test(a), `"${q}" hands back a pick-list to ask with`)
}
// The two that used to silently misfire
const amb = await t.room_walkin.execute({ room: "jigsaw" }, {})
assert(/jigsaw_source/.test(amb) && /jigsaw-protocol/.test(amb), '"jigsaw" offers BOTH jigsaw rooms, picks neither')
assert(!/^ROOM: jigsaw_source/.test(amb), '"jigsaw" no longer defaults to jigsaw_source')
const m2 = await t.room_walkin.execute({ room: "M" }, {})
assert(!/cms-college-source/.test(m2.split("Ask the user which one")[0]), '"M" does not drag in cms-college-source')
// Restore fixture registry for the rest of the suite
fs.writeFileSync(
  `${MEM}/projects.md`,
  [
    "| name | path | status |",
    "|------|------|--------|",
    `| good | \`${FX}\` | active |`,
    "| gone | RETIRED 2026-09-20 (folder deleted) | was a thing |",
    "| missing | `C:/Users/Hp/Desktop/definitely-not-here` | registered but moved |",
    "| nope | path UNRESOLVED | need to ask the user |",
    "",
  ].join("\n")
)

console.log("\n=== sys_status ===")
const s = await t.sys_status.execute({}, {})
assert(/RAM:.*used \/ .* GB/.test(s) && /Disk C:/.test(s) && /opencode:/.test(s), "RAM + disk + self footprint")

console.log("\n=== push_git: SECRETS must block, loudly ===")
init(SEC)
fs.writeFileSync(`${SEC}/placeholder.ts`, "seed\n")
g(["add", "-A"], SEC)
g(["-c", "user.email=t@t.t", "-c", "user.name=t", "commit", "-m", "seed2"], SEC)
// Fixtures assembled at runtime so this test file itself never contains a
// contiguous secret-looking string (our own scanner + GitHub push protection
// would otherwise block the repo that ships the scanner).
const fakePat = "sbp_" + "0123456789abcdef0123456789abcdef"
const fakeAws = "AKIA" + "IOSFODNN7EXAMPLE"
fs.writeFileSync(`${SEC}/creds.txt`, `TOKEN=${fakePat}\n`)
fs.writeFileSync(`${SEC}/.env`, `AWS=${fakeAws}\n`)
const b1 = await t.push_git.execute({ message: "sneaky" }, { directory: SEC })
console.log(b1)
assert(/BLOCKED/.test(b1), "blocks the push")
assert(/supabase PAT/.test(b1), "content secret named")
assert(/secret-named file.*\.env/.test(b1), ".env named LOUDLY (not silently excluded)")
assert(!g(["log", "--pretty=%s"], SEC).includes("sneaky"), "no secret commit created")
assert(!g(["diff", "--cached", "--name-only"], SEC).includes("creds"), "staging rolled back")

fs.writeFileSync(`${SEC}/app.ts`, "export const x = 1\n")
const b2 = await t.push_git.execute({ message: "ok now", dir: SEC }, {})
assert(/secret-named file.*\.env/.test(b2), ".env still blocks even when only unrelated files changed")
fs.rmSync(`${SEC}/.env`)
fs.rmSync(`${SEC}/creds.txt`)
const ok1 = await t.push_git.execute({ message: "chore: real change", dir: SEC }, {}); assert(/PUSH FAILED/.test(ok1) && /real change/.test(ok1), "no remote -> honest PUSH FAILED, commit kept")

console.log("\n=== push_git: no message -> preview + reset, never invents ===")
fs.writeFileSync(`${FX}/src.ts`, "y")
const prev = await t.push_git.execute({ dir: FX }, {})
console.log(prev)
assert(/detected commit style/.test(prev), "offers repo style instead of inventing a message")
assert(!g(["log", "--pretty=%s"], FX).includes("chore"), "preview created no commit")
assert(g(["status", "--porcelain"], FX).length > 0, "changes still there, not discarded")

console.log("\n=== push_git: clean tree / no remote ===")
g(["add", "-A"], FX)
g(["-c", "user.email=t@t.t", "-c", "user.name=t", "commit", "-m", "wip"], FX)
assert(/Clean tree/.test(await t.push_git.execute({ dir: FX }, {})), "clean tree -> nothing to push")
fs.writeFileSync(`${FX}/z.ts`, "z\n")
const ok2 = await t.push_git.execute({ message: "docs: touch", dir: FX }, {}); assert(/PUSH FAILED/.test(ok2) && !/^Pushed\./.test(ok2), "never claims Pushed when push failed")
assert(/not a git repository/.test(await t.push_git.execute({ dir: "C:/Users/Hp" }, {})), "non-repo rejected cleanly")
assert(/Not a directory/.test(await t.push_git.execute({ dir: "C:/nope/nope" }, {})), "bad dir rejected cleanly")

for (const d of [FX, SEC, MEM]) fs.rmSync(d, { recursive: true, force: true })
console.log(fails ? `\n${fails} FAILURE(S)` : "\nALL PASS")
process.exit(fails ? 1 : 0)
