# 07: Validate packaged durability, latency, and audio isolation on three OSes

**What to build:** Validate the final packaged storage path on Windows, macOS, and Linux, including restart and failure recovery with representative racks and Mixtapes. Verify ordered duplicate entry identities, covers, and resume survive migration, backup, restore, and rollback; measure startup and save latency, verify journal behavior, and confirm database worker failures do not interrupt engine control or audio. Record platform-specific evidence and any rollout gate failures.

**Blocked by:** 04 Import legacy data with verified backup and crash-safe cutover; 05 Connect rack, settings, and session with atomic checkpoints and clear; 06 Add current-data export, explicit rollback, and recovery guide

**Status:** ready-for-agent

- [ ] node:test: the packaged storage acceptance harness validates integrity, recovery, and measured latency thresholds.
- [ ] CDP check: restart, edit, ordering, crop, restore, clear, write failure, and worker outage pass on each supported OS.
- [ ] CDP check: renderer freeze and database worker failure leave audio uninterrupted on each supported OS.
- [ ] node:test: failed target capability retains the documented JSON fallback and does not partially migrate data.

**Notes:** The exact OS/architecture matrix and scale/latency targets are owner decisions. Report unverified hardware or target environments plainly; this ticket closes only after the agreed matrix passes.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
