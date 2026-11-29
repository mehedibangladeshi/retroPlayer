# 06: Decide product and distribution follow-ups

**What to build:** Record owner decisions for known issues that require product scope, procurement, assets, or engine-output choices before implementation. Cover remaining recursive-import decisions (platform behavior, signing, artwork and CI output), macOS drag movement behavior, signing and notarization budget, power-window border assets, and CI-capable session restore output. Keep each approved follow-up separately scoped and ticketed.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] node:test: decision record references existing scan and window contracts and records unresolved platform, signing, artwork, and CI-output choices without changing behavior.
- [ ] CDP check: no product behavior changes ship from this decision ticket alone.
- [ ] node:test: any approved follow-up has an explicit scope, acceptance criteria, and owner decision recorded before implementation.

**Notes:** Research marks recursive scanning as product-decision first, signing as budget-dependent, and session restore CI as optional owner approval. This ticket captures choices only; it does not authorize those changes or procure certificates/assets.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
