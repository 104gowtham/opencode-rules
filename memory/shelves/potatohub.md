# PotatoHub â€” active app idea (NOT started yet, design phase, 2026-08-09)
A PC-exclusive search engine + recommendation hub for "potato" (low-spec) PCs. The user is the architect; I build. Status: idea only â€” exams first, build after.

**Mission:** "bring potatohood to the light" â€” the potato bible. A curated index of software/games/tweaks that run on toaster hardware, plus the hand-holding newbies need. Not a raw crawler â€” curation is the product. User's framing: "PotatoHub = the friend who installs stuff for you."
**Why PC-exclusive:** Android app stores already gate installs by specs; the potato-PC user has no equivalent and needs it most (mods/configs/tweaks are Windows-focused). Scope stays honest. PC-only, no mobile app.

**The four aisles:** 1) games that run on potatoes 2) minecraft mods/modpacks 3) editing software that won't melt the CPU 4) PC tweaks/upgrades (RAM guides, lightweight OS configs, driver/thermal tricks). Minecraft is one shelf, NOT the whole store â€” the app upgrades potato PCs, full stop.

**Core features:**
- Search + filter over the curated database
- **"Will it run on my potato?"** spec filter / potato meter (user enters RAM/CPU/GPU, or a "detect my potato" in-browser read; verdict per item: barely / yes / smoooooth)
- **Recommendation engine tab** â€” the flagship: takes device specs + user interests â†’ suggests software/games/mods. Interest categories incl. gaming / editing / minecraft / **coding-dev** (JDK, Python, SQL, VS Code; if specs can't support heavy tools, suggest lighter alternatives like a lightweight editor + Node.js/web-dev environments). User can always choose freely, but the engine recommends best-for-spec AND uses community usage-history signals ("potato devs with your specs mostly chose ___") â€” collaborative filtering, the Netflix trick for potatoes. Engine gets smarter with usage = a moat.
- **Noob hand-holding** â€” the differentiator: plain-language step-by-step install guides, screenshots, "explain like I'm 5" jargon toggle ("edit config.yaml" â†’ "open this file, change the number, save"), direct download links (never raw GitHub pages that scare them). Potato users shouldn't need a terminal.

**Fry-risk rating (danger scale, NOT quality):** rates "will it fry your PC," not "is it good." 1 fry = raw potato (safe) â†’ 5 fry = ashes (fries your system). Icon changes per level: raw potato / baking potato / baked potato (on the safety line) / half-burnt (risky) / ashes. UI = **vertical danger meter with a marker icon that moves along the scale**, snaps to the 5 ticks, marker icon matches the rating, greenâ†’red coloring. Label it "fry risk" so 5 can't be misread as "recommended." (Possible alt: flip fries so 5 = safest â€” but meter is the cleaner read, no stars at all.)

**User designations (ranks):**
- **novice** â€” entry-level default for all new users
- **master potato** â€” PAID tier (premium). Money buys master.
- **potatohood mentor** â€” VOLUNTEER designation, application-based, open to BOTH novices and masters, earned not bought. Awarded for real contribution (mod packs on GitHub, guides, helping newbies â€” unpaid volunteers). The title that can't be bought = genuine status; also the magnet that attracts community legends (user cited Mumbo Jumbo / Dream-type figures) who don't need money, just an audience that gets them. Higher tier idea (unlocked): "the harvest" / "potato elder."
- Designation names are placeholder â€” mechanics ship first, names swap later ("the perfect name will ambush him in the shower").

**Premium ("spud" tier):** $2/mo normal, **$1/mo students (50% off)** â€” user's core audience IS students, framed as support not payment ("because we were you"). Future premium features: no ads, watchlist alerts (new potato-friendly mod dropped â†’ ping), saved potato loadouts, export setup/shopping lists. Free tier always free. Launch free + donations first; add premium only when community shows up and asks for it.

**Business reality (user is grounded):** NOT seeking Apple/Microsoft. Goal = humble pocket money over the long run (months-to-years), portfolio story, and a real asset that compounds while he studies. Realistic paths: affiliate links (Steam/Gamivo, fits the "friendly download" vision) â†’ ads once traffic exists â†’ donations (potato users are famously broke, vibes not income). No traffic = no money on day one; build for the story + skill first. Ambition tier: "not Gabe traffic-jumping fame, but a few thousand honest users who love it" â€” notch-tier trust, "as good as Steam" support (which user insists is actually good; the point = helpful, human, fast). "Steam-tier support, potato-tier prices, knight-tier heart."

**Marketing (zero-dollar, India-aware):** YouTube tutorials (biggest in India), Instagram reels, Telegram/WhatsApp groups (sleeper channel â€” Indian gaming/college groups run on Telegram), Reddit (r/lowendgaming, r/minecraft, r/feedthebeast), Discord, CurseForge/Modrinth (the modpack IS advertising), college classmates (free, nobody does it). TikTok is banned in India â€” never suggest it. Recommended core three: Reddit (community) + YouTube (tutorials) + Instagram (aesthetic), plus Telegram for India. Pick 3 to stay consistent, not 8 to abandon. Strategy: give first, ask later â€” a potato guide that ranks on Google turns readers into visitors.

**Build stack:** React + Supabase + Cloudflare Pages (identical to jigsaw_source â€” already proven on this machine), all free tiers. Custom domain ~$10/yr. Launchable for ~zero cost. Not started â€” no files, no repo yet.

**Bigger vision warning:** everything above is just ONE ELEMENT. The user said there's a larger underlying vision ("i havent even fully started going out on my actual idea") â€” the fry-meter and search are a tile of a bigger mural. Next session when he's ready: ask him what PotatoHub's real full mission is before building anything.

