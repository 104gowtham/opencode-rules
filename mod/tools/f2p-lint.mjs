// f2p-lint.mjs — smoke test over benny's own output.
// Flags IMPERATIVE purchase language. Affordability talk ("you can't afford X until
// Nov 12") and saving advice are FINE — they are the free plan, not a sale.
// Run: node mod/tools/f2p-lint.mjs <file.txt>   (or pipe text on stdin)
import fs from "node:fs"

const PATTERNS = [
  /\btop[\s-]?up\b/i,
  /\bbuy\b/i,
  /\bpurchase\b/i,
  /\bpay\b(?!\s*(?:off|with\s+starcrystal))/i,
  /\bpaying\b/i,
  /\bspend\b/i,
  /\bspending\b/i,
  /\bwelkin\b/i,
  /\bpaid\s+(?:battle\s+)?pass\b/i,
  /\bcredit\s+card\b/i,
  /\bmoney\b(?!\s*(?:isn'?t|is\s+not)\b)/i,
  /\breal[- ]money\b/i,
  /\bpc\s+(?:top|shards)\b/i,
]

export function scan(text) {
  const hits = []
  for (const re of PATTERNS) {
    const m = String(text ?? "").match(re)
    if (m) hits.push(m[0])
  }
  return hits
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop())
if (isMain) {
  const file = process.argv[2]
  const text = file ? fs.readFileSync(file, "utf8") : fs.readFileSync(0, "utf8")
  const hits = scan(text)
  if (hits.length) {
    console.log("F2P LINT FAILED — purchase language found:")
    for (const h of hits) console.log("  • " + h)
    process.exit(1)
  }
  console.log("F2P lint clean.")
}
