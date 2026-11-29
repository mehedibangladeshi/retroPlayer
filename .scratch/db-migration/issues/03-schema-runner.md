# 03: Add schema v1 and transactional migration runner

**What to build:** Define schema v1 for current preferences, session, rack ordering, Mixtape records and ordered entry identities (including duplicate paths), customization, covers, and resume data. Migrations and backup/restore must preserve Mixtape identity, row order, duplicate occurrences, cover references, and resume state. Add sequential transactional migrations with application identity, version and checksum tracking, validation constraints, and safe refusal of unknown future versions. Keep artwork as immutable hashed files with references published only after complete assets exist.

**Blocked by:** 01 Decide storage owner and gate packaged node:sqlite worker; 02 Extract acknowledged persistence repository and harden JSON fallback

**Status:** ready-for-agent

- [ ] node:test: real SQLite tests cover fresh, repeated, failed, and future-version migration behavior.
- [ ] node:test: foreign-key and check constraints reject invalid records; reorder collisions roll back.
- [ ] node:test: Mixtape round-trip preserves identity, ordered duplicate entries, covers, and resume state.
- [ ] node:test: immutable asset publication leaves no reference to incomplete bytes on injected failure.
- [ ] node:test: no speculative library, playlist, search, or lyrics event data is persisted.

**Notes:** Keep exact folder identity initially and preserve legacy text unless a lossless conversion is proven. Use the shipped SQLite runtime for storage semantics; mocks alone are insufficient.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
