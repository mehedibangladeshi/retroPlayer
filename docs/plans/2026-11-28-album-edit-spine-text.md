# Plan: Album Edit layout/font/reset and spine text styling
Status: Complete
Host: claude · Planner: claude · Providers: claude+codex
Allowed providers: claude+codex
## Goal / Done when / Non-goals
Goal: (1) fix Save/Cancel overlap and scale fonts/buttons to the player's design; (2) Montserrat for whole Album Edit window; (3) Reset-all-customization button; (4) spine text styling (bold, italic, underline, align, size S/M/L, custom CSS); deck fix: spine text follows Album Edit settings, default centered. Do most work with codex.
## Open questions
- all grill questions resolved ("all recommended"); awaiting lock confirmation
Lock: "deck" = rack spines (RackView) + Edit preview; Reset clears form only (spineColor, ink, text, spineOffset, spineStyle, picked cover; keeps design); custom CSS = declarations only, no HTML, length cap, reject url( @import expression( <, validated in Edit save and rack.json load (security surface, deep); align start/center/end default center; size S/M/L scale of spine width, M=current; keep 760x532; Montserrat in Edit window only via the rack/playlist inline @font-face pattern; Save/Cancel/Reset use player button style (padding 9px 18px, radius 9px, #2c2f38, 13-14px) in their own bottom row; design grid shorter fixed height.
## Contracts
- app/src/shared/spineStyle.ts (task 1.1): `type SpineStyle = {bold?:boolean; italic?:boolean; underline?:boolean; align?:'start'|'center'|'end'; size?:'small'|'medium'|'large'; css?:string}`; `CSS_MAX=300`; `SPINE_SIZE_SCALE={small:.75,medium:1,large:1.25}`; `parseSpineStyle(v:unknown): SpineStyle|undefined` (whitelist, drops invalid, undefined if empty, css via sanitizeCss); `sanitizeCss(s:string): string|null` (null = unsafe/over cap; declarations only, property allowlist, rejects url( @import expression( < \ javascript: and layout props like position/overflow); `spineTextStyle(s?:SpineStyle): Record<string,string|number>` (React style object: fontWeight, fontStyle, textDecoration, textAlign, size scale as `--spine-scale` custom property, plus the parsed custom declarations as camelCase keys; default align center). CSS is applied only through the React style object, never as a raw string or HTML.
- Data: `AlbumCustom.spineStyle?: SpineStyle` (shared/rack.ts), `Spine.style?: SpineStyle` (view() passes custom.spineStyle). Old rack.json without it loads unchanged.
- Reset: form-only; clears spineColor, ink, text, spineOffset, spineStyle, picked cover; keeps design.
## Waves
W1: 1.1 spineStyle module (deep, claude) · 1.2 Edit layout/font/reset (standard, codex). W2: 2.1 data model. W3: 2.2 RackView, 2.3 Edit style controls. W4: 3.1 docs.
## Log
- budget: see preview; security 1.1 builds on host provider (claude opus) and gets a deep codex review per providers.md ## Security
- codex available; claude available. Prior run: codex model gpt-6.2-sol not supported on this account, default model (no -m) works: use `-c model_reasoning_effort=<e>` only.
- baseline git status: M release SKILL, dock-e2e.yml, package.yml, CLAUDE.md; ?? promote skill, custom tape collection/, staging plan
- approved. baseline status = same as plan header baseline (release SKILL, workflows, CLAUDE.md, promote skill, custom tape collection, staging plan). W1 launch: 1.1 claude opus, 1.2 codex default model effort medium
- 1.1 done (opus; 11 tests; allowlist incl filter w/ fn allowlist). reviewer: codex deep security (default model, effort high). launch 2.1 codex medium. note: parallel EditView.css edit by 1.2 trips appFont.test (no view but playlist picks another font) - 1.2 owner must resolve; test file not in its Own
- 1.2 partial (codex): code done, appFont.test.ts conflicts with user-requested Montserrat; test outside Own. launch 1.2b (light, codex low) to update appFont.test.ts; 2.1 codex medium; security review of 1.1 codex high (read-only). content column ends y=442, buttons y=472-508 per 1.2.
- 2.1 done (codex; 56 tests pass), 1.2b done. launch W3: 2.2 and 2.3 codex medium. security review of 1.1 still running
- security review 1.1 (codex deep): major unbounded visual values, minor parser throws on getters/proxy, minor spineTextStyle trusts enums. Retry 1.1 via SendMessage to same opus agent (retry 1 of deep ladder)
- 2.2 done (codex; transient failure from 2.3 in progress), 2.3 done (codex; 57 tests pass; right col y=70-442, buttons y=472-508). launch 3.1 docs codex low. waiting on 1.1 retry
- 1.1 retry done (opus; 15 spineStyle tests, bounds added). 3.1 done. W4 VERIFY: verifier (claude haiku), standard reviewer (claude sonnet) for 1.2/2.1-2.3/3.1, security re-review of 1.1 (codex deep high). then CDP layout check
- verifier pass (430 tests, build, cargo). reviewer: no blockers; minors: Reset keeps saved cover; nested scroll. delta preview 2.4 shown, awaiting user. sec re-review of 1.1 result recorded in chat.
- user approved 2.4 (Reset drops saved cover; only design grid scrolls) + CDP app check. 1.1 second retry done (spineTextStyle snapshots via parseSpineStyle, 431 tests). launch 2.4 codex medium
- 2.4 done (codex). CDP check pass (default text centred in label box, 22px below spine centre = art-designed area). final verifier pass (434 tests, build). Mix actual: 1 light, 5 standard (+1.2b light), 1 deep (opus, 2 retries after codex deep security review + re-review); codex ran default model.
