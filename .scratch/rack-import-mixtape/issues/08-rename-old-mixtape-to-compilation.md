# 08: Rename the old "Mixtape" to "Compilation"


**What to build:** The words "Mixtape" now mean the user-made playlist cassette. The old meaning, a folder whose tracks do not all share one artist, is renamed "Compilation" everywhere it is documented, so the two never get mixed up. Behavior (artist shown on such an album's rows) does not change. Docs only. Update glossary and ROADMAP terminology so roadmap references use the new meanings consistently.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The glossary entry for the mixed-artist folder is renamed **Compilation** with the same meaning; the new **Mixtape** entry (playlist cassette) is added without implementation detail.
- [ ] `docs/ROADMAP.md` references use the updated Mixtape/Compilation meanings.
- [ ] The 2026-11-14 decision in `docs/DECISIONS.md` is superseded by a new appended entry (the log is append-only) that records the rename and why.
- [ ] `docs/TESTING.md` and any other doc, plan reference or code comment that uses the old meaning say "Compilation"; a grep for the old meaning finds none left.
- [ ] No behaviour or identifier change that needs a test; the existing test suite still passes unchanged. If code identifiers use the old word, list them as a follow-up instead of renaming here.
