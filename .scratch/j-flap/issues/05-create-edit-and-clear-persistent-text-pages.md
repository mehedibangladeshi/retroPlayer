# 05: Create, edit and clear persistent text pages

Status: done (verified in code 2026-11-29)

**What to build:** Let a user create, edit and clear persistent text pages for an album, with hover/focus tools, inline Clear/Keep and the approved title-only, description-only and combined layouts. Follow `.scratch/j-flap/mockups/v2/option-a-final.html` (#state=text-editor, #state=text-title-only, #state=text-desc-only).

**Blocked by:** 04 Replace tabs and open one empty J-Flap

**Status:** ready-for-agent

- [ ] node:test, red first: validated AlbumCustom round trips; title ≤60, description ≤600; trimmed both-empty removes; maximum three, creation order and compaction.
- [ ] node:test: field-scoped main/preload saves reject unauthorized targets, preserve other customization and invalidate drafts on rack removal.
- [ ] CDP check: counters warn at 54/540, exact empty-removal hint, title-only/description-only layouts, Cancel/Esc/Keep preserve data, restart restores pages.
- [ ] TDD is followed and the pre-commit hook remains green; record the CDP check in the ticket report.

**Notes:** Text pages are stored per album folder. Use the mockup's approved text layouts and confirmation wording.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
