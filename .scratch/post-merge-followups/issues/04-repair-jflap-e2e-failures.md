# 04: Repair existing J-Flap E2E failures

**What to build:** Fix the documented text-restart timeout and update the outdated empty-state expectation to match the current J-Flap contract.

**Blocked by:** None (can start immediately)

**Acceptance**
- [ ] The text-page restart E2E completes reliably and verifies persisted content.
- [ ] Empty-state E2E asserts the current intended UI behavior.
- [ ] Relevant tests pass repeatedly without timing-dependent sleeps where an event wait is possible.
