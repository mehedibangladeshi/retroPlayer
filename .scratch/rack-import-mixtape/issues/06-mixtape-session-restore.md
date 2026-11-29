# 06: Mixtape resume and session restore

Status: done (verified in code 2026-11-29)

**What to build:** Closing the app while a Mixtape is playing and reopening it returns to the same Mixtape, track and time, like an album does today. Each Mixtape also remembers its own resume position when the user plays it again from the rack, and a finished Mixtape restarts from track 1, as albums do.

**Blocked by:** 02: Mixtapes exist, show as a spine and play like an album

**Status:** ready-for-agent

- [ ] Quit mid-track and relaunch: the app restores the same Mixtape, track and time, never saves 0:00 mid-restore, and resumes on Play.
- [ ] Double-clicking a Mixtape spine resumes its last track and position; after the Mixtape finished, it starts at track 1.
- [ ] If the Mixtape was deleted before relaunch, the session is forgotten without an error loop. Missing files are handled by the rule in ticket 04.
- [ ] Tests written first (repo TDD rule, AGENTS.md rule 8): node:test for the session and resume logic for a Mixtape; the quit/relaunch check extends the session end-to-end script, described in the report.
- [ ] Docs updated: `docs/DECISIONS.md` (how a Mixtape session is stored).
