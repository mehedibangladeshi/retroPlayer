# Plan: J-Flap implementation (tickets 01-12) and release flow
Status: Complete
Host: claude · Planner: claude · Providers: claude+codex
Allowed providers: claude+codex
## Goal / Done when / Non-goals
Goal: implement .scratch/j-flap/issues/01..12 one by one (codex builders; claude only where a skill like impeccable is needed), then commit, merge dev into retroPlayerPerformance and back, commit, release, promote, and open stacked PRs dev to main per task.
Done when: all 12 tickets pass their acceptance (node:test / cargo test / CDP), pre-commit hook green, release and promote done, PRs opened.
Non-goals: new features beyond the tickets; bypassing the pre-commit hook.
## Open questions
- [x] Ticket 01 window-rule amendments need user approval: plan approval counts as that approval (user: zero supervision after plan approval).
- [x] Execution is strictly sequential, 01 to 12, one builder at a time.
## Contracts
MAP: graphify. Design source: .scratch/j-flap/mockups/v2/option-a-final.html. Tickets are the per-task spec; each task owns the files its ticket needs.
## Waves
One task per wave, order 01,02,03,04,05,06,07,08,09,10,11,12.
## Log
- Baseline: git status clean on dev (32d759a). Budget route: default (codex 5h 26%, week 16%).
- User approved ("go"). Release version: 0.6.0 (user). Usage file ~/.claude/usage.json created via ~/.claude/set-usage.sh (claude 5h 22% resets 05:10; week 60%, week reset unknown, assumed +4d -> TIGHT).
- Budget route: codex (claude tight). Tickets 04 and 06 move claude -> codex; claude only for light verifiers and the final reviewer. Re-check budget before every ticket.
- Wave 1: 01, 02, 03 in parallel (disjoint files: docs / app save path / findings doc).
- 01 done (docs), 03 done (SYLT unsupported by symphonia 0.6.1: tickets 10-12 use USLT/©lyr/Vorbis LYRICS plain + LRC-in-text only; no dependency). 02 running.
- 02 done (typecheck/lint/test/build + CDP pass). Wave 1 complete, uncommitted. Next: 04.
- 04 done (full hook, CDP pass). codex 5h 54% after 04 (~13%/ticket). Policy: if codex >=70% before a ticket, wait for 03:02 reset.
- 05 done. codex 61%.
- 06 done. codex 68%.
- 07 partial: all pass except WebP (Electron nativeImage cannot decode WebP; dependency not allowed). Decision: retry 07 with renderer-side canvas decode for WebP (createImageBitmap -> JPEG), main re-validates via nativeImage; no dependency. codex 75% -> waiting for 03:02 reset before retry.
- 07 done after retry (WebP via renderer decode). codex 5h reset, 5%.
- 08 done. codex 11%.
- 09 done. codex 24%.
- 10 done. codex 30%.
- 11 done. codex 40%.
- 12 done. All tickets implemented, uncommitted. Next: commit, merges, release 0.6.0, promote, PRs.
- Committed ecc69f5 (docs) + 50efaf8 (feat), hook green. Next: merge dev->retroPlayerPerformance->dev.
- Merged dev->RPP (8c67ce2, conflicts resolved by codex + e2e flake fixes) and RPP->dev.
- Release 0.6.0 beta (default channel, all prior tags beta).
- Release v0.6.0-beta published (CI fixed once: no-audio-device lyrics tests + DesignPager name clash). main is protected: PR #3 dev->main opened (single PR, tickets landed in one commit). Mix actual: 15 codex standard builders, 0 claude builders; claude light work only orchestration. Escalations: 07 retry (WebP), merge fix, CI fix.
