# Plan: Edit Album dialog rework
Status: Complete
Host: claude · Planner: claude · Providers: claude+codex
Allowed providers: claude+codex

## Goal / Done when / Non-goals
Goal (user, verbatim): Edit album:
1. Align and Size: put them in drop down, beside one another.
2. No separate CSS input box. User puts custom html tags with inline CSS inside the "title".
3. Show current title text in the "title" box so the user can edit it.
4. Cassette design: list view direction horizontal, grid view, 4 at a time. Mouse scroll and keyboard arrow (left/right).
5. Spine preview and title don't match the actual cassette rack's album spine and spine title. Debug and fix.
6. Sometimes spine font color and solid color don't get saved first time. Double check. Make the colour-choosing flow more concrete and obvious.
7. Title "Edit Album" is too close to upper border. Make it obviously the dialog title, bigger and bold.

## Open questions
- [x] Title HTML: whitelist parser (b,i,u,span,br) -> React elements, sanitizeCss per inline style, no dangerouslySetInnerHTML; same parser in main + renderer
- [x] Align/Size: custom styled dropdowns (not native select), side by side
- [x] Title box pre-filled with current default title; equal-to-default saves as no override
- [x] Design picker: one row, 4 visible, PAGED (wheel + Left/Right move a page of 4)
- [x] Defaults assumed (no question): colour flow = explicit "Spine: Cover | Solid" + "Font: Auto | Custom" choices with swatches, fix label-toggle bug; preview reuses the rack's spine rendering/aspect/scale

## Contracts
MAP: graphify — `graphify query "<q>"`, `graphify path "A" "B"`, `graphify explain "X"` (fresh, graph.json newer than last commit)

## Waves
Lock confirmed by user ("ok"); user asked: use codex for most of the work.
1.1 titleMarkup.ts parser | 1.2 editForm model | 1.3 paging logic -> 2.1 SpineTitle+RackView | 2.2 Dropdown | 2.3 DesignPager -> 3.1 EditView wiring | 3.2 plainTitle in main | 3.3 docs -> 4.1 CDP check

## Log
- providers: claude+codex both available (lane.py available)
- baseline git status --porcelain: `?? assets/ui/custom tape collection/` , `?? docs/plans/2026-11-28-edit-album-dialog-rework.md`
- budget: claude unknown, codex ok -> route default. User approved preview ("ok"). Status Executing (wave 1).
- wave 1 launched via codex CLI: 1.1 sol/medium, 1.2 sol/medium, 1.3 luna/low (briefs in scratchpad)
- wave 1 reports: 1.1 done, 1.2 partial (full-suite fail was a race with 1.1; model work done, kept deprecated `solid`/`cssError` shims for 3.1 to remove), 1.3 done.
- DEVIATION: 1.1 (title HTML parser) is injection-prone code = security surface => should be deep. Built at standard on codex. Mitigation: deep security review by claude (different provider) + orchestrator reads full diff.
- 2.2 launched early (no deps): codex sol/medium. Verifier + deep security reviewer for wave 1 launched on claude.
- wave 1 verified (455 tests, typecheck, lint pass, no outside-Own). Deep security review of 1.1: no blockers; minor: plainTitle drifts from parse output -> fix task 1.1b (codex sol). I read the full titleMarkup.ts: output shapes safe, agree.
- launched 1.1b and 2.3 (codex sol/medium). 2.2 still running. 2.1 waits for a free slot.
- 2.2, 1.1b, 2.3 reported (two "partial" were test-suite races, own tests pass). 2.1 launched (codex sol/medium).
- 2.1 blocked on app/test/spineText.test.ts (outside Own, greps old {s.text}); launched 2.1b (luna/low) to update it
- 2.1b done. 3.2 launched early (luna/low). wave-2 verifier + standard reviewer launched (claude).
- wave-2 verifier: 469 tests/typecheck/lint pass, no outside-Own. Reviewer: no real blockers (its 1.2 "blocker" = interim EditView still on `solid`, fixed by 3.1 by design); minors folded into 3.1 (trimmed default compare, ink truthiness, remove shims). Unfixed minors accepted: DesignPager listbox ARIA, wheel preventDefault at page ends.
- 3.1 launched (codex sol/high, edit.. owns editForm.ts too). Status Executing (wave 3).
- 3.1 reported partial: all done except full suite red from rack.test.ts (3.2's); preview fallback colours approximate because nameColor/inkFor/hexRgb live only in main -> mismatch with rack (item 5). 3.2 partial: rack.test.ts failing, details lost.
- Launched 3.2b (sol/medium): fix rack.test.ts + move colour helpers to shared/spineColor.ts. Then 3.1b: EditView preview uses shared helpers.
- 3.2b done (shared/spineColor.ts: nameColor, inkFor, hexRgb; suite green 63). 3.1b launched (sol/medium): preview colours use shared helpers.
- 3.1b done (64 tests, build pass). Launched 3.3 docs (luna/low) + wave-3 verifier + wave-3 reviewer (claude). Status Verifying (wave 3).
- wave-3 verifier: 486 tests, typecheck, lint, build pass; no outside-Own; app-region count unchanged (1). Reviewer: no blockers, 6 minors. Fixing 4 in 3.1c (markup-only fallback, Custom ink seed, Dropdown aria, swatch focus ring). Accepted/unfixed: busy flag on retarget-during-save, source-regex editView test is shallow, cover-image preview approximates the rack crop/ink.
- 3.3 docs done (lint pass), 3.1c done (64 tests, build pass). 4.1 launched (claude sonnet): CDP check of built app. Status Verifying (wave 4).
- 4.1 CDP QA: all items pass (layout, colours saved 3/3 first try, preview/rack within 0.6%, markup renders, script literal). Final verifier: typecheck, lint, 488 JS tests, cargo test, clippy, build all pass; no outside-Own paths.
- Complete. Mix actual: 3 light + ~10 standard (incl. 1.1b, 2.1b, 3.1b, 3.1c, 3.2b retries/extensions), 0 deep builds (1.1 got a deep security review instead), codex builders / claude verifiers+reviewers+QA. Escalations: 1.1 deep review (security surface), 3.1 on sol/high, 3.2b added to share colour helpers.
