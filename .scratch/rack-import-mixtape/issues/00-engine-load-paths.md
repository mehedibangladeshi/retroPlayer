# 00: Engine plays an explicit list of file paths

Status: done (verified in code 2026-11-29)

**What to build:** The engine can load an ordered list of audio file paths as a playlist, the same way it loads an album folder today, so any custom list (a Mixtape) plays like an album: next/previous, track end, playlist and track-info events all behave as for an album. New command `loadPaths {paths, index, play}`. Missing or unreadable files are skipped and reported; if none are playable the engine reports an error and stays in its current state.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] `loadPaths` with 3 valid files plays them in order and emits the same playlist/state events an album load does; `index` picks the start track and `play` controls autoplay.
- [ ] Missing/unreadable paths are skipped; the playlist event still lists the playable tracks and the skipped ones are reported (readable message). Duplicate paths are kept as separate entries.
- [ ] Empty list, or no playable file, gives a protocol `error` event and no state change; never a panic.
- [ ] Tests written first (repo TDD rule, AGENTS.md rule 8): Rust unit/integration tests in the engine core and sidecar (missing files, duplicates, index out of range, empty); node:test that the command validator accepts good `loadPaths` and rejects malformed ones.
- [ ] Docs updated first: `docs/PROTOCOL.md` (one-line JSON example, the doc-example round-trip test must pass), then the Rust and TypeScript protocol types and the command validator together; `docs/DECISIONS.md` records the command.
