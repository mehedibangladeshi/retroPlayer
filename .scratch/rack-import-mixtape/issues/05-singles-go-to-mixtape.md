# 05: Singles from folder import go to the Mixtape

**What to build:** When the user imports a folder tree (ticket 01), tracks that do not belong to an album become Mixtape entries instead of being dropped. Singles rule: a folder with exactly 1 audio file is a single, and audio files loose in a folder that also has subfolders are singles. Folders with >= 2 audio files and no subfolders remain albums as in ticket 01.

**Blocked by:** 01: Recursive album import; 02: Mixtape cassette plays its track list

**Status:** ready-for-agent

- [ ] Importing a tree with a one-file folder adds that file to the Mixtape (created if absent).
- [ ] Loose audio files in a folder that also has subfolders go to the Mixtape; the subfolders are still scanned for albums.
- [ ] Re-importing the same tree does not add the same single again (de-duplicated by file path on import); manual duplicates from ticket 04 are unaffected.
- [ ] The import result tells the user how many albums and how many singles were added (readable message).
- [ ] Import order of singles is stable (sorted by path) and appended after existing Mixtape entries.
- [ ] Tests written first (repo TDD rule, AGENTS.md rule 8): Rust/node tests on a temp tree covering 1-file folder, mixed folder, re-import.
- [ ] Docs updated: `docs/PROTOCOL.md` if the scan result gains singles, `docs/DECISIONS.md` (album vs single rule, de-dup), `CONTEXT.md` (**Single** versus album).
