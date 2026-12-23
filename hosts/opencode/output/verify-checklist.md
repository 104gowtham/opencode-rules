# Verify Checklist — opencode

1. AGENTS.md exists and is valid UTF-8
2. opencode.jsonc instructions point at correct AGENTS.md and index.md (via env)
3. tools present: rooms_list, room_walkin, push_git, sys_status, gacha, say
4. plugins load (4): auto-model-fallback, context-guard, toolbelt, dcp-pruned
5. private benny commands present: 12 in benny/commands/, not in built-in slash list
6. cli.json registers ./benny/launcher TUI plugin; /benny opens the launcher dialog
7. gaming data dir exists, games.json installed, ledger.json + state.json survive
8. mcp: vision + gmail enabled, cloudflare family disabled
9. memory index wired: ${BENNY_ROOT}/memory/index.md readable
10. secrets present: NVIDIA_API_KEY in env, secrets.local.md, service.json
11. tests green: node tests/gaming.test.mjs, node tests/mod.test.mjs, node tests/toolbelt.test.mjs
