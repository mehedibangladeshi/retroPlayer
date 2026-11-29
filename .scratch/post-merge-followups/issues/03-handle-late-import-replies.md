# 03: Handle late album scan replies deterministically

**What to build:** Prevent a timed-out `albumInfo` reply from creating a Mixtape spine after a later scan or request has superseded it. Correlate scan requests and ignore stale replies safely.

**Blocked by:** None (can start immediately)

**Acceptance**
- [ ] A response arriving after timeout cannot mutate the rack or Mixtape store.
- [ ] Concurrent scans for the same path resolve only their matching requests.
- [ ] Node tests cover timeout, late response, and overlapping request ordering.
