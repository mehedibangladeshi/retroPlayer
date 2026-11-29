# 07: Mixtape has its own title and cover, like an album

Status: done (verified in code 2026-11-29)

**What to build:** A Mixtape behaves like an album in the player: the user renames it and sets its cover through the existing Edit album and Cover art windows, the cover and title show on the player and the J-Flap, and lyrics and the J-Flap follow the playing track.

**Blocked by:** 02: Mixtapes exist, show as a spine and play like an album

**Status:** ready-for-agent

- [ ] Edit album on a Mixtape spine edits the Mixtape's name (and its spine style); the change persists and updates the spine, player title and playlist title in every window.
- [ ] The Cover art window sets or clears a Mixtape cover; it persists, shows on the spine and player, and is kept across every window, as for albums.
- [ ] Lyrics and J-Flap pages follow the currently playing track, not the Mixtape.
- [ ] Fields that only make sense for a folder (location) are hidden or read-only for a Mixtape.
- [ ] Tests written first (repo TDD rule, AGENTS.md rule 8): node:test for the metadata store and edit logic; the windows verified over CDP, described in the report.
- [ ] Docs updated: `docs/DECISIONS.md`; `docs/WINDOWS.md` only if window behaviour changes.
