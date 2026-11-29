# 04: Check cover dimensions before image decode

**What to build:** Inspect PNG, JPEG, and WebP dimensions and byte size before decoding user-selected covers. Reject images exceeding the existing limits before native or renderer decoding, and share the same limit behavior across both paths. Keep normal supported cover handling unchanged.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] node:test: crafted PNG, JPEG, and WebP headers validate dimensions without decoding image pixels.
- [ ] node:test: oversized dimensions and byte counts are rejected before the decoder is called.
- [ ] node:test: malformed or truncated headers fail safely and accepted images preserve current limits.
- [ ] CDP check: oversized covers show a readable rejection in the UI and do not freeze the window.

**Notes:** This includes the renderer WebP path so all entry points enforce the size check first. Keep header parsing in a pure testable module and do not add a dependency without a decision-log entry.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
