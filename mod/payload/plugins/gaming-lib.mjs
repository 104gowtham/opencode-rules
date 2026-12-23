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
export const loadState = () => readJson(statePath(), structuredClone(EMPTY_STATE))
export const saveState = (o) => writeJson(statePath(), o)

// A game id resolves by exact id, then display name, then alias/fuzzy.
// Ambiguity is returned, never guessed (same rule as room_walkin).
// `games` may be the full registry (loadGames()) or a bare games map.
export function findGame(games, q) {
  const key = String(q ?? "").trim().toLowerCase()
  if (!key) return null
  const all = Object.entries(games?.games ?? games ?? {})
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

// --- ledger ---------------------------------------------------------------

// A corrupt ledger is flagged, not silently read as an empty roster.
// A missing file and an unparseable file are different states: the first is
// "nothing captured yet", the second is data loss the caller must see.
export function loadLedger() {
  let text
  try {
    text = fs.readFileSync(ledgerPath(), "utf8")
  } catch {
    return structuredClone(EMPTY_LEDGER)
  }
  let raw
  try {
    raw = JSON.parse(text)
  } catch {
    return { ...structuredClone(EMPTY_LEDGER), corrupt: true }
  }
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
  for (const [gid, g] of Object.entries(games?.games ?? games ?? {})) {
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
  // Only fields the caller actually passed may change: naming an existing account
  // with no arguments must not blank its characters/pity/notes.
  const patch = {}
  for (const k of ["server", "ar", "characters", "resources", "pity", "notes"])
    if (account[k] !== undefined) patch[k] = account[k]
  const shaped = { label: account.label, server: "", ar: null, characters: [], resources: {}, pity: {}, notes: [], ...patch }
  if (i >= 0) accounts[i] = { ...accounts[i], ...patch }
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

// --- tracker --------------------------------------------------------------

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

// --- rendering ---------------------------------------------------------------

// One readable line for a free-income block: prefer the per-day figure, fall back
// to the per-cycle figure (and its pull count), else "unknown". Never invents.
export function renderIncome(free_income) {
  if (!free_income || typeof free_income !== "object") return "unknown"
  const { unit, per_day, per_cycle, per_cycle_pulls, source } = free_income
  let body = null
  if (typeof per_day === "number") body = `${per_day}/${unit ?? "?"}`
  else if (typeof per_cycle === "number") {
    body = typeof per_cycle_pulls === "number"
      ? `${per_cycle_pulls} pulls/cycle (${per_cycle} ${unit ?? "?"})`
      : `${per_cycle} ${unit ?? "?"}/cycle`
  }
  if (!body) return "unknown"
  return source ? `${body} — source: ${source}` : body
}

// One readable blob for a game's live state: version, banner rows with honest date
// phrasing, free income, the tier-data caveat, sources. Never prints a bare `null`.
export function renderState(display, block, head = "") {
  const lines = [`${display} — ${block?.version ?? "?"}`]
  if (head) lines.push(head)
  const banners = block?.banners ?? []
  lines.push(banners.length ? "banners:" : "banners: none recorded")
  for (const b of banners) {
    const when =
      b.from && b.to ? `${b.from} → ${b.to}` :
      b.to ? `ends ${b.to}` :
      b.from ? `from ${b.from}` :
      "dates not announced"
    const conf = b.confidence ? ` [${b.confidence}]` : ""
    const chars = (b.characters ?? []).join(", ")
    lines.push(`• ${b.phase ?? b.name ?? "banner"} (${when})${chars ? ` — ${chars}` : ""}${conf}`)
  }
  lines.push(`free income: ${renderIncome(block?.free_income)}`)
  if (block?.tier_data_status) {
    const t = block.tier_data_status === "none"
      ? "none — no reliable community ranking exists yet, so answer 'unranked'"
      : block.tier_data_status
    lines.push(`tier data: ${t}`)
  }
  const src = block?.sources_used ?? []
  if (src.length) lines.push(`sources: ${src.join(", ")}`)
  return lines.join("\n")
}

// --- snapshot -------------------------------------------------------------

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
      const chars = a.characters ?? []
      const shown = chars.slice(0, 40).join(", ")
      const more = chars.length > 40 ? ` +${chars.length - 40} more` : ""
      const pity = Object.entries(a.pity?.banners ?? {}).map(([k, b]) => `${k} ${b.count ?? 0}`).join(", ")
      const pityBit = pity || (a.pity?.since_5star != null ? `pity ${a.pity.since_5star}` : "")
      lines.push(`- ${gid} · ${a.label}${a.server ? ` (${a.server})` : ""} — AR ${a.ar ?? "?"} — ${chars.length} chars${shown ? `: ${shown}${more}` : ""} — ${res || "no balances"}${pityBit ? ` — ${pityBit}` : ""}`)
      if (a.notes?.length) lines.push(`  - notes: ${a.notes.join(" | ")}`)
    }
  }
  return lines.join("\n")
}

