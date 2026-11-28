# 01: Recursive album import

**What to build:** The user imports one folder (via the rack "+" button, an OS folder drop on the rack, or the player drop) that can hold many folders nested to any depth. Every album inside it gets a spine in the rack. Rule: an album is a folder that directly contains 2 or more audio files. Today import is non-recursive (`importAlbumToRack()` -> `rackAdd` -> engine `scanAlbum`; engine `dir_names` in `engine/crates/player-core/src/album.rs` lists only direct files). Rack identity stays the album directory.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Importing a parent folder containing albums at depth 1, 2 and 4 adds one spine per album folder (>= 2 audio files); the parent itself gets a spine only if it directly holds >= 2 audio files.
- [ ] Folders with 0 or 1 audio file produce no spine in this ticket (singles are handled in ticket 05); no error is shown for them.
- [ ] Re-importing the same tree does not create duplicate spines (identity = album dir).
- [ ] Symlink loops are detected and do not hang or recurse forever; very deep trees are bounded by a documented depth cap.
- [ ] A large tree (hundreds of folders) does not freeze the UI: the walk runs in the engine/main off the renderer thread, shows progress or is capped with a readable message when the cap is hit.
- [ ] Unreadable folders are skipped with a readable message; the rest of the import continues.
- [ ] Tests written first (repo TDD rule, AGENTS.md rule 8): Rust tests on a temp-dir tree (nested, loop, cap, mixed), plus node:test for the main/renderer wiring.
- [ ] Docs updated: `docs/PROTOCOL.md` first, then `engine/crates/engine-sidecar/src/protocol.rs` and `app/src/shared/protocol.ts` together; `docs/DECISIONS.md` records the album rule, depth cap and symlink policy; `CONTEXT.md` album definition updated.
