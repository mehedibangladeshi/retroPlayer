# 01: Recursive album import

**What to build:** The user imports one folder (rack "+" button, an OS folder drop on the rack, or the player drop) that can hold many folders nested to any depth. Every album inside it gets a spine in the rack. Rule: an album is a folder that directly contains 2 or more audio files. Rack identity stays the album directory. Single tracks are not imported (no spine, no Mixtape): they are skipped and counted. After the import a one-line message shows the result, for example "5 albums added, 3 singles skipped".

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Importing a parent folder containing albums at depth 1, 2 and 4 adds one spine per album folder (>= 2 audio files); the parent itself gets a spine only if it directly holds >= 2 audio files.
- [ ] Folders with 0 or 1 audio file produce no spine and no error; loose single files are counted as "singles skipped".
- [ ] The walk goes at most 8 folder levels below the chosen folder; hitting the cap shows a readable message. Symlinked folders are skipped, so loops cannot hang the walk.
- [ ] Re-importing the same tree creates no duplicate spines (identity = album folder).
- [ ] Unreadable folders are skipped with a readable message; the rest of the import continues.
- [ ] A large tree (hundreds of folders) does not freeze the UI: the walk runs off the renderer thread (engine or main).
- [ ] The result message ("N albums added, M singles skipped") shows in the rack header after import.
- [ ] Tests written first (repo TDD rule, AGENTS.md rule 8): Rust tests on a temp-dir tree (nested, symlink, cap, mixed, unreadable); node:test for the pure result/message logic and the import wiring.
- [ ] Docs updated: `docs/PROTOCOL.md` first, then the Rust and TypeScript protocol types together; `docs/DECISIONS.md` records the album rule, depth cap 8, symlink policy and that singles are skipped; the glossary album entry is updated.
