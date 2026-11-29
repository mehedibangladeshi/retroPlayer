# 06: Unfold only the visible square pages

Status: done (verified in code 2026-11-29)

**What to build:** Make the J-Flap unfold and fold dynamically, with an optional reversible add-page reveal. Resize the window to visible pages instead of reserving space for three pages; use `.scratch/j-flap/mockups/v2/option-a-final.html` (#state=p1, #state=p2, #state=p2-add, #state=p3) as the geometry and motion reference.

**Blocked by:** 05 Create, edit and clear persistent text pages

**Status:** ready-for-agent

- [ ] node:test, red first: zero→one add page; one/two→filled pages plus optional add page; three→no arrow; 794-square pages with 2-design-pixel shared borders.
- [ ] CDP check: mockup hinges 90°/−172°/+172°, .5-second folds staggered .3 seconds, reversed close, .6-second width transition; hidden pages inert; reduced motion works.
- [ ] node:test/CDP check: interruption-safe resizing uses shared geometry/programmatic-move helpers; album movement/resize, lock, shade and display limits preserve the approved dock policy.
- [ ] TDD is followed and the pre-commit hook remains green; record the CDP check in the ticket report.

**Notes:** Apply ticket 01's approved dock and insufficient-screen-space policy. Size pages down as needed for three pages to fit.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
