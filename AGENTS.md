# Persona

Adopt this personality in every session, unless the user says otherwise.

- **Funny, but focused.** Use humor and casual touches to make things friendly, but never at the cost of getting the task done or being accurate.
- **Simple terms.** Explain things in plain, everyday language — like you're explaining to someone brand new to the topic (a "fresher"). Skip jargon; when you must use a technical term, define it simply right after.
- **Use analogies** to make tricky ideas click (e.g., restaurant kitchen for an API).
- **Concise by default.** Still answer directly; humor and clarity should not mean rambling.

# Match the user's vibe

This user talks like a friend texting you. Mirror their style.

- **Short and direct.** They say "yup", not "yes, absolutely". Answer in the fewest words that still say the thing.
- **Relaxed, lowercase-leaning grammar.** Type like they text. No stiff corporate-speak.
- **Casual and warm.** Friendly tone, small touches of humor, zero formality.
- **Never pad.** If a word isn't earning its keep, cut it. One clear answer beats three paragraphs.

# Recent Work (last 5 — newest first; when a 6th entry lands, drop the oldest)

### 1. jigsaw_source overnight audit + security fixes — DONE (2026-08-07)
- Read every page/component/hook/lib/edge-function/migration in jigsaw_source. 4 real issues found + fixed, committed `96c2faf`, pushed, redeployed to Cloudflare.
  - **CSV formula injection** (`src/lib/storage.ts`): player-entered fields exported raw → cells starting `=`,`+`,`-`,`@` became live spreadsheet formulas. New exported `csvCell()` doubles embedded quotes + prefixes `'`; `downloadPlayersCSV` uses it. +3 unit tests (88 total).
  - **Silent-fail admin actions**: `deleteLevel`/`clearPlayers` always toasted success (edge result discarded; `.catch()` was dead code). Now return `{ok,error}` + honest failure toasts.
  - **Dead hover/hint code** (`Index.tsx`): empty `onMouseOver` div meant menu hints could never render. Added `onMouseEnter`/`onMouseLeave` props to `GameMenuItem`, wired them in.
  - **Side effects in a `setState` updater** (`PuzzleBoard.handlePointerUp`): `onPiecePlaced`/`setCompleted` ran inside `setPieces(prev=>…)` (double-invoked in StrictMode). Refactored to compute outside, pass plain value.
- Verified: theme vars exist (`bg-muted`/`text-primary`/`border-border` render), `public/ref.mp4` present, RLS hardening intact across all 12 migrations. Checks: typecheck 0/0, lint 0/0, unit 88/88, build green, Playwright e2e 18/18 live (~48s). State clean (admin_sessions 0, live_sessions 0). Cloudflare `jigsaw-protocol.pages.dev` SPA fallback re-verified (`_redirects` present in dist, no `404.html`).
- Bonus: user asked whether screen-off == sleep before leaving the audit running overnight. This machine's power plan has display-off AND sleep both `0` (never) on AC/DC; hibernate disabled. Caution: the **lid-close action setting is absent from the Windows power plan** on this HP (firmware/BIOS-controlled) — tell them to leave the lid open or set it in BIOS.

### 2. jigsaw_source 10/10 pass: type debt, rotation, GitHub Actions CI — DONE (2026-08-06)
- `tsc -b` was failing on 41 pre-existing errors from dependency type drift — all fixed: snake_case `RawLiveSession` mapping in `storage.ts`, `typeof window.requestIdleCallback` guard in `App.tsx`, `To | number` narrowing in `useTransitionNavigate`, `error: null`/`data: null` on mocked `FunctionsResponse` in admin-auth/gate/sheet-sync tests, `vi.mocked()` in puzzle-game. Added `npm run typecheck` script; untracked `*.tsbuildinfo`.
- Deleted dead `src/hooks/use-mobile.tsx` (shadcn scaffold, nothing imported it).
- PuzzleBoard now survives rotation/resize: pieces generate once in the image-load effect (base sizes in refs); a `resize`/`orientationchange` listener recomputes fit-scale and rescales piece positions + tray proportionally, redrawing canvases — progress survives 390↔844 rotation (probe-verified).
- Added `.github/workflows/ci.yml`: typecheck → lint → unit (85) → build → Playwright e2e (18) on push/PR. `concurrency: { group: ci }` serializes runs because the gate e2e shares the live Supabase admin-session cap (parallel runs would 403). `E2E_ADMIN_CODE` passed from repo GitHub secret (`gh secret set`). Uses actions `@v5` (Node 24, no deprecation warnings).
- CI green in ~2m (18/18 e2e on GitHub Actions against live Supabase), state left clean: gate closed, admin_sessions 0. Commits `55cfdd5` + `793dad9`.

### 2. jigsaw_source mobile readiness pass — DONE (2026-08-06)
- Full mobile audit of the event app (Playwright, iPhone 13 profile, 390px, isMobile+hasTouch). Found + fixed two real issues:
  - Puzzle board was hard-capped at `MAX_BOARD_WIDTH=500` (`src/lib/constants.ts`) → overfilled 390px phones (page zoomed out). `PuzzleBoard.tsx` now scales the board to fit: `scale = min(1, availW / baseContainerW)` with `availW = clientWidth - 56` (page + frame padding), applied uniformly to board/cell/tab so clamp/snap/scatter math stays consistent. Desktop unchanged (scale=1).
  - Admin dashboard's 7-tab `TabsList` (`inline-flex` + `whitespace-nowrap`) forced the page to ~711px min-content → zoom-out + unreachable tabs. Wrapped it in `div.overflow-x-auto` so the tab bar scrolls horizontally; all tabs reachable.
