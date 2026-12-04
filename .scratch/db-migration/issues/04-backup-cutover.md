# 04: Import legacy data with verified backup and crash-safe cutover

**What to build:** Before ordinary saves, quiesce writes and create a validated versioned backup of settings, rack, Mixtape records and ordered entries, resume state, and referenced cover assets. Import legacy records and receipts in a pending database, verify logical round-trip and integrity (including duplicate entry order and identities), then publish it atomically as the new authority while leaving legacy files unchanged. Make restart recovery distinguish a committed published database from incomplete pending work.

**Blocked by:** 03 Add schema v1 and transactional migration runner

**Status:** ready-for-agent

- [ ] node:test: fixtures round-trip customization, options, rack and Mixtape order, duplicate entry identities, covers, resume, absent fields, invalid records, and missing assets with loss reports.
- [ ] node:test: read/space failure aborts before authority changes and preserves source bytes.
- [ ] node:test: failpoints before and after backup, import, commit, publication, and reopen recover without loss or duplicate import.
- [ ] node:test: pending files never become authoritative and future/foreign databases are refused safely.

**Notes:** Do not silently treat read errors as empty data. Preserve raw legacy bytes and keep source files and required assets for recovery. Cutover is a user-visible authority change and follows the approved storage decision.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
