# 07: Import and save an image page

Status: done (verified in code 2026-11-29)

**What to build:** Let Add image open the native picker and preview a centred square crop, then save a full-bleed image page through main-owned image processing. Enforce a 50 MiB source-file cap before decoding and retain the existing pixel-dimension guard. Follow `.scratch/j-flap/mockups/v2/option-a-final.html` (#state=p2-add, #state=img-editor) for the crop preview and page composition.

**Blocked by:** 05 Create, edit and clear persistent text pages; 06 Unfold only the visible square pages

**Status:** ready-for-agent

- [ ] node:test, red first: jpg/jpeg/png/webp at or below 50 MiB accepted, larger files rejected before decode, dimension guard enforced before expensive decode, invalid-image errors and cancel-without-change.
- [ ] node:test: album/page-scoped pending tokens, stale-dialog rejection, hashed JPEG names with strict filename regex; renderer cannot supply paths or saved bytes.
- [ ] CDP check: square JPEG ≤1000 pixels per side persists under userData/jflap; restart restores it; missing files show recoverable UI; failed saves retain the draft.
- [ ] TDD is followed and the pre-commit hook remains green; record the CDP check in the ticket report.

**Notes:** Keep a bounded-size editable source image and crop data so the page can be re-cropped later in ticket 08.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
