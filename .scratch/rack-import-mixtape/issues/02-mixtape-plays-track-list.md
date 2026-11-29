# 02: Mixtape cassette plays its track list

**What to build:** One built-in cassette named "Mixtape" lives in the rack, created the first time it is needed. The user adds the player's current track to it (button or context menu), the Mixtape spine appears in the rack, and playing it loads its tracks as a playlist in the player. The Mixtape is an ordered list of track file paths kept in its own userData store (pattern of `rack.json` / `app/src/main/rackStore.ts`). The engine's `loadAlbum` takes only a folder path, so a "load these paths as a playlist" command is needed. Today `Session.album === null` means a single file and per-album resume lives in `rack.ts` `RackEntry.resume`.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] With a single track playing, "Add to Mixtape" creates the Mixtape (if absent) and appends that track; a "Mixtape" spine appears in the rack.
- [ ] Double-clicking the Mixtape spine loads its tracks in order into the player and playlist window, and plays track 1 (or resumes via `RackEntry.resume`).
- [ ] The track list persists across app restarts in its own store file (separate from `rack.json`), written atomically.
- [ ] A new engine command loads an explicit ordered list of paths as a playlist; protocol documented, Rust and TS types match.
- [ ] Missing or deleted files are skipped on load with a readable message; the remaining tracks still play; if none remain, an error is shown and nothing crashes.
- [ ] The Mixtape cannot be deleted into a broken state (deleting its spine empties or hides it per a stated rule) and is never created twice.
- [ ] Tests written first (repo TDD rule, AGENTS.md rule 8): node:test for the store and rack integration; Rust test for the load-paths command including missing files.
- [ ] Docs updated: `docs/PROTOCOL.md` (new command), `docs/DECISIONS.md` (single built-in Mixtape, store location), `CONTEXT.md` (add **Mixtape**).
