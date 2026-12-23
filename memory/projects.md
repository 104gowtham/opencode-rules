# Projects registry — THE truth for room walk-ins. `name → path`.
Fuller names are the address; folder name is irrelevant. Ask the user to paste unknown paths (first-use flow).
**The projects home (user-confirmed 2026-09-12): `C:\Users\Hp\Desktop\projects`** — all devel clones live here. Remember it, never re-ask.
Reconciled against an actual folder scan **2026-11-23** (16 folders) plus `gh repo list` (2026-09-12). Statuses below are the current call, not aspirations.

| name | path | status |
|------|------|--------|
| opencode-rules | `C:\Users\Hp\git\opencode-rules` | the brain room — persona + memory source of truth |
| jigsaw_source | `C:\Users\Hp\Desktop\projects\jigsaw_event\jigsaw_saource` | active, auto-deploys, clean on main |
| potatohub | `C:\Users\Hp\Desktop\projects\potatohub` | GH repo `104gowtham/potatohub`; active idea, design phase — revisit the "bigger vision" question (overdue since 08-20) |
| Benny-AI | `C:\Users\Hp\Desktop\projects\Benny-AI` | local remote = `104gowtham/Benny-AI` (older notes said `lucifer098123-beep` — remote is truth); **531 uncommitted files as of 11-23**, needs its own look |
| timetable-app | `C:\Users\Hp\Desktop\projects\timetable-app` | Expo SDK 57 RN app. Mobile build toolchain deleted 2026-09-27 (Android SDK 8.1 GB + .gradle 2.8 GB) — no APK builds without re-downloading. Uncommitted `M app.json` + `M package.json` still parked |
| tap-in | `C:\Users\Hp\Desktop\projects\tap-in` | Next.js + Supabase, **no git repo**, 850 MB before trim. Contains `.env.local` (secret) — keep, never paste |
| tap-in-lite | `C:\Users\Hp\Desktop\projects\tap-in-lite` | Next.js, local git **with no remote — only copy exists**, 10 dirty files, `.env.local` present. Keep carefully |
| portfolio | `C:\Users\Hp\Desktop\projects\portfolio` | local git **with no remote — only copy exists**, 7 dirty files. Keep carefully |
| test_site | `C:\Users\Hp\Desktop\projects\test_site` | local git, no remote, clean; contains `.sketchfab.token` (secret) |
| cms-college-source | zip export only: `C:\Users\Hp\Desktop\projects\cms_clg_web\cms-college-source-master` (NOT a git clone) | user's, inactive; 1.26 GB before trim |
| gnome-slim | `C:\Users\Hp\Desktop\projects\gnome-slim` | GNOME slimming guide for low-RAM Arch boxes; GH remote `104gowtham/gnome-slim`, clean |
| BABBAGE_KIT | `C:\Users\Hp\Desktop\projects\BABBAGE_KIT` | showroom spec/audit utility scripts (INSPECT.BAT, AUDIT.ps1, EXORCISM.BAT), tiny — keep |
| opencode-pack | `C:\Users\Hp\Desktop\projects\opencode-pack` | 0.1 MB legacy config fragments (`bloatclean.md`, persona, commands, `opencode.json`) |
| womens_rights vault | `C:\Users\Hp\Desktop\projects\womens_rights_full_150_questions_webapp.zip` | 4-file source vault (`public/*`, `src/questions.json`) of the deleted app — keep |
| vanilla-server | RETIRED 2026-09-20 (project folder deleted) | was a dedicated MC server. Its world was moved to `.minecraft\saves\isekai-crew`, but that save is **GONE as of 2026-09-30** — `saves\` holds only `New World` (61MB, 468 regions, created 09-22) + `gen-test` (empty, Chunky pregen test). No copy on any drive. MC modpack line = CONCLUDED 2026-09-30 |
| aot-vanguard | DELETED 2026-09-30 (folder nuked, 595MB; git repo had 0 commits) | was AOT Vanguard modpack + dedicated Fabric server (Paradis overworld, playit tunnel). Mod list + setup scripts spec backup: `AppData\Local\Temp\opencode\aot-vanguard-spec-backup` (15KB). Individual mod jars in `.minecraft\mods` KEPT (20 jars) |
| teyvat-craft | RECYCLED 2026-09-21 (local folder moved to Recycle Bin) | GH repo `lucifer098123-beep/teyvat-craft` still exists as vault |
| jigsaw-protocol | GitHub repo only (no local folder seen) | private, created 2026-08-21 |
| m2-mcq | DELETED 2026-10-30 (user-ordered full takedown, no backup kept) | was 150 M2 MCQs (which itself replaced the Women's Rights app in place 2026-10-29; WR lived only as git tag `wr-backup` inside it, so WR went too). Gone: Cloudflare Pages project `m2-mcq`, GH repo `104gowtham/m2-mcq` (which was the renamed womens-rights-mcq repo — WR had no separate repo), local folder `Desktop\projects\womens_rights_full_150_questions_webapp`. Earlier Pages projects `womens-rights-mcq` was already deleted 2026-10-29. Surviving artifacts, NOT deleted: `Desktop\m2_formatted.xlsx` (user's Excel deliverable) + the zip vault above. `jigsaw-protocol` untouched |
| pixelmon | DELETED 2026-11-23 (5 empty folders only) | leftover from the concluded MC modpack line |
| data\logs | DELETED 2026-11-23 (one stale `autopush_watcher.log`; empty `data` folder removed too) | — |
| Showroom_test_run | DELETED 2026-11-23 (duplicate of BABBAGE_KIT: `SPECS_REPORT` + `BABBAGE.BAT`) | — |

**Cleanup 2026-11-23 (safe clean, user-approved):** `node_modules` stripped from 7 projects — `cms_clg_web\cms-college-source-master`, `jigsaw_event\jigsaw_saource`, `tap-in`, `tap-in-lite`, `portfolio`, `timetable-app`, `potatohub`. Every one had an adjacent `package-lock.json`; restore with `npm ci`. Source, `.env.local`/token files, and git history untouched. Manifest + report: `%TEMP%\opencode\projects-cleanup\`. No project with code or secrets was deleted.
