# 05: Cap audio file size before metadata probing

**What to build:** Add a cheap audio file-size cap before metadata probing to limit exposure to excessive allocations from unusually large or hostile tags. Define the cap and user-visible failure behavior, then ensure ordinary supported audio remains loadable. Keep any deeper allocation guard as future work.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] cargo test: files over the configured cap are rejected before Symphonia probing begins.
- [ ] cargo test: files at the boundary and ordinary fixtures follow the documented acceptance behavior.
- [ ] cargo test: an oversized-tag fixture fails safely without panic or unbounded allocation.
- [ ] CDP check: an over-cap file displays a readable load error while the app remains usable.

**Notes:** This is the cheap size-cap follow-up from the lyrics resource-bounds issue. Keep the cap explicit and document its compatibility effect; do not add an allocation guard in this ticket.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
