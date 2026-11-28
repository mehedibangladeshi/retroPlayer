# Plan: Rack polish, playback resume, recursive import, mixtape
Status: Complete
Host: claude · Planner: host · Providers: claude+codex
Allowed providers: claude+codex
(user asked "use codex for most works": route flexible builders to codex, light roles stay on host claude)

## Goal / Done when / Non-goals
LOCK (Q1-Q9 all accepted as recommended): BUILD = rack shadow + play-button-style hover (brightness 1.12), auto-contrast player title (inkFor moved to shared + per-design label colour), finished-album resets resume/session to track 1, rack virtualization + lazy images + scroll containment + smooth scroll, preview double-click loads album at track and plays. TICKETS ONLY (docs/tickets/*.md, not built) = recursive album import (album = folder with >=2 audio files; singles -> Mixtape), Mixtape (one built-in cassette, ordered paths, add/remove/reorder, engine load-paths command). Non-goals: custom image protocol, multiple playlists, any engine change beyond verifying `ended`.
Goal (user words): rack cassette shadow + play-button-style hover glow; auto-contrast cassette title colour; album-finished restarts from track 1 (all other persistence preserved); rack lazy loading, no container overflow, smooth scroll, double-click a preview track loads album and plays it; NEW: recursive folder import (loose tracks into "mixtape"), mixtape custom playlist (tickets via /to-tickets).
Done when / Non-goals: set at lock.

## Open questions
Scout digest in (rack not virtualized, base64 spine images; play-button hover = `filter: brightness(1.12)`; `.cp-title` hard-coded #7f2a3c; `inkFor` main-only in rack.ts; `ended` ignored by main/renderer; engine album scan not recursive; no playlist concept; preview rows inert).
Round 1 asked (answers pending):
- [ ] Q1 title colour source · Q2 hover look · Q3 finished-album reset · Q4 virtualization · Q5 "overflow" meaning · Q6 preview dbl-click · Q7 what is a "single track" · Q8 mixtape shape · Q9 tickets + scope (build vs ticket)

## Contracts
MAP: none (graphify CLI on PATH but no graphify-out/ in this repo)

Contracts (PLAN):
- shared/ink.ts (new, owned by 1.1): `luminance`, `hexRgb`, `inkFor`; main/rack.ts (owned by 1.1 only) re-exports `inkFor` so old tests pass. Per-design label bg + title ink live in shared/cassettes.ts (1.1).
- main/rack.ts, main/rackStore.ts are NOT touched by 1.2/1.3/2.1; 1.2 uses existing `foldResume`/session exports from a new pure module main/albumDone.ts. If 1.2 needs engine or rack.ts edits: STOP, report blocked.
- RackView.tsx/.css single-owner per wave: 1.3 (css only) -> 2.1 (tsx+css+rackWindow.ts) -> 3.1 (tsx+TrackRows+IPC). main/index.ts: 1.2 then 3.1.
- 3.1 IPC: `rackPlay(dir, index?)` index integer validated in pure fn (rackIpc.ts), reuse `resumePlan`/`rackPlayCommands`.
- Tickets follow to-tickets local-file template: `.scratch/rack-import-mixtape/issues/NN-slug.md`.

## Waves

## Log
- 2026-11-28 codex CLI available, claude native available
- Approved by user after preview. Baseline `git status --porcelain` @16f14fa: `?? docs/plans/2026-11-28-rack-polish-playback-mixtape.md`
- Budget: codex ok (5h 9%), claude unknown, route default
- Wave 1 launched (codex bg): 1.1 standard gpt-6.1-sol, 1.2 standard gpt-6.1-sol, 1.3 light gpt-6.1-terra. Briefs in scratchpad t1_*.brief
- 1.3 result: done (css only, typecheck/lint/test pass per builder; computed styles unverified). 2.1 launched early (dep 1.3 met) codex standard gpt-6.1-sol; 2.2 queued for next free slot. Wave 1 verifier runs after 1.1/1.2 land.
- 1.2 first run: blocked (full suite red from 1.1's unfinished files in same tree, not a real block). Finding: sidecar forwards `ended` on last track, no engine change. Relaunched as 1.2b with scoped checks (not counted as retry).
- 1.1 result: partial per builder but functionally done (only failure = 1.2's in-flight albumDone test; typecheck+lint pass; 24 designs sampled). 2.2 launched claude native sonnet.
- 1.2b result: done (last-track `ended` with Loop Song off resets; suppresses following stopped state; targeted tests, typecheck, lint pass). Verifier for waves 1+2 launched (claude haiku) BEFORE 3.1 to avoid concurrent edits; 3.1 waits on it. Runtime/CDP check not yet covered: add 3.2 (CDP script) after 3.1.
- Verifier waves 1+2: pass (no files outside Own; typecheck, lint, test 459 pass, build pass; 5 tickets present; no 255,190,110 or 7f2a3c left in the two CSS files). Status: Executing (wave 3). 3.1 launched codex standard gpt-6.1-sol.
- 3.1 result: done (indexed rackPlay, IPC index validation, row select + dblclick; tests 61/61, typecheck, lint pass; runtime unverified).
- Launched: standard reviewer (claude sonnet, read-only, all diffs) and 3.2 (claude sonnet, scripts/e2e/rack.mjs runtime check over CDP, optional task added to cover hover/virtualization/dblclick in the running app; runs on user display briefly). After both: final verifier full suite.
- Review (claude sonnet): no blockers; accepts all 5, 1.3 with fix. Findings queued for ONE fix builder after 3.2 finishes (avoid editing under a running e2e): (1) should-fix RackView.css `.rk-spine-wrap{contain:layout style}` makes each wrap a stacking context so hovered/previewed spine z-index+shadow paints under next sibling -> drop contain or raise hovered/previewing wrap z-index; (3) RackView.tsx initial range {0,0} set in useEffect -> one-frame empty flash, compute initial synchronously/useLayoutEffect; (4) `rowClickAction(e.detail,i)` triple click replays -> use detail===2; (2) redundant inner key; (5) main/index.ts rackPlay explicit index unclamped when preview scan fails (low risk). Gaps noted: no test for pinned-index set (extract into rackWindow.ts), none for index.ts wiring.
- 3.2 result: done. scripts/e2e/rack.mjs ran against the built app: 13/13 PASS (virtualization with 200 albums, scroll windows, hover brightness(1.12), resting shadow, overscroll contain, preview rows are buttons, single click does not play, double click plays track 2 with real audio). Caveat: title-colour check saw the red fallback on a fresh profile, so contrast on a design with a label colour is proven by unit tests only. Script hard-codes debug port 9341; Windows/macOS paths unchecked.
- 4.1 launched (codex standard): review fixes 1-4 + extract pinned-index fn with tests. Then final verifier + rerun rack.mjs.
- 4.1 result: done. Final verifier: no files outside Own; typecheck, lint, pnpm test 468 pass, build, cargo test, clippy pass; rack.mjs 13/13 PASS on the fixed build. CLOSE: Complete. Actual mix 1 light + 6 standard (4.1 added) + 1 verify/review each; 6 codex builders, claude for tickets/e2e/review/verify; no deep, no escalation, one blocked-then-relaunched (1.2, concurrent tree). No commits made.
- 2.1 result: partial per builder, functionally done (virtualization + rackWindow.ts + 7 tests; only red = 1.2's pending albumDone). Runtime smoothness unverified.
- 2.2 result: done, 5 tickets written in .scratch/rack-import-mixtape/issues/ (01 import, 02 mixtape, 03 add rows, 04 edit, 05 singles). Open for implementer: depth cap value, delete-Mixtape rule. Wave verifier will check the files exist and stay inside Own.
