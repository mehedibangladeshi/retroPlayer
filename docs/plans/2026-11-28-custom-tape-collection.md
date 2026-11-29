# Plan: Custom tape collection as album cassette designs
Status: Complete
Host: claude · Planner: claude · Providers: claude+codex
Allowed providers: claude+codex
## Goal / Done when / Non-goals
Goal: add the cassettes in assets/ui/custom tape collection/ so a user can pick any of them as an album's cassette design.
Scope (locked, user: "all recommended"):
- 16 designs from assets/ui/custom tape collection/: analogic, audio-king, audio-master, audio-red, audio-star, blue-bolt, geq, hero, hissmate, junkman, low-fry-cassette, nagasaki-j, red-tape, red-velvet, sound-machine, tape-to-tape (ids = folder names, lowercase, hyphens).
- Layers: 1=base, last (4, or "4 reels")=reel, middle layers (2,3) flattened into one mid; resized to 1172x684 per assets/ui/MANIFEST.md; output assets/ui/png/cassette-<id>-{base,mid,reel}.png. 3-layer folders (audio red, geq) checked against reff.png, anomalies reported.
- CASSETTE_DESIGNS gains the 16 ids; picker grid in Album Edit keeps 4 columns and scrolls.
- randomDesign stays on the original 8 only (new ones are pick-only).
- Default spine for new designs.
Done when: all 24 designs selectable in Album Edit, persist, render in player; tests updated (TDD); typecheck, lint, pnpm test pass; MANIFEST.md documents the new files.
Non-goals: spine art, new CSS designs, changing the original 8, commits.
## Open questions
- all grill questions resolved (layers, resolution, random pool, picker, ids, spines); awaiting lock confirmation
## Contracts
- app/src/shared/cassettes.ts exports BASIC_DESIGNS (original 8), CUSTOM_DESIGNS (16 ids above), CASSETTE_DESIGNS = [...BASIC_DESIGNS, ...CUSTOM_DESIGNS]; randomDesign picks from BASIC_DESIGNS only. isCassetteDesign unchanged in meaning (accepts all 24).
- Files per design: assets/ui/png/cassette-<id>-base.png, -mid.png, -reel.png (1172x684).
## Waves
1.1 art (claude sonnet): convert 48 PNGs. 1.2 code+tests+css (codex sol). Wave 1 parallel.
1.3 docs MANIFEST/DECISIONS (codex luna), after 1.1.
## Log
- budget: route default (codex ok, claude unknown)
- codex CLI: available; claude CLI: available (lane.py available)
- baseline git status recorded: dev dirty with pre-existing mods (release SKILL, workflows, CLAUDE.md, docs/DECISIONS.md, promote skill, staging plan) + untracked custom tape collection/ and this plan
- launch 1.2 codex gpt-6.2-sol bg; 1.1 claude sonnet
- 1.2 codex gpt-6.2-sol failed: model not supported with ChatGPT account; retrying codex with default model (effort medium)
- 1.1 done (claude sonnet; 48 files, composites match reff for all 16). 1.2 done (codex default model; gpt-6.2-sol unavailable on this account). launch 1.3 codex default model, effort low
- verifier: all pass (typecheck, lint, 403 tests, build), no outside-own. reviewer: 1.2 minor CSS clip (grid max-height 300 > window); VERIFY fix 1.2 (1 line): max-height 240px. Not rendered. Mix actual: 1 light codex, 1 standard codex, 1 standard claude; codex ran default model (gpt-6.2-sol unavailable).
