# 04: Edit the Mixtape (remove and reorder tracks)

**What to build:** The user can update the Mixtape's track list as they wish: remove tracks and drag them into a new order. Changes persist and show in the playlist window when the Mixtape is loaded. Duplicates policy: the same file may appear more than once (recommended: allow), because a mixtape is a custom list; each entry is a separate row, and removal acts on one row only.

**Blocked by:** 02: Mixtape cassette plays its track list

**Status:** ready-for-agent

- [ ] A track can be removed from the Mixtape (preview row or playlist row action); only that entry is removed, even if the file appears twice.
- [ ] Tracks can be reordered by drag (or move up/down controls); the new order is what plays.
- [ ] Edits persist across restarts in the Mixtape store.
- [ ] Editing while the Mixtape is loaded updates the playlist window live; if the playing track is removed, playback moves to a stated sensible state (next track, or Stopped if it was last) without crashing.
- [ ] Removing the last track leaves an empty Mixtape that shows a readable empty state and does not play.
- [ ] Tests written first (repo TDD rule, AGENTS.md rule 8): node:test for pure remove/move logic and the persisted store, including duplicates and out-of-range indexes.
- [ ] Docs updated: `docs/DECISIONS.md` (duplicates allowed, removing-playing-track rule), `docs/PROTOCOL.md` if the playlist command or an update event changes, `CONTEXT.md` Mixtape entry.
