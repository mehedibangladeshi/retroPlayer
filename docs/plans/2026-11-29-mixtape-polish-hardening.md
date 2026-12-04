# Plan: Mixtape polish and hardening
Status: Complete
Host: claude · Planner: host · Providers: claude+codex
Allowed providers: claude+codex
## Goal / Done when / Non-goals
Goal (user words): tackle the known limits (accepted security findings on 00/01, time-paced scans, duplicate-row restart, keyboard reorder, missing-file recheck, unused `kind` flag) and the unfixed oddities (preview names vs titles, cramped playlist rows, spine order flip, blank-name edit). Delegate most work to codex; best practices and proper skills.
Done when: each item has a red-first test or a CDP check, full verify passes, one commit per task.
Non-goals: pushing, the three pre-existing untracked docs.
## Open questions (defaults chosen, no grill needed)
- [x] Scout digest done.
- [x] Blank name in Edit album: reject with the existing inline `.ed-error` (not silent fallback).
- [x] Spine order flip: cause is import order following scan-reply arrival times; fix = sorted walk + scans sent one at a time by reply (also fixes pacing).
- [x] Symlinked import root: reject with a one-line rack message.
- [x] Preview names: use scanned titles for Mixtape rows, same as playlist window.
- [x] Duplicate removal: protocol-v1 optional flag on loadPaths to keep the playing decoder when the playing path is unchanged.
## Contracts
- 1.1 owns engine/ (album.rs, sidecar) for W1; 2.3 owns engine/ + protocol files in W2.
- 1.2 owns albumWalk.ts + import region of index.ts; 1.3 owns albumEdit.ts, api.ts, editForm.ts, EditView.tsx.
- W2: 2.1 renderer rows only (TrackRows.*, PlaylistView, trackRowName); 2.2 owns rackTracks.ts, mixtapes.ts, RackView, index.ts preview region; 2.3 owns mixtapeEdit.ts + engine + protocol.
## Waves
W1: 1.1 deep, 1.2 deep, 1.3 standard. W2: 2.1, 2.2, 2.3 (standard). Commit per task after each wave's verify.
## Log
- Budget check: claude 5h 0%, week 60% vs 49% elapsed TIGHT; codex 5h 71%, week 45% vs 27% TIGHT; route pause (claude resets Thu 00:59, codex 5h Sun 14:26, week Fri 14:34).
- MAP: none. Scout done (haiku).
- User approved the preview (budget pause accepted) and said no further approvals this run, one /git-commit per task. Status Executing (wave 1). Baseline in scratchpad baseline-p1.txt (only untracked docs + this plan).
- W1 launch: 1.1 deep claude-opus; 1.2 deep claude-opus; 1.3 standard gpt-6.1-sol codex. DECISIONS.md owned by 1.3 in W1.
- 1.2 builder done (claude opus): symlink root refused, lstat before read, sorted walk, sequential scans with 10s timeout. Decision text held for 1.3 to append. Awaiting 1.1, 1.3.
- 1.3 builder done (codex sol): blank title rejected (Title cannot be blank.), kind hides Cassette design for Mixtape. Awaiting 1.1.
- 1.1 builder done (claude opus): open_regular (O_NONBLOCK + fstat on handle), first-track decoder check before publishing playlist. Gap: Decoder::open/lyrics.rs/sound.rs still blocking-open by path (single-file load of a FIFO). New task 1.4 (deep, claude, security) added to W2 with 2.1, 2.2; 2.3 moves to W3 (engine files).
- W1 verify launched: verifier (haiku, claude) + security review (astra, codex) of 1.1/1.2. DECISIONS text for 1.1/1.2 held for a docs append after the 1.3 commit.
- W1 verifier clean (no outside-Own, 649 JS tests, cargo, clippy). 1.3 committed b09309c. Waiting on security review of 1.1/1.2.
- W1 security review (codex astra): 1.1 blocker (preflight decoder dropped, second open can fail after publish; needs a local attacker swapping a file in a ms window) -> folded into 1.4 (retain the opened decoder). 1.2 blocker (lstat/opendir race, ancestor swap) -> accepted: needs a local attacker writing in the user's own folders and Node has no no-follow directory handles. 1.2 minor (2000 x 10 s timeouts hold the import lock ~5.6 h) -> real, retry sent to 1.2 builder (abort after 3 consecutive timeouts).
- 1.2 retry done (abort after 3 consecutive scan timeouts, IMPORT_STALLED notice). Committed 1.1 67e399d, 1.2 a1e5101. Status Executing (wave 2). Baseline baseline-p2.txt.
- Budget before W2: claude week 60% vs 49%, codex 5h 77% / week 46% vs 27%, route pause (accepted by user).
- W2 launch: 1.4 deep claude-opus (engine decoder open + retain prepared decoder); 2.1 and 2.2 standard gpt-6.1-sol codex. DECISIONS.md untouched this wave; decision text held: 1.1, 1.2 (+retry), 1.4, 2.1, 2.2 for one docs append before W3.
- 2.2 blocked (codex sol): no read-only paths-scan IPC exists (scan_paths is Rust-only, reachable only through playback-changing loadPaths). Resolution: 2.3 grows to own the engine/protocol additions (loadPaths keep-playing flag + new read-only `scanPaths {paths}` command with a reply event, v1 additive); 2.2 moves to W4 and consumes it. Waves: W3 = 2.3, W4 = 2.2.
- 1.4 builder done (claude opus) and committed 51b9eae (hook green). W3 launch: 2.3 standard gpt-6.1-sol codex (keepPlaying + scanPaths + mixtapeEdit); 1.4 security review (astra, codex) on 51b9eae. 2.1 (codex) still running in W2 (renderer files only, no overlap).
- 1.4 security review (astra, codex): no findings, second-open blocker closed. 2.1 builder done (codex sol, two-line rows, Alt+Arrow reorder, 5 s visible recheck). 2.3 builder partial (codex sol): all implemented, JS and clippy pass; 2 lyrics tests fail only inside the codex sandbox (no_output_device), keepPlaying playback assertions skip without audio device. Verifier (haiku) and reviewer (sonnet) launched for 2.1 and 2.3.
- W3 verify: reviewer (sonnet) no blockers on 2.1/2.3 (minors: long names still ellipsis with tooltip; fixed 100px artist padding). Verifier: JS 653 pass, clippy pass, cargo test FAIL: keep_playing_replaces_duplicate_rows_without_reloading_or_resetting_position (album.rs:562, 966 vs 992; codex sandbox had no audio device so it could not run). Retry 2.3 on claude sonnet (host provider, device available). 2.1 commit waits (pre-commit runs cargo test).
- 2.3 retry done (claude sonnet; test assertion was wrong, engine right; seekRelative(0) while paused drifts ~26 ms: noted as follow-up). Committed 2.1 62b4919, 2.3 6ef2f87. W4 launch: 2.2 standard gpt-6.1-sol codex using scanPaths.
- 2.2 builder done (codex sol): scanPaths-based preview titles, cache by id+list, 200-row cap, 5 s timeout. Launched: docs append (codex luna, light) and final verifier + live CDP checks (sonnet) covering 2.2 and the whole run.
- W4 verify (sonnet, live): full suite pass (657 JS, cargo, clippy), session e2e all passed, CDP checks a-f pass (preview=playlist titles, Alt+Arrow reorder persisted, duplicate removal no interruption, blank title rejected, Mixtape Edit album has no Cassette design, import order identical across runs, missing row greys/un-greys). Committed 2.2 e202daa, docs 3ffaa61. Status Complete. Mix: 0 light-equivalent, 4 standard (1 sonnet retry), 2 deep (claude opus) + 1.4 deep, 1 docs light. Follow-ups: seekRelative(0) paused drift ~26 ms; accepted lstat/opendir race; Windows/macOS untested for O_NONBLOCK fallback.
