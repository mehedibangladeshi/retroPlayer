# 01: Decide storage owner and gate packaged node:sqlite worker

**What to build:** Keep JSON authoritative while proving that a dedicated Electron worker can use the shipped node:sqlite runtime in packaged builds. Probe real temporary databases for open, query, transaction, rollback, reopen, backup, foreign keys, journal policy, and optional FTS on every supported OS and architecture. Benchmark representative synthetic rack sizes and retain JSON if the gate fails.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] node:test: failing capability cases demonstrate the gate rejects missing worker, SQLite, transaction, or backup behavior.
- [ ] node:test: packaged worker opens, writes, rolls back, reopens, and backs up a temporary database on each supported target.
- [ ] CDP check: packaged application runs the worker smoke check without blocking engine control or renderer startup.
- [ ] node:test: benchmark report records measured results for representative rack sizes and the gate outcome.

**Notes:** This is the first migration ticket. Record the owner choice and gate outcome in the decision log; do not add a native addon automatically. JSON stays authoritative until an explicit successful gate and approved cutover.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
