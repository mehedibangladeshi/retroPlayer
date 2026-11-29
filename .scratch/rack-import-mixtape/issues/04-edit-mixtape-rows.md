# 04: Edit a Mixtape's rows in the playlist window

**What to build:** With a Mixtape loaded, the user edits its list in the playlist window only: drag rows to reorder, remove a row with a row action. The rack's hover preview stays read-only. Changes save immediately and show live. The same file may appear more than once (each entry is its own row; removal acts on one row). Rows always show the track's artist, because a Mixtape mixes sources. A track whose file is missing stays in the list as a greyed row (path in its tooltip), is skipped on play, and works again if the file returns.

**Blocked by:** 02: Mixtapes exist, show as a spine and play like an album

**Status:** ready-for-agent

- [ ] Removing a row removes only that entry, even when the file appears twice; the audio file on disk is untouched.
- [ ] Dragging rows (or move up/down controls) reorders; the new order is what plays and what is saved.
- [ ] Edits persist across restarts and update the playlist window live. If the playing track is removed, playback moves to the next track, or Stopped if it was last, without crashing.
- [ ] Removing the last row leaves an empty Mixtape with a readable empty state that does not play.
- [ ] Missing files are greyed, skipped on play, and if no track is playable a readable error shows.
- [ ] Rows in a Mixtape show the artist; a Compilation-style row rule elsewhere is unchanged.
- [ ] Editing controls exist only in the playlist window; the drag-region rule and `dragRegions` test still pass.
- [ ] Tests written first (repo TDD rule, AGENTS.md rule 8): node:test for pure remove/move logic and the persisted store (duplicates, out-of-range indexes, missing files); the drag edit verified over CDP, described in the report.
- [ ] Docs updated: `docs/DECISIONS.md` (duplicates allowed, removing-playing-track rule, missing-file rule), `docs/PROTOCOL.md` only if a command or event changes.
