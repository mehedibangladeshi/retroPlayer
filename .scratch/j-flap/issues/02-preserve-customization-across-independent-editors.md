# 02: Preserve customization across independent editors

Status: done (verified in code 2026-11-29)

**What to build:** Establish field-scoped saves so Album Edit and future J-Flap saves cannot overwrite each other's customization, while existing editing remains demoable. The behavior is covered by node:test and the existing Album Edit flow is checked in the app with CDP.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] node:test, red first: stale Album Edit saves preserve unrelated customization while Reset still clears its owned fields.
- [ ] node:test: updates merge against current rack data; removed albums and mismatched edit targets reject saves.
- [ ] CDP check: existing cover, spine, Reset, Cancel and Save behavior remains intact.

**Notes:** Keep Album Edit saves scoped to their owned fields so J-Flap page saves can be independent.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
