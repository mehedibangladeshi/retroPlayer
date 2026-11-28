# Plan: Diagnose the flaky Linux dock-e2e on staging
Status: Complete
Host: claude · Planner: claude · Providers: claude+codex
Allowed providers: claude+codex. Codex re-enabled at the user's request. `lane.py` resolves `gpt-6.2-sol`, which this ChatGPT-account login rejects (400 model_not_found); the codex catalog lists gpt-6.1-sol, gpt-6-sol, gpt-6-astra, gpt-6-luna, and `codex exec` with the configured `gpt-6-sol` works (probe returned "ok"). Codex workers use `-m gpt-6-sol -c model_reasoning_effort=medium` (standard).
## Goal / Done when / Non-goals
Goal: find why the Linux `dock-e2e` job fails differently on each run on staging, so the 0.5.0-beta release can be tagged on a green run.
Evidence so far (staging, merge commits 9eb1b16 and fe9c0f9; no docking code changed in the release):
- 46114411519: `chain: album snaps...` (fixed in 78bf478, was a wrong test assumption).
- 46116737144 attempt 1: five menu/rack/shade/unshade docking checks fail, then the job hangs until cancelled (~19 min).
- 46116737144 rerun: `startup: a player resize leaves the side windows their own size` fails alone, job ends in ~2 min.
Done when: a root cause (or ranked causes) with evidence, a test-first fix on `dev`, and a green Linux job on a re-promote.
Non-goals: no tagging, pushing or releasing in this run without the user's request; no window-rule changes (docs/WINDOWS.md) without approval.
## Open questions
- Real regression vs harness timing (analysts pending).
## Contracts
MAP: graphify — `graphify query "<q>"`, `graphify explain "<X>"` (possibly stale)
## Waves
(Re-planned for codex.) 1.1 standard codex: pure `scripts/e2e/settle.mjs` (poll until two reads are equal for N ms, with a deadline) + `app/test/e2eSettle.test.ts`, test first (precedent: scripts/bench/metrics.mjs + app/test/benchMetrics.test.ts).
1.2 standard codex (after 1.1): `scripts/e2e/dock.mjs` — R() settles by default (R(ev,false) for the mid-drag sampling loop ~:708), deadline on ev() (:57) and reject pending on ws close, deadlines on the cover wait (:606), the drag loop (:708) and the app-exit wait (:791).
## Log
- Provider check: claude yes; codex dropped (see above).
- Plan approved by user ("go ahead"). Baseline git status --porcelain: `?? "assets/ui/custom tape collection/"`, `?? docs/plans/2026-11-28-linux-dock-e2e-flakiness.md`.
- 1.1 launched: standard codex gpt-6-sol (slug override, see header), bg task; report at scratchpad f11.md.
- 1.1 done (codex): red then green per its report; I read settle.mjs and ran pnpm test once myself: 439 pass (435 + 4 new). Its "58/58" was a subset run.
- 1.2 launched: standard codex gpt-6-sol; report at scratchpad f12.md.
- 1.2 done (codex). Verifier (haiku): no outside-Own paths, no check( line changed, 439 tests pass, typecheck, lint, node --check ok. Reviewer (codex, read-only): 1.1 no findings; 1.2 blocker at dock.mjs:736 (60 s drag deadline can throw while `dragging` is pending, so a late pointer failure becomes an unhandled rejection). Confirmed in source.
- VERIFY fix 1.2 (1 line): `dragging.catch(() => {})` before the drag deadline. node --check and lint re-run after.
- Analyst A (CI logs): att1 28 FAILs starting at 'sub-group: album comes along with the playlist' (06:29:11) right after the 'chain: player drag...' check, player y=9/12/2/748 (screen edges); then silence 18m36s until the 20 min timeout cancel. att2: single FAIL at the 4th startup check on a fresh profile (timing). Linux red in ~9 of the last 15 runs. Workflow: xvfb 1920x1080 + openbox, timeout-minutes 20, one pass per job.
- Analyst B (harness): all failing checks use a fixed sleep (500-1500 ms) then ONE R() snapshot (dock.mjs:79); app timers: settle 120 ms, fitSoon 250 ms x up to 40, X11 configure "several hundred ms"; no reset between sections, a failed check never stops the run so it cascades; ev() (dock.mjs:57) has no timeout and no ws close handler, plus unbounded waits at :606, :708-715, :791. I spot-checked dock.mjs:30-36, 52-60, 76-88, 704-716 and timeout-minutes: 20.
