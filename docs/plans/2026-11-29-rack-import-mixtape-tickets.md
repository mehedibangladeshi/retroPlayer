# Plan: Build the rack-import-mixtape tickets
Status: Complete
Host: claude · Planner: host · Providers: claude+codex
Allowed providers: claude+codex
## Goal / Done when / Non-goals
Goal (user words): take up tickets in .scratch/rack-import-mixtape/issues/ (01-05) and the open questions in docs/plans/2026-11-28-rack-polish-playback-mixtape.md; grill gaps; build existing tickets; write tickets for gaps with /to-tickets then build them; most work to codex, skill-needing work to claude; budget tokens; one /git-commit per task at the end.
## Open questions
- [x] Scout digest done (tickets 01-05, code touchpoints, gaps).
- [x] Many user-created Mixtapes (supersedes "one built-in", ticket 02 wording).
- [x] Create: "Add to Mixtape" submenu lists mixtapes + "New mixtape…" (named "Mixtape N", rename via Edit album).
- [x] Remove spine = deletes the Mixtape and its list. Remove row = playlist window only.
- [x] Old "Mixtape" (mixed-artist folder) renamed Compilation in CONTEXT/DECISIONS/TESTING.
- [x] Full album parity: own title + cover (Edit album, Cover art), resume, lyrics/J-Flap follow track.
- [x] Ticket 05 dropped: recursive import makes album spines only; singles skipped and counted in message.
- [x] Reorder/remove rows in playlist window only (rack preview read-only).
- [x] Missing file: row greyed, skipped on play, kept in list.
- [ ] Proposed defaults, not yet confirmed: depth cap 8, symlinked folders skipped; delete-spine asks to confirm; one mixtapes.json (atomic); rows always show artist; duplicates allowed; new command loadPaths {paths,index,play}; session restore via loadPaths; import result = one-line rack message.
## Contracts
- Tickets: .scratch/rack-import-mixtape/issues/00-08 (no 05). One task per ticket.
- 01 walker lives in main (pure module), no protocol change, so 00 and 01 do not share files.
- Shared files (index.ts, rack.ts, RackView, PlaylistView) have one owner per wave.
- Commit each task right after its verify (overlapping files would not split at the end).
## Waves
W1: 00 (deep, claude) | 01 (deep, claude) | 08 (light, codex). W2: 02 (standard, codex). W3: 03 + 06 (standard, codex). W4: 04 + 07 (standard, codex). Verify each wave, then commit per task.
## Log
- Budget check: claude week 60% vs 48% elapsed TIGHT; codex week 39% vs 26% TIGHT; route pause (resets claude Thu 00:59, codex 5h Sun 14:26, week Fri 14:34).
- MAP: none (graphify CLI on PATH but no graphify-out/; CONTEXT.md exists as legacy glossary).
- User approved the preview and said no further approvals; budget pause shown in the preview and treated as accepted. Baseline git status in scratchpad baseline-w1.txt (only docs/mockups/, the two plans, .scratch edits).
- W1 launch: 1.1 00 deep claude-opus; 1.2 01 deep claude-opus; 1.3 08 light gpt-6-luna. DECISIONS.md owned by 08 in W1; 00 and 01 give decision text in NOTES, appended by 02 in W2.
- 1.3 (08) builder done (codex luna). Awaiting 1.1, 1.2.
- 1.2 (01) builder done (claude opus). Deviation: result pushed via new rackNotice event; chosen root followed even if symlink. Decision text held for 02.
- W1 verify: verifier clean (no outside-Own; typecheck, lint, 607 JS tests, cargo test, clippy pass). Security review (codex astra): 2 blockers + 1 minor on 01/00. Judged: 01 breadth unbounded -> real, retry sent to 01 builder (bounds + sequential scans). Accepted with reason: root-symlink followed (user's explicit pick), TOCTOU symlink swap and FIFO swap races (need a local attacker writing in the user's own music folders; engine already checks regular file by extension first), playlist-commit-before-decode minor. Logged as known risks for follow-up.
- W1 committed: 08 7588cf5, 00 6611394, 01 8c4caf6 (01 retry done: bounds + paced scans; time pacing accepted as shortcut). W2 launch: 2.1 (02) standard gpt-6.1-sol codex.
- 2.1 first attempt blocked (CDP item vs allowlist); relaunched with clarification that verifier does CDP.
- 2.1 (02) verified+reviewed (claude sonnet): no blockers; CDP skipped (no live display run). Minors for 06: session id forgotten at restart (existsSync(session.album)); new spines get lastUsed 0 (sort last under Recent). Committed.
- 2.1 committed a39f729. W3 launch: 3.1 (03) and 3.2 (06) standard codex gpt-6.1-sol. Both touch index.ts in disjoint regions; DECISIONS.md owned by 06 (03 gives decision text in NOTES for 04 to append).
- 3.1 (03) builder done, uncommitted. 3.2 (06) blocked on a self-imposed allowlist stop (read-only sed/tail); relaunched with clarification. 03 will be verified together with 06.
- W3 verified (sonnet): no blockers; CDP + e2e session not run. Committed 03 5363dea (includes index.ts hunks of 06), 06 follows. Minor: 03 decision text pending: row '+' button opens own-CSS menu (Mixtapes then New mixtape…), lowest unused 'Mixtape N', duplicates allowed; 04 appends it. W4 launch: 4.1 (04) and 4.2 (07).
- W4 first attempts both blocked: 04 (duplicate playing row not identifiable by engine) resolved by rule: duplicates of the playing path never interrupt playback, shortcut comment, no engine change; 07 needs CassettePlayer.tsx (authorised) + fix 2 failing tests. Both relaunched.
- W4 builders done (04, 07), uncommitted. Launching docs append (07 decision) and final verifier.
- W4 verified (sonnet, full suite pass 642 JS + cargo + clippy): no blockers. Minors: duplicate-row removal briefly reloads audio; reorder is mouse-drag only; unused kind flag; keydown effect has no deps. CDP and session e2e not run. Committed 04 and 07. Status Complete.
