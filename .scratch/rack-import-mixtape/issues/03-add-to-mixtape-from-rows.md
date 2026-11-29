# 03: Add to Mixtape from preview and playlist rows

**What to build:** The user can add any track to the Mixtape from anywhere a track row is shown: the rack's spine preview rows (`RackView.tsx` + `TrackRows.tsx`, inert today unless `onRowClick`) and the playlist window rows (`PlaylistView.tsx`), through a context menu or a per-row button. The Mixtape spine updates immediately.

**Blocked by:** 02: Mixtape cassette plays its track list

**Status:** ready-for-agent

- [ ] Right-click (or a row button) on a preview row offers "Add to Mixtape"; choosing it appends that track and the Mixtape spine/preview reflects it.
- [ ] The same action works from playlist window rows, including for tracks of the currently loaded album.
- [ ] Adding from the Mixtape's own rows is handled by a stated rule (allowed as a duplicate, see ticket 04 policy) and does not crash.
- [ ] Rows stay inert for plain left clicks where they are inert today; the new affordance does not break existing click, drag or drag-region behaviour (`app/test/dragRegions.test.ts` still passes).
- [ ] Menu is keyboard accessible and closes on Escape or outside click, with the same look on all OSes (own CSS, no native menu).
- [ ] Tests written first (repo TDD rule, AGENTS.md rule 8): node:test for the add-from-row logic; the menu verified by driving the built app over CDP, described in the report.
- [ ] Docs updated: `docs/DECISIONS.md` (affordance choice); `docs/WINDOWS.md` only if window behaviour changes.
