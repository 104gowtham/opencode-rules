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
