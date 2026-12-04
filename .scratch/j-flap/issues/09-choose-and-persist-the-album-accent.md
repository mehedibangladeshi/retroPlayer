# 09: Choose and persist the album accent

Status: done (verified in code 2026-11-29)

**What to build:** Sample the effective cover deterministically and offer cover swatches, the eight exact mockup presets and a custom colour per album. Accent selection updates page borders and lit-tab underlines; use `.scratch/j-flap/mockups/v2/option-a-final.html` (#state=palette) as the palette reference.

**Blocked by:** 05 Create, edit and clear persistent text pages

**Status:** ready-for-agent

- [ ] node:test, red first: pure quantization matches mockup scoring, separation and tone limits; deterministic ties, transparent/empty/monochrome fallback.
- [ ] node:test: validate colours; automatic accent follows cover changes while an explicit choice survives; saves preserve pages and spine customization.
- [ ] CDP check: borders and lit-tab underlines update together; palette selection, outside-click/Esc dismissal and album switching restore the correct choice.
- [ ] TDD is followed and the pre-commit hook remains green; record the CDP check in the ticket report.

**Notes:** When the cover is missing or has no usable colour, use the approved mockup teal fallback #42c3e6.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