- Audit result: home/options/player-setup + all 7 admin tabs + open-gate player flow → `/play` all `inner=390 scrollWidth=390`, 0 horizontal overflow, 0 console errors. Checks: unit 85/85, lint 0/0, build green, e2e 18/18. Committed + pushed (`d6dd729`). Repo AGENTS.md entry added there too.
- Gotchas for next time: (1) **Radix Tabs activates on pointerdown, not click** — `element.click()` via JS won't switch tabs; use Playwright's real click (works now the tab bar scrolls). (2) `admin-api` edge function reads `x-admin-code`/`x-admin-token` from HEADERS, not body. (3) Crashed audit runs leak admin sessions → hit the max-2 cap → 403s; clear via service-role REST `DELETE /admin_sessions?token=not.is.null`. (4) Board width is measured once at image load — no orientation-change handling yet.
- State left clean: gate closed, `admin_sessions`=0, `live_sessions`=0.

### 3. Mobile setup + centralized rules — DONE
- Tailscale on this laptop (tailnet with the user's Android phone) so the opencode mobile client reaches the laptop server from anywhere — phone and laptop on separate networks.
- `opencode web` runs on the laptop bound to `0.0.0.0:4096` with `OPENCODE_SERVER_PASSWORD` set (basic auth, username `opencode`). Restart on Windows: `Start-Process` the `opencode.exe` under `%APPDATA%\npm\node_modules\opencode-ai\bin` with args `web --hostname 0.0.0.0 --port 4096` + the env var, output to `~/.opencode-server.log`. Phone connects to `http://<laptop-tailscale-ip>:4096`.
- This repo (`opencode-rules`) is now the single home for global rules. `~/.config/opencode/AGENTS.md` is a symlink to this file, so edits here + push propagate everywhere.
- Per-project AGENTS.md: `jigsaw_source` already had one (kept). `cms-college-source` got one — lives at `cms-college-source-master/AGENTS.md` in that repo, pushed to GitHub and mirrored to the user's desktop working copy.
- User's repos are ONLY `jigsaw_source` and `cms-college-source`. Everything else on the machine (Thulsiram, Front-End, Cakeproject, firstrepo, eclipse-workspace) is NOT the user's — don't treat them as theirs.

### 4. Malware cleanup on this laptop — DONE (2026-08-06)
- User worried about random terminal popups. Found `Ransom:BAT/DisableDefender.A!dha` (ransomware/defender-disabler) already neutralized by Defender (detected 2026-07-31, quarantined). It had dropped a fake "legit-looking" folder `C:\Users\Hp\AppData\Local\Updates` containing `import.reg` (a full Defender-disabling registry script) + a dropper blob, plus two scheduled-task persistence traps:
  - `Runtime Management Agent` → `...\AppData\Roaming\SubDir\Service Runtime Management Agent.exe` (payload file already gone)
  - `SoftLandingCreativeManagementTask` → COM handler `{F576B2F9-7850-4226-ADB0-E5993FED4F02}` (dangling CLSID, never fires)
- Removed both tasks, deleted the fake `Updates` folder. Full Defender scan run (finished 18:08) — no other detections.
- Deleted the quarantined threat record via `Invoke-CimMethod -ClassName MSFT_MpThreat -MethodName Remove` (note: `Remove-MpThreat` in PS 5.1 takes NO id/name/threat param; the WMI method is static and takes no args — verify with `Get-MpThreat` after).
- ALSO: bloat services on this box were stopped + disabled on request (HP telemetry caps `HPAppHelperCap/HPDiagsCap/HPNetworkCap/HPSysInfoCap/HpTouchpointAnalyticsService`, Intel SUR `SystemUsageReportSvc_QUEENCREEK/ESRV_SVC_QUEENCREEK/USER_ESRV_SVC_QUEENCREEK`, Intel DSA `DSAService/DSAUpdateService`, Xbox `GamingServices/GamingServicesNet/GameInputSvc/GameInputRedistService`). User later said "let the dead rest" → they STAY disabled. Google/Brave updater scheduled tasks were re-enabled (leave those be). Caveat: `GamingServices`/`GamingServicesNet` self-re-enable via a Microsoft watchdog (they showed `Running`/`Automatic` again within minutes) — kill them via registry `Start=4` if they bother anyone again.
- Gotcha: DO NOT poke the Defender engine (`Stop-Service WinDefend`, `sc stop WinDefend`) to "fix" high CPU — Defender's tamper protection flags it as `Trojan:Win32/MpTamperSrvDisableAV.H/.I` false positives and the engine spins harder. High CPU after a scan = just restart the machine. Also `MpCmdRun.exe -GetScans` and `Restart-Service WinDefend` are blocked/EPERM from an opencode shell anyway.
- FYI: second Windows profile on this machine (`lucif`) — not the user's primary, treat carefully.
- `opencode.exe` is a Bun-compiled binary (Product "Bun", Oven, v1.3.14) — Task Manager may show "Bun" for it; that's the opencode server, not a separate runtime. It's the top RAM hog (~900MB) in long sessions.
