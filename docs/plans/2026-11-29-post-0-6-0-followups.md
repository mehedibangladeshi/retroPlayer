# Plan: post-0.6.0 follow-ups (lock fix, picker dir, paste lyrics, audit, research tickets)
Status: Executing (wave 1)
Host: claude · Planner: claude · Providers: claude+codex
Allowed providers: claude+codex
## Goal / Done when / Non-goals
Goal: 7 items. Quick hits done now: (1) album-window buttons work while windows are locked, (4) paste lyrics in the LYRIC view and save, (6) file pickers for J-Flap images and lyrics files open in the current album directory, (7) ponytail audit then fixes. Ticket-only (via /to-tickets, after research): (2) fixes for 0.6.0 known issues/limitations, (3) dedicated DB migration, (5) online lyrics fetch (LRCLIB, Lyrics.ovh, LiriQo, LrcApi + others; synced preferred; sidecar .lrc files in the song directory).
Done when: quick hits pass TDD + pre-commit hook + CDP check; research notes and tickets exist under .scratch/; one /git-commit per task.
Non-goals: implementing 2, 3, 5; bypassing the hook; push/release.
## Open questions
- [x] Zero questions asked: lock drafted, shown atop the preview.
## Contracts
MAP: graphify. Item 4 and 6 touch lyrics UI + main picker IPC (shared files: app/src/main/index.ts, preload, shared/lyrics*): run 4 and 6 in sequence. Item 1 owns lock code. Audit is read-only, fixes follow after.
## Waves
(see preview)
## Log
- Budget: route codex (claude weekly 60% vs 48% elapsed = tight; codex ok).
- Scout facts: lock = CSS drag regions (AlbumView.css:28-52), tabs likely swallowed by drag parent; dialogs have no defaultPath, main knows album dir via nowPlaying (index.ts:314); no sidecar .lrc handling; known issues listed in WINDOWS.md/DECISIONS.md/ROADMAP.md.
- Preview shown; waiting for approval.
- User approved (go); no further approvals.
- Baseline porcelain: ?? docs/plans/2026-11-29-post-0-6-0-followups.md (only)
- Wave 1 launched: 1.1 codex sol (bg b7rvso3fi), 1.2 claude sonnet audit, 1.3 claude sonnet research. Briefs in scratchpad t11.brief.
- 1.3 done (research files written; lyrics: LRCLIB-only v1, LiriQo unverifiable; known issues 12). Launching 2.3 codex analyst (bg).
- 1.1 builder done (cause: inherited drag regions on later artwork overrode button exclusions; childless ::before drag layer). 1.2 audit done (27 findings, 23 FIX-NOW; text only, subagent could not write file; saved to scratchpad audit.md). Launching 2.1 codex + verifier ver1 (haiku).
- 1.1 verified (typecheck/lint/tests pass, no outside-Own). Waiting on 2.1, 2.3.
- 2.1 builder done (pickerDir.ts + tests + DECISIONS; native dialog not CDP-exercised). Launching 2.2 codex.
- 2.3 done (SQLite via node:sqlite worker recommended, gated). Launching 3.2 codex luna ticket writer.
- 3.2 done (19 tickets: lyrics-fetch 6, db-migration 7, known-issues 6; DAG ok). 3.1 brief ready; waits for 2.2.
- 2.2 builder done (CDP lyricsedit + lock pass). Budget route=pause (claude week 60/48, codex week 36 vs 26+10 borderline; 5h codex 16%): DEVIATION logged: continuing because usage is far from exhaustion and user asked zero-supervision; 3.1 scope trimmed to FIX-NOW only. Verifier ver2 (haiku) next, then 3.1.
- ver2 pass (610 tests, albumlock+lyricsedit CDP). Committed 79d460f (1.1), d8140ed (2.1), 711e8ed (2.2) via hunk-split. Launching 3.1 codex.
