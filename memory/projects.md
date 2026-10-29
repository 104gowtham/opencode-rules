# Projects registry — THE truth for room walk-ins. `name → path`.
Fuller names are the address; folder name is irrelevant. Ask the user to paste unknown paths (first-use flow).
**The projects home (user-confirmed 2026-09-12): `C:\Users\Hp\Desktop\projects`** — all devel clones live here. Remember it, never re-ask.
All paths below were reconciled against `gh repo list` (2026-09-12, user pasted `Desktop\projects`).

| name | path | status |
|------|------|--------|
| vanilla-server | RETIRED 2026-09-20 (project folder deleted) | was a dedicated MC server. Its world was moved to `.minecraft\saves\isekai-crew`, but that save is **GONE as of 2026-09-30** — `saves\` holds only `New World` (61MB, 468 regions, created 09-22) + `gen-test` (empty, Chunky pregen test). No copy on any drive. MC modpack line = CONCLUDED 2026-09-30 |
| opencode-rules | `C:\Users\Hp\git\opencode-rules` | the brain room — persona + memory source of truth |
| aot-vanguard | DELETED 2026-09-30 (folder nuked, 595MB; git repo had 0 commits) | was AOT Vanguard modpack + dedicated Fabric server (Paradis overworld, playit tunnel). Mod list + setup scripts spec backup: `AppData\Local\Temp\opencode\aot-vanguard-spec-backup` (15KB). Individual mod jars in `.minecraft\mods` KEPT (20 jars) |
| jigsaw_source | `C:\Users\Hp\Desktop\projects\jigsaw_event\jigsaw_saource` | active, auto-deploys, clean on main |
| cms-college-source | zip export only: `C:\Users\Hp\Desktop\projects\cms_clg_web\cms-college-source-master` (NOT a git clone) | user's, inactive |
| potatohub | `C:\Users\Hp\Desktop\projects\potatohub` | HAS a GitHub repo + local clone — no longer unborn! see ideas shelf |
| Benny-AI | `C:\Users\Hp\Desktop\projects\Benny-AI` | public GH repo `lucifer098123-beep/Benny-AI` |
| timetable-app | `C:\Users\Hp\Desktop\projects\timetable-app` | Expo SDK 57 RN app (expo-notifications, 1.21). **MOBILE BUILD TOOLCHAIN DELETED 2026-09-27** — Android SDK 8.1GB + .gradle 2.8GB gone, no APK builds without re-downloading the SDK. Uncommitted `M app.json` + `M package.json` (added `package` id, switched to `expo run:android`) still parked |
| teyvat-craft | RECYCLED 2026-09-21 (local folder moved to Recycle Bin) | GH repo `lucifer098123-beep/teyvat-craft` still exists as vault |
| jigsaw-protocol | GitHub repo only (no local folder seen) | private, created 2026-08-21 |
| m2-mcq | `C:\Users\Hp\Desktop\projects\womens_rights_full_150_questions_webapp` | 150 M2 MCQs. Replaced the Women's Rights app IN PLACE 2026-10-29 (WR preserved in git tag `wr-backup`). Vanilla static; `npm run build` (JSON→questions.js), `npm test` (19 headless DOM-shim checks), `npm run deploy`. GH `104gowtham/m2-mcq` (private, renamed from womens-rights-mcq) → https://m2-mcq.pages.dev. Folder name kept for continuity — it lies, trust this row |