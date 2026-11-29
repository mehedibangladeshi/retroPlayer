# 04: Replace tabs and open one empty J-Flap

Status: done (verified in code 2026-11-29)

**What to build:** Replace the baked tab labels with code-drawn tabs and make the J-Flap tab independently toggle one empty page window with Add image and Add text entry points. Main owns J-Flap visibility and album targeting; only albums already in the rack can use it. Follow `.scratch/j-flap/mockups/v2/option-a-final.html` (#state=closed, #state=empty) for tab plates and geometry.

**Blocked by:** 01 Approve J-Flap window policy; 02 Preserve customization across independent editors

**Status:** ready-for-agent

- [ ] node:test, red first: independent flap toggle versus exclusive cover/lyric mode; rack eligibility; retargeting discards drafts and stale replies.
- [ ] CDP check: remove baked labels; Montserrat, resting #6A6A6B/#1F2126, active #E8E8EC on lighter plate with accent underline and mockup plate geometry; close paths restore tab focus.
- [ ] node:test/CDP check: satellite, SHADE, DEFAULT_DOCKS, settings, sender authorization and dragRegions coverage; shade, lock and album visibility follow ticket 01.
- [ ] TDD is followed and the pre-commit hook remains green; record the CDP check in the ticket report.

**Notes:** Ticket 01 must be approved before this ticket starts. Closing, hiding or shading the album folds the J-Flap. Do not add automatic rack entry.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
