# 02: Reproduce power-deck aspect drift on openbox

**What to build:** Reproduce the Linux/openbox power-deck aspect drift with the current dock end-to-end setup and isolate the source of the approximately six-pixel error. Apply the smallest correction that restores the intended aspect ratio, then tighten the accepted tolerance. Preserve existing resize behavior elsewhere.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] node:test: the ratio helper regression test fails on the reproduced incorrect dimensions, then passes with the correction.
- [ ] CDP check: Xvfb plus openbox reproduces and verifies corrected power-deck bounds.
- [ ] CDP check: dock suite runs with the tightened power-deck tolerance.

**Notes:** The research suggests correcting size once after reading actual bounds or enforcing ratio at resize completion. Choose based on the reproduction; keep the test tied to observable geometry.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
