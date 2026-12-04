# Database migration tickets

These tickets move current application-owned settings, session, rack, and customization data through a reversible staged migration. Follow the research recommendation of a main-owned node:sqlite worker only if the packaged capability gate passes; JSON remains authoritative until cutover. Preserve playback authority, keep transient data out of storage, use TDD, and keep the pre-commit hook green.

| # | Ticket | Type | Depends on |
|---|--------|------|-----------|
| 01 | Decide storage owner and gate packaged node:sqlite worker | spike | – |
| 02 | Extract acknowledged persistence repository and harden JSON fallback | refactor | 01 |
| 03 | Add schema v1 and transactional migration runner | feat | 01, 02 |
| 04 | Import legacy data with verified backup and crash-safe cutover | feat | 03 |
| 05 | Connect rack, settings, and session with atomic checkpoints and clear | feat | 04 |
| 06 | Add current-data export, explicit rollback, and recovery guide | feat | 05 |
| 07 | Validate packaged durability, latency, and audio isolation on three OSes | validation | 04, 05, 06 |

Suggested order: 01, 02, 03, 04, 05, 06, 07.

Open decisions for the owner:
- Choose main-owned node:sqlite or a Rust storage owner, and define supported OS/architectures plus JSON fallback behavior if the gate fails.
- Set collection scale and startup/save latency targets.
- Set backup retention, downgrade promise, and when unreferenced images may be removed.
- Confirm exact folder paths remain album identity or approve a reconciliation design for moved folders, case, and symlinks.
- Approve the staged migration and its final authority switch before implementation reaches cutover.
