# 05: Cache misses and handle unavailable folders

**What to build:** Add a userData negative cache keyed by normalized track identity, with the researched miss expiry and retry backoff behavior. Honor `Retry-After`, avoid caching transient failures as permanent misses, and let the user request a fresh search. When the song folder cannot be written, retain a userData copy and clearly indicate the fallback while keeping playback unaffected.

**Blocked by:** 04 Fetch and atomically save validated lyrics

**Status:** ready-for-agent

- [ ] node:test: 404 misses expire after seven days and then thirty days; transient failures use bounded exponential backoff.
- [ ] node:test: 429 honors `Retry-After` and a Search Again action clears a cached miss.
- [ ] node:test: read-only-folder fallback is readable on reload and does not overwrite local sidecars.
- [ ] CDP check: lookup failures remain a quiet no-lyrics state and fallback lyrics are identifiable.

**Notes:** Cache only the prescribed normalized identity hash. Offline, service, permission, and malformed-response cases must never become audio errors. Keep fallback behavior explicit in UI copy.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
