# 01: Recursive album import


**What to build:** Keep bounded recursive folder import and its existing async main-process implementation. Preserve the album rule (folder directly containing 2+ audio files), album-directory identity, skipped/countable singles, and result feedback. This ticket tracks the specified Rust walker and Rust filesystem tests if that architecture is still required; do not replace current behavior without confirming constraints.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Importing a parent folder containing albums at depth 1, 2 and 4 adds one spine per album folder (>= 2 audio files); the parent itself gets a spine only if it directly holds >= 2 audio files.
- [ ] Folders with 0 or 1 audio file produce no spine and no error; loose single files are counted as "singles skipped".
- [ ] The walk goes at most 8 folder levels below the chosen folder; hitting the cap shows a readable message. Symlinked folders are skipped, so loops cannot hang the walk.
- [ ] Re-importing the same tree creates no duplicate spines (identity = album folder).
- [ ] Unreadable folders are skipped with a readable message; the rest of the import continues.
- [ ] A large tree (hundreds of folders) does not freeze the UI: the current async main-process walk remains responsive.
- [ ] The result message ("N albums added, M singles skipped") shows in the rack header after import.
- [ ] Tests written first: node:test covers temp-directory traversal (nested, symlink, cap, mixed, unreadable), pure result/message logic, and import wiring; record the architecture deviation from the originally specified Rust walker/tests.
- [ ] Docs updated: `docs/PROTOCOL.md` first, then the Rust and TypeScript protocol types together; `docs/DECISIONS.md` records the album rule, depth cap 8, symlink policy and that singles are skipped; the glossary album entry is updated.
