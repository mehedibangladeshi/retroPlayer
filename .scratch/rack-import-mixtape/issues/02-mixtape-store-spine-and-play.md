# 02: Mixtapes exist, show as a spine and play like an album

Status: done (verified in code 2026-11-29)

**What to build:** A Mixtape is a user-made playlist cassette. Many can exist. Each has a name ("Mixtape N" by default), an ordered list of track file paths, and its own rack spine. Double-clicking a Mixtape spine loads its tracks into the player and playlist window and plays track 1 (or resumes), exactly like an album. The Mixtapes and their tracks are remembered across restarts in their own store (separate from the rack's album store, written atomically). Removing a Mixtape's spine from the rack deletes the Mixtape and its list, after a confirmation. The rack must not treat a Mixtape as a missing folder and remove it. Creation entry points come in ticket 03; this ticket delivers the model, persistence, spine, play and delete (tests create Mixtapes through the store API).

**Blocked by:** 00: Engine plays an explicit list of file paths

**Status:** ready-for-agent

- [ ] A Mixtape persists (name, ordered paths) across app restarts in its own store file; writes are atomic and a corrupt file is handled without losing the app.
- [ ] A Mixtape spine appears in the rack (default spine style, title = its name, no cover art by default) and survives restarts; the rack's missing-folder cleanup never removes it.
- [ ] Double-click on the spine plays its tracks in order via the engine path-list command (track 1, or resume per ticket 06); the preview shows its tracks.
- [ ] Removing the spine asks for confirmation naming the Mixtape; confirming deletes the Mixtape and its list, cancelling changes nothing. Audio files on disk are never touched.
- [ ] An empty Mixtape shows a readable empty state and does not try to play.
- [ ] Tests written first (repo TDD rule, AGENTS.md rule 8): node:test for the store (create, rename, delete, corrupt file, atomic write) and the rack integration (kind mixtape is never cleaned up as missing); the spine and double-click verified by driving the built app over CDP, described in the report.
- [ ] Docs updated: `docs/DECISIONS.md` (many Mixtapes, own store, spine delete deletes the list); the glossary gets the new **Mixtape** entry.
