# 03: Add to Mixtape from any track row (and create one)

Status: done (verified in code 2026-11-29)

**What to build:** The user can add any track to a Mixtape from anywhere a track row is shown: the rack's spine preview rows and the playlist window rows. "Add to Mixtape" opens a menu that lists the existing Mixtapes and ends with "New mixtape…". Choosing "New mixtape…" creates a Mixtape named "Mixtape N" containing that track, and its spine appears. Choosing an existing one appends the track. The spine updates immediately.

**Blocked by:** 02: Mixtapes exist, show as a spine and play like an album

**Status:** ready-for-agent

- [ ] Right-click (or a row button) on a preview row offers "Add to Mixtape" with the Mixtape list and "New mixtape…"; each choice behaves as above and the spine/preview reflects it.
- [ ] The same action works from playlist window rows, including tracks of the currently loaded album and of a Mixtape itself (allowed as a duplicate, see ticket 04).
- [ ] The first "New mixtape…" creates "Mixtape 1"; later ones count up without clashing with existing names.
- [ ] Rows stay inert for plain left clicks where they are inert today; existing click, drag and drag-region behaviour is unchanged (`dragRegions` test still passes).
- [ ] The menu is keyboard accessible, closes on Escape or outside click, and looks the same on all OSes (own CSS, no native menu).
- [ ] Tests written first (repo TDD rule, AGENTS.md rule 8): node:test for the add / create-and-add / naming logic; the menu verified by driving the built app over CDP, described in the report.
- [ ] Docs updated: `docs/DECISIONS.md` (menu shape, default naming); `docs/WINDOWS.md` only if window behaviour changes.
