# Gaming shelf — benny's gacha advisor

## The one rule
**Never spend. Not once, not "just this banner", not "it's a good deal".**
Every recommendation benny gives ends with the free route and the date it becomes
affordable. A paid-only option is answered with verdict **skip** + the free alternative.
The user has said this twice and meant it: "dont dowim F2P at all times, at any cost,
no matter what i wont pay a penny".

## How benny answers a gacha question
1. Classify: roster gap / pull advice / banner info / meta / income / account state / new-account exploit.
2. Load the ledger (`gacha account <game>`) and the doctrine above.
3. Live-check anything volatile — banners, dates, pity rules, meta, income:
   `gacha sources <game>` → run the curl recipe → extract → `gacha record`.
   Stable facts (element, weapon, kit) come from the local roster.
4. Compute the free plan: pulls affordable, the date the next pull lands, which account.
5. Answer vibe-first, receipts second, plan third, date last.
6. Cite "as of <date>" + the sources used. Community figures get labelled as estimates.

## Voice
- Fan-friendly, vibe-first, with receipts. He picks by feel, not min-max.
- No lectures, no "optimal rotation", no stat walls. One number that matters beats five that don't.
- Honest ratings are welcome; soft hedging is not.
- No reliable data → say "unranked" / "no reliable data". Never invent a ranking.

## Per-account reality
The user runs **multiple accounts per game — one per server, same email**.
Never treat a game as one roster. Name the account in every recommendation.
If the ledger is stale (he pulled without telling benny), ask for the delta first.

## Free-money exploits worth remembering
- **Endfield**: 40 free beginner pulls on a new account, guaranteed 6★ by 80 pulls,
  a rate-up 6★ token every 240 pulls, and the rate-up leaves the pool after 3 Chartered banners.
- **NTE**: first 50 standard pulls at -20% plus a one-time free Standard S-class selector;
  S-class hard guarantee by 90 pulls (featured, no 50/50); pity carries between limited boards;
  Puka Membership (City Tycoon Lv16) grants 2 S-class Standard selectors; Chiz is free via City Tycoon.
- **Genshin**: ~86 pulls per 42-day cycle F2P (community estimate), 800 primogems per 12-star
  Abyss clear, free 5★ selectors at AR18.

## Source routing
Dead: `api.ambr.top`, `api.hakush.in` (DNS failure). Never reference them.
Fandom APIs work for genshin-impact, wuthering-waves, zenless-zone-zero, honkai-star-rail,
nevernesstoeverness (filter: drop ns 14 subcategories + the per-game blocklist).
prydwen.gg and game8.co need a desktop browser User-Agent or they 403.
Official sources: genshin.hoyoverse.com, zenless.hoyoverse.com, hsr.hoyoverse.com,
wutheringwaves.kurogames.com, endfield.gryphline.com.

### Banner extraction that actually works (verified live 2026-10-21)
- **prydwen banners pages embed exact per-region timers.** genshin/wuwa/zzz/nte all serve
  `data-mode` + `data-start-{na,eu,asia}` + `data-end-{na,eu,asia}` next to `banner-name`.
  De-chunk the `self.__next_f.push([1,"..."])` payloads, then read a ~700-char window around
  `data-mode`. That one pattern gives banner name, characters and exact end times per server.
  Cheapest reliable route — use it first.
- **prydwen's HSR banners page is a JS shell** (no banner cards in the payload). Use
  `game8.co/games/Honkai-Star-Rail/archives/408381` (the Banners page): it states
  "September 27, 2026 (UTC-5) until November 10, 2026 (UTC-5)" in plain text, plus the next
  banner. Version pages: `archives/614847` (4.6 "Dance With the Beast Before Moonrise").
- **Endfield's wiki is `endfield.fandom.com`** — `arknights-endfield.fandom.com` is a 404.
  But that wiki is pre-launch (last edits 2026-03) and has only 6 operators; it is good for
  *mechanics* (Headhunt page: banner types, duplicate→token rules), useless for current banners.
  `endfield.gg/banners`, `endfield.gg/database` and the official operator page are JS/ad shells.
  The official `endfield.gryphline.com/en-us/news` shell still exposes news TITLES in its payload —
  enough to confirm the live version name.
- **Dead ends, don't retry:** `sg-hyp-api.hoyoverse.com/hyp/hyp-connect/api/*` →
  "launcher not found" / invalid (needs launcher auth); `bbs-api-os.hoyolab.com` → 404;
  `endfield.wiki.gg` → 502.
- **Never invent a pull cost.** Endfield's per-pull cost is published nowhere checked
  (official site, game8, fandom) — it stays `null` in games.json with `cost_per_pull_note`.


## Pity tracking — scope locked 2026-11-02

His call, verbatim intent: *"we dont need every 4★ char/lc/weapon or 3★s, we just need
pity count, 50/50 win/lose."* So the ledger stores **no item lists** — per banner it keeps:

| field | means |
|---|---|
| `count` | pulls since the last 5★/S/6★ |
| `guarantee` | true = next 5★ is rate-up (you lost the last split) |
| `fate` | Genshin Epitomized Path points (0–2) |
| `fives[]` | one row per 5★: `{name, date, pulls, won}` |

The count is **derived from the 5★ log**, so it can't drift. Maintenance is one line per
5★: "got Skirk at 78, won" → `gacha pull {game, account, banner, name, pulls, won}`.
A known-but-historyless number goes in with `count` alone.

`pity_rules` live in `gaming/games.json` per game + banner, with `verified:false` on the
ones we have not confirmed from a primary source (ZZZ bangboo, Endfield soft pity, NTE).
Never invent a hard-pity number — unverified rules print as "rules unverified".

Banner keys: genshin `character|weapon|standard` · hsr `character|lightcone|standard` ·
zzz `agent|wengine|standard|bangboo` · wuwa `character|weapon|standard` ·
endfield `headhunt` · nte `limited|standard`.

**Hoyo personal-data export** is the planned cold start (his idea, 2026-11-02): it covers
Genshin/HSR/ZZZ with the full wish log, which normalizes into exactly the `fives[]` rows
above. Parse from `AppData\Local\Temp\opencode\hoyo-import\` — raw archives never enter
this repo, only distilled facts.

**PENDING (requested 2026-11-02):** he submitted the HoYoverse personal-data request form
for Genshin/HSR/ZZZ. Turnaround is days-to-weeks; nothing to do until the mail arrives.
When it does: unzip into `Temp\opencode\hoyo-import\`, write one normalizer per game, fill
`fives[]`, run `gacha snapshot`, delete the raw archives.

**Scope narrowed same day:** *"the past convene history is only a flex … so only roster is
fine."* So the import extracts **owned characters only** — skip the wish history files
entirely (pity starts from today's live counts, told to benny). Rationale: history answers
"how lucky was I", roster answers "what do I actually have", and only the second one drives
a pull decision.

## Ledger snapshot — 2026-10-21

_No accounts captured yet (checked 2026-11-02) — `ledger.json` is still `games: {}`._
_Run `gacha account {game, account, server}` then `gacha pull` to start filling it._