// --- pity -----------------------------------------------------------------
//
// Scope locked by the user 2026-11-02: "we dont need every 4* char/lc/weapon or
// 3*s, we just need pity count, 50/50 win/lose."
//
// So a banner stores only: pulls since the last 5-star, whether the rate-up is
// guaranteed, optional fate points, and a short log of 5-star rows. The count is
// DERIVED from that log, so the ledger cannot drift out of sync with reality —
// one line per 5-star is the whole maintenance cost.

export function pityBanners(games, gameId) {
  return games?.games?.[gameId]?.pity_rules?.banners ?? {}
}

const asBool = (v) => {
  if (v === true || v === "true" || v === "yes" || v === "won") return true
  if (v === false || v === "false" || v === "no" || v === "lost") return false
  return null
}

export function findAccount(ledger, gameId, label) {
  const accounts = ledger?.games?.[gameId]?.accounts ?? []
  if (!label) return accounts.length === 1 ? accounts[0] : null
  return accounts.find((a) => norm(a.label) === norm(label)) ?? null
}

export function addPull(ledger, gameId, pull = {}) {
  const next = structuredClone(ledger ?? structuredClone(EMPTY_LEDGER))
  next.games ??= {}
  next.games[gameId] ??= { accounts: [] }
  const account = findAccount(next, gameId, pull.account)
  if (!account)
    return { ...next, error: `no account${pull.account ? ` labelled "${pull.account}"` : ""} in ${gameId} — create it first (gacha account) or name one` }
  const banner = String(pull.banner ?? "").trim()
  if (!banner) return { ...next, error: "pull needs a banner key (character / weapon / standard … see gacha account)" }
  account.pity ??= {}
  account.pity.banners ??= {}
  const b = (account.pity.banners[banner] ??= { count: 0, guarantee: false, fate: 0, fives: [] })
  b.fives ??= []
  const rule = pull.rule ?? null

  if (pull.name) {
    const won = asBool(pull.won)
    b.fives.push({
      name: String(pull.name),
      date: pull.date ?? today(),
      pulls: pull.pulls != null ? Number(pull.pulls) : null,
      won,
    })
    b.fives.sort((x, y) => String(x.date).localeCompare(String(y.date)))
    b.count = 0
    if (won === true) b.guarantee = false
    else if (won === false) b.guarantee = rule?.guarantee_after_loss === true
    if (rule?.fate_points) b.fate = 0 // a 5-star resets Epitomized Path
  } else if (pull.count != null) {
    const n = Number(pull.count)
    if (!Number.isFinite(n) || n < 0) return { ...next, error: "count must be a non-negative number" }
    b.count = Math.floor(n)
  } else {
    return { ...next, error: "pull needs either `name` (a 5-star you just got) or `count` (your pity right now)" }
  }
  if (pull.guarantee != null) b.guarantee = asBool(pull.guarantee) === true
  if (pull.fate != null) b.fate = Math.max(0, Math.floor(Number(pull.fate) || 0))
  next.updated_at = new Date().toISOString()
  return next
}

export function renderPity(games, gameId, account) {
  const g = games?.games?.[gameId]
  const rules = pityBanners(games, gameId)
  const banners = account?.pity?.banners ?? {}
  const head = `${g?.display ?? gameId} · ${account?.label ?? "?"}${account?.server ? ` (${account.server})` : ""} — pity`
  const keys = Object.keys(banners)
  if (!keys.length && account?.pity?.since_5star == null) return `${head}\n  nothing tracked yet — log a 5-star (name) or a bare count`
  const lines = [head]
  for (const k of keys) {
    const b = banners[k]
    const r = rules[k]
    const count = Math.max(0, Math.floor(Number(b.count) || 0))
    const parts = []
    if (r?.hard) parts.push(`${count}/${r.hard}`, `${Math.max(0, r.hard - count)} to hard`)
    else parts.push(`${count} pulls`)
    if (b.guarantee) parts.push("next 5★ guaranteed rate-up")
    else if (r?.rate_up_split === 0.5) parts.push("next 5★ = 50/50")
    else if (r?.rate_up_split === 0.75) parts.push("next 5★ = 75/25")
    else if (r?.rate_up_split === 1) parts.push("rate-up always, no split")
    if (r?.fate_points) parts.push(`fate ${b.fate ?? 0}/${r.fate_points}`)
    if (r && r.verified === false) parts.push("rules unverified")
    lines.push(`  ${String(r?.label ?? k).padEnd(16)} ${parts.join(" · ")}`)
    if (r?.soft && count >= r.soft) lines.push(`    ⚠ past soft pity (${r.soft}) — odds already climbing`)
    if (r && !r.hard) lines.push(`    hard pity unknown — not guessed`)
    const last = (b.fives ?? [])[(b.fives ?? []).length - 1]
    if (last) {
      const tail = last.pulls != null ? ` at ${last.pulls} pulls` : ""
      const won = last.won === true ? " — won the split" : last.won === false ? " — LOST the split" : ""
      lines.push(`    last 5★: ${last.name} — ${last.date}${tail}${won}`)
    }
  }
  const legacy = account?.pity?.since_5star
  if (legacy != null && !keys.length) lines.push(`  legacy counter: ${legacy}`)
  return lines.join("\n")
}
