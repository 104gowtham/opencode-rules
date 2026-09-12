# Lessons shelf — mistakes + fixes (always logged, never gated)

Format per card: `when | what broke | root cause | the fix | the repeat`.

## Deploy / Cloudflare
- **2026-09-04 | Bundle markers live in the LAZY chunk** (`AdminDashboard-<hash>.js`), not the entry bundle — entry hash stays identical across deploys. To verify a deploy, grep the lazy chunk. Fix: stop diffing entry bundles.
- **2026-08-07 | Cloudflare git builds fail on stale `bun.lockb`** — Cloudflare auto-detects bun → runs `bun install --frozen-lockfile` → fails parsing the stale lockfile in ~4s, killing every push build. Fix: removed `bun.lockb`, install via npm. Repeat: never commit a bun lockfile to a CF Pages repo.
- **2026-08-07 | Supabase CLI token expires silently** — `supabase login` in non-TTY refuses without `--token sbp_...`. `secrets list` shows digests ONLY (values encrypted server-side — don't expect them back). Fix: `supabase login --token <PAT>`, renew on deploy.

## Testing / e2e
- **Playwright admin-session leak** — diagnostic runs leak gate sessions → next run 403s on every admin login (admin session cap). Fix: service-role `DELETE /admin_sessions?token=not.is.null`. Cleanup = default ritual after any live e2e.
- **Playwright route mocks are LIFO** — the LAST registered route wins. Fixed bug: a specific mock must be registered AFTER the generic one. Repeat: order matters, specific after generic.
- **Load flake ≠ code bug** — full `npm test` under heavy machine load fails with escalating "Test timed out in 5000ms" (1→4→8); at idle it's all green. Fix: retry idle. Never chase load flakes as code bugs.

## Code quality
- **CSV formula injection** (2026-08-07) — player-entered cells starting `=` `+` `-` `@` became live spreadsheet formulas. Fix: `csvCell()` doubles quotes + prefixes `'`.
- **Silent-fail admin actions** (2026-08-07) — `deleteLevel`/`clearPlayers` always toasted success with dead `.catch()`. Fix: return `{ok,error}`, honest toasts.
- **Side effects inside `setState` updaters** (2026-08-07) — `onPiecePlaced`/`setCompleted` inside `setPieces(prev=>…)` double-fired in StrictMode. Fix: compute outside, pass plain value. Repeat: never put side effects in updaters.

## Memory / machine
- **2026-09-11 | Don't assume repo locations** — `jigsaw_source` NOT found in `git/`, only `opencode-rules` + `Cakeproject` there. Rule: paths must come from the `projects.md` registry, never guessed. (jigsaw_source + cms-college-source paths still unresolved — ask the user.)