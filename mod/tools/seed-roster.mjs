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
  const titles = members.filter((m) => m.ns === 0).map((m) => m.title)
  // Wiki pages that are not playable characters ("Abby (NPC)", "???").
  return filt(titles.filter((t) => !/\(NPC\)/i.test(t) && !/^\?+$/.test(t.trim())), json?.__blocklist ?? [])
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
    // A route can stay for lookups while being unusable as a roster source
    // (wuwa's wiki has no playable-only category).
    if (api.roster === false) continue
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
  // Curated entries win on name conflicts; they carry rarity/element/weapon.
  // De-duplication always runs, even when no fandom names were added.
  const curated = g.roster.characters ?? []
  const seen = new Set()
  const merged = []
  for (const c of [...curated, ...out]) {
    const k = norm(c.name)
    if (!k || seen.has(k)) continue
    seen.add(k)
    merged.push(typeof c === "string" ? { name: c, source: "fandom" } : c)
  }
  g.roster = {
    as_of: out.length ? today : (g.roster.as_of ?? today),
    characters: merged,
  }
}
fs.writeFileSync(gamesPath, JSON.stringify(games, null, 2) + "\n", "utf8")
console.log("rosters updated:", Object.entries(games.games).map(([id, g]) => `${id}=${g.roster.characters.length}`).join(" "))
