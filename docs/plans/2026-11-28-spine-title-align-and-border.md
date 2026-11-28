# Plan: Spine title top-align fix and title border
Status: Complete
Host: claude · Planner: claude · Providers: claude+codex
Allowed providers: claude+codex

## Goal / Done when / Non-goals
Goal (user, verbatim): use codex for most works.
Edit Album:
1. Align: selecting top doesn't align text to the top. Check styling/css. It should go right above the edit icon.
2. Font border: user can add a title border, any color, with an auto-select option.

## Open questions
- [x] Top align: text starts just below the edit icon band (icon is at spine top, ~1-8%); Top must visibly differ from Middle even when the title fills the box
- [x] Border = outline around letters (stroke) with width choice thin/medium/thick; colour any, plus Auto
- [x] Auto border colour = contrasts with the font colour (black if font light, white if dark)

## Contracts
MAP: graphify — `graphify query "<q>"`, `graphify path "A" "B"`, `graphify explain "X"` (fresh)

## Contracts (added)
SpineStyle gains `border?: { width: 'thin'|'medium'|'thick'; color?: string }` (color undefined = Auto; hex like ink). `spineTextStyle(input?, ink?: string)`: when border set, emits `WebkitTextStroke` (em-based width) + `paintOrder: 'stroke fill'`; Auto colour = inkFor(hexRgb(ink)) opposite of font colour (black if ink light, white if dark). Rack passes `s.ink`; preview passes the resolved preview ink.

## Waves
Lock confirmed by user ("ok"); user asked: use codex for most work.
1.1 spineStyle border model + tests | 1.2 Top-align CSS fix -> 2.1 EditView border UI + RackView ink pass + editForm | 2.2 docs -> 3.1 CDP QA

## Log
- providers: claude+codex both available. User: use codex for most work.
- User approved preview ("ok"). Status Executing (wave 1). Launched 1.1 and 1.2 on codex sol/medium (budget route default).
- 1.2 done (rackAlign test, RackView.css). 1.1 blocked on missing-ink fallback; relaunched with decision: fallback ink #f4f4f0 (Auto border black).
- 1.1 done (border model, tests). Launched wave-1 verifier (claude haiku) and 2.2 docs (codex luna/low). Noted spineText.test.ts failing (unclear whose); verifier to attribute.
- verifier: only spineText.test.ts fails, a stale assertion caused by 1.2 CSS (top 20.7% -> calc(sw*0.7), bottom 6.3%). Launched 1.2b (luna) to update it and 2.1 (sol/medium) border UI. 2.2 docs still running.
- 2.2 done. 1.2b partial (test already new-valued but fails, no detail). 2.1 blocked: spineText.test.ts (unowned) requires spineTextStyle(s.style) and has stale CSS asserts; tests added in editForm/editView. Launched 1.2c (sol) owning spineText.test.ts; 2.1 to be relaunched after.
- 1.2c edited spineText.test.ts (could not run it, node --test lacks alias; use pnpm test). Relaunched 2.1 (sol/medium).
- 2.1 done (border UI, ink passed; typecheck, lint, 65 test files, build pass). Status Verifying: launched final verifier (haiku) and reviewer (sonnet). QA 3.1 next.
- verifier: all pass (496 tests, cargo, clippy, build; no outside-Own). Reviewer: no blockers; minors: stroke too thin (fix in 1.1b luna), indent, undocumented override. Accepted: regex-only tests (QA covers rendering), preview gap without icon.
- 1.1b done (widths 0.06/0.12/0.2em, comment, indent; 65 tests pass). Launched 3.1 CDP QA (claude sonnet). Status Verifying (wave 3).
- baseline git status --porcelain: `?? assets/ui/custom tape collection/`
- 3.1 QA over CDP: align, border and layout all pass (Top 3.9px below icon; Top/Middle/Bottom differ; first-Save border; preview matches rack). Complete. Mix: 1 light + 5 standard-ish (incl. retries 1.1b, 1.2b, 1.2c), 0 deep; codex builders, claude verifier, reviewer and QA.
