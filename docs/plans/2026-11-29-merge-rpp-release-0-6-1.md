# Plan: merge retroPlayerPerformance into dev, tickets, release 0.6.1
Status: Complete
Host: claude · Planner: claude · Providers: claude+codex
Allowed providers: claude+codex
## Goal / Done when / Non-goals
Goal: (1) smart-merge retroPlayerPerformance into dev, (2) refresh/create tickets for remaining work via /to-tickets, (3) /git-commit, (4) bump patch to 0.6.1, /release and /promote, (5) /send-pr to main.
Done when: merge clean and full hook green, tickets updated, version 0.6.1, release + promote done, PR to main opened.
Non-goals: new features; bypassing the hook; merging the PR.
## Open questions
- [x] Zero questions: lock drafted, shown atop the preview.
## Contracts
MAP: graphify. Strictly sequential: merge -> verify -> tickets -> commit -> bump/release/promote -> PR.
## Waves
(see preview)
## Log
- Scout: RPP is 21 commits / 73 files ahead of dev (Mixtape polish + rack-import + followup tickets); `git merge-tree` reports no textual conflicts. Version 0.6.0 -> 0.6.1. Budget: claude ok, codex 5h 94% TIGHT (resets 14:26, now 14:06), route claude.
- User approved (ok); no further approvals.
- User: no push confirmation needed; on any failure fix -> commit -> push again until all green.
- Budget after 14:26: codex 5h 0%, week 48 vs 29 (tight by weekly rule); route=claude. DEVIATION: keeping codex for A1/A2/A3 per user's explicit 'let codex do most work'. A1 launched (codex sol).
- A1 done (merge staged; 2 J-Flap clashes fixed w/ tests; all checks pass). Launching A2 (codex ro) + A4 (haiku).
- A4: all pass (689 JS tests, cargo, build, lyricsedit) except albumlock.mjs timeout at cover-edit click (line 92). Launching A1b codex to diagnose/fix.
- A1b done: albumlock script selector fix (.al-coveredit now matches Clear button); no product change. Waiting A3.
- A2 done (analysis in scratchpad a2.md). A3 launched codex luna.
- Merged c9c5742; tickets 75cbbba; bump d99983b; staging CI green; tag v0.6.1-beta published (8 assets); main protected -> PR #4 dev->main. Promote done as part of release. Deviation: codex weekly budget tight, used codex anyway per user. Mix: 4 codex builders/analysts, 3 haiku/sonnet claude helpers (verifier, reachability, notes).
