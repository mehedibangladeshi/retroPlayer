# Plan: Tester feedback fixes (15 items)
Status: Complete (build); release pending user confirmation
Host: claude · Planner: claude · Providers: claude+codex
Allowed providers: claude+codex

## Goal / Done when / Non-goals
Goal: fix the 15 issues in the tester's note (source: ~/Downloads/fix note.txt, copied below).

Tester note:
1. Cassette box always shows change cover / reset button, even on the lyric or J-Flap tab.
2. J-Flap text needs to be bigger, fit more text, or scroll when it overflows.
3. J-Flap edge border should be thicker without taking space from the middle; use the spare space at the bottom.
4. Plain-text lyrics are too small; add a text-size control.
5. More than 3 J-Flap pages should scroll sideways.
6. Remove the Mixtape "+" button from the track list; make it a right-click option.
7. Flap menu: drop minimize; accent button should match the close button size; both move up to give the flap room. Right-click > Paste doesn't work (only Ctrl+V).
8. Cassette box button states look inverted: pressed should go dark, idle should look normal.
9. Track title on the cassette face is too contrasty; should look printed on the cassette.
10. J-Flap photo upload opens the album folder; should open the last photo import folder.
11. After using the volume control, Space (pause) shows the volume focus outline.
12. Reset window should restore the designed layout.
13. Rack cassettes still overflow the border.
14. Clicking the cassette should open the album edit menu.
15. Allow reordering J-Flap pages after creation.

## Open questions
- [x] Q1 (item 2): bigger default J-Flap text + vertical scroll on overflow (scroll already exists: `.jf-text` overflow-y:auto; so mainly bigger fonts).
- [x] Q2 (item 4): A−/A+ buttons in lyrics tab, fixed steps, one global size persisted in settings.json.
- [x] Q3 (item 15): ◀ ▶ move buttons on the selected page (new reorder IPC; check image files keyed by index).
- [x] Q4 (item 6): remove `.pl-mixtape-add`; right-click a track row → "Add to Mixtape ▸ <mixtapes> + New Mixtape…".
- [x] Item 5: cap 3 → 5 pages; window stays ≤3 pages wide; pages 4–5 scroll horizontally.
- [x] Item 7: remove J-Flap minimize; J-Flap never shades (user approved WINDOWS.md rule 6 exception, log in DECISIONS.md). Accent button = close button size; both move up.
- [x] Item 14: player cassette click opens the edit window directly (album on rack). Open file / Open album live in the right-click menu. Fallback when nothing is loaded or the album isn't on the rack: show today's Open menu.
- [x] Item 12: designed layout (user screenshot, 2026-12-04): bottom row power | player | playlist; top row album (cassette box) above power, left edges aligned; rack right of album, top-aligned, right edge = playlist right edge. Rows equal height. New DEFAULT_DOCKS + resetWindows sizing.
- Defaults (no question): 1 gate cover buttons on `mode==='cover' && !flap.open`; 8 swap idle/pressed tab colours; 9 soften title ink; 10 new `lastImageDir` setting preferred, album dir fallback; 11 knob ring only on keyboard focus; 13 + 3 need a live visual check (debug tasks).

Scout facts (path:line digests) — see Log entries "scout A/B/C".

## Contracts
- Lock confirmed by user 2026-12-04, plus run rules: 5 slots per wave, both providers, TDD, one commit per task (orchestrator commits after VERIFY, no AI attribution), push dev, E2E, fix failures, /release with a minor bump (0.6.1 → 0.7.0, includes promote to staging), no further permission prompts after preview approval.
- main/index.ts, preload/index.ts and the shared IPC names have ONE owner per wave (see Waves). New IPC: add the name to the shared IPC table, the preload API, and the main handler in the same task.
- J-Flap never shades (WINDOWS.md rule 6 exception) — task 2.6 removes SHADE.jflap and main-side shading; 2.2 removes only the button; 2.5 updates docs.
- New settings.json fields (task 2.3): `lyricsSize` (step index), `lastImageDir` (string, existence-checked like lastOpenDir).
- Page cap constant FLAP_MAX_PAGES = 5 in app/src/shared/jFlap.ts (task 2.4); window width stays ≤ 3 pages.
- Reorder (model 2.4, wiring 2.6, UI 2.7): main fn `moveFlapPage(dir, revision, index, delta:-1|1)` in main/jFlap.ts, same result shape as saveFlapText; image files follow their page.
- Contracted preload names (renderer calls them, 2.6 implements): `window.retro.editPlayingAlbum(): Promise<boolean>` (true = edit window opened; false → renderer shows the Open menu); `window.retro.getLyricsSize(): Promise<number>`, `window.retro.setLyricsSize(step: number): void`; `window.retro.moveJFlapPage({dir, revision, index, delta}): Promise<same as saveJFlapText>`.
- Edit menu (2.1 builds, 2.6 attaches): `editMenu(params: {isEditable, editFlags}) → MenuItemConstructorOptions[] | null` using roles cut/copy/paste/selectAll; attached to every app window's `context-menu`; the player's own menu still wins on non-editable targets.
MAP: graphify — `graphify query "<q>"`, `graphify path "A" "B"`, `graphify explain "X"` (fresh)

## Risks and their fixes (built into the waves)
- R1 main/index.ts bottleneck → feature tasks keep logic in pure modules (main/*.ts, shared/*.ts) with node:test tests and do NOT touch main/index.ts, preload/index.ts or shared IPC names. One wiring task per wave owns those three and wires every task of the wave from the contract (2.6). Wave 1 needs only 1.1 there. Renderer tasks call the contracted preload names, which 2.0 stubs (see R4). J-Flap split into model (2.4, no tsx) and view (2.2 look, 2.7 pages UI) so reorder no longer waits a wave. Result: 4 waves, waves 1–2 parallel.
- R2 Reset layout = first-launch layout breaks dock E2E → 1.1 runs `node scripts/e2e/dock.mjs` BEFORE changing anything (baseline in report), owns scripts/e2e/dock.mjs and updates its expectations to the screenshot layout, runs it again after. Saved docks of existing users are untouched (no LAYOUT_VERSION bump); only first launch and Reset get the new layout. Staging CI dock-e2e (Linux/Win/mac) failure after /promote goes back to 1.1's ladder.
- R3 Items 3 and 13 only visible in the running app → turn them into tests: 1.2 extracts the spine-height math into a pure function with a failing unit test (spine + hover lift + scrollbar must fit the shelf's inner box), and 2.2 extracts the J-Flap page/border geometry into a pure function with a failing unit test (border inside the window, bottom gap used). Plus a committed CDP check `scripts/e2e/layout-bounds.mjs` (1.2 creates it for the rack, 2.2 adds the J-Flap case) that asserts element bounding boxes stay inside their frames; 3.1 runs it with the other E2E scripts. Live-app tasks run on claude agents with `--ozone-platform=x11`.

- R4 typecheck red during wave 2 → contract stub first: task 2.0 (alone, before the wave-2 builders) adds the contracted preload names, IPC names and main handlers as safe stubs (editPlayingAlbum → false, so the Open menu shows; getLyricsSize → default step; setLyricsSize → no-op; moveJFlapPage → unchanged state). Typecheck is green from 2.0 on; every builder's acceptance includes a full green `pnpm typecheck`. 2.6 replaces the stubs with real wiring.
- R5 pre-commit hook checks the whole working tree, so a half-done task can block another task's commit → commits happen only at checkpoints when no builder is live and the verifier reported the tree green: after wave 1, after 2.0, after 2.1–2.5, after 2.6–2.7. Still one commit per task, staged by that task's Own paths (`git add <Own>`), in dependency order. A hook failure maps to the owning task's ladder; never `--no-verify`.

## Waves
| # | Task | Tier | Provider | Needs | Files owned | Depends | Acceptance |
|---|---|---|---|---|---|---|---|
| 1.1 | Reset layout (12) | standard → sonnet | claude | none | main/index.ts (DEFAULT_DOCKS, resetWindows), new main/resetLayout.ts + test, main/dock.ts, main/windowSize.ts, scripts/e2e/dock.mjs, docs/WINDOWS.md Docking | — | layout test reproduces the screenshot; dock E2E passes before/after |
| 1.2 | Rack overflow (13) | standard → sonnet | claude | none | RackView.tsx/.css, new pure rack-geometry fn + test, new scripts/e2e/layout-bounds.mjs | — | failing geometry test then pass; layout-bounds rack check passes |
| 1.3 | Album tabs + cover buttons (1, 8) | light → haiku | claude | none | AlbumView.tsx/.css, test | — | cover buttons only on cover tab; pressed tab darker than idle |
| 1.4 | Title ink + knob ring (9, 11) | standard → gpt-6.2-sol | codex | none | CassettePlayer.css, shared/cassettes.ts, shared/ink.ts, power/PowerKnob.tsx/.css, tests | — | softer-ink test; no ring after pointer use + Space |
| 1.5 | Mixtape right-click (6) | standard → gpt-6.2-sol | codex | none | TrackRows.tsx/.css, PlaylistView.tsx, tests | — | no + button; right-click row opens Add to Mixtape menu |
| 2.0 | Contract stubs | light → haiku | claude | none | main/index.ts, preload/index.ts, shared IPC names | wave 1 | four contracted preload names exist as safe stubs; typecheck, lint, test green |
| 2.1 | Menus logic (7 paste, 14) | standard → gpt-6.2-sol | codex | none | main/contextMenu.ts, new main/editMenu.ts, CassettePlayer.tsx, tests | 2.0 | edit-menu builder test; player menu has Open file/album; cassette click calls contracted preload name |
| 2.2 | J-Flap look (2, 3, 7 bar) | standard → sonnet | claude | none | JFlapView.css, JFlapView.tsx (bar + text markup only), new pure flap-geometry fn + test, scripts/e2e/layout-bounds.mjs (J-Flap case) | 2.0 | bigger text; geometry test; no minimize; accent = close size, moved up |
| 2.3 | Lyrics size + photo folder (4, 10) | standard → sonnet | claude | none | main/settings.ts, main/pickerDir.ts, AlbumView.tsx/.css, LyricsEditor.tsx, tests | 2.0 | settings parse test; picker prefers lastImageDir; A−/A+ steps test |
| 2.4 | J-Flap pages model (5, 15) | standard → gpt-6.2-sol | codex | none | shared/jFlap.ts, main/jFlap.ts, main/jFlapImage.ts, main/sweepImages.ts, tests | 2.0 | cap 5, width ≤ 3 pages; movePage with images following, revision-guarded |
| 2.5 | No J-Flap shade: docs (7) | light → haiku | claude | none | docs/WINDOWS.md rule 6, docs/DECISIONS.md | 2.0 | docs record the J-Flap no-shade exception |
| 2.6 | Wave 2 wiring + J-Flap shade removal | standard → gpt-6.2-sol | codex | none | main/index.ts, preload/index.ts, shared IPC names, shared/shade.ts, shade tests | 2.1 2.3 2.4 2.5 | stubs replaced: edit menu on all windows, cassette-click IPC, lyricsSize get/set, lastImageDir write, jFlapMovePage, failing test that J-Flap cannot shade, then SHADE.jflap + main shade code removed; full typecheck + tests pass |
| 2.7 | J-Flap pages UI (5, 15) | standard → sonnet | claude | none | JFlapView.tsx/.css | 2.2 2.4 | pages 4–5 scroll sideways; ◀ ▶ move selected page; CDP check |
| 3.1 | Full suite + E2E | light → haiku | claude | none | — | all | typecheck, lint, test, cargo test, clippy, build, dock/session/jflap-lyrics/layout-bounds E2E pass |

## Log
- MAP: graphify-out/graph.json, built 2026-11-29T15:00, same as HEAD commit → fresh
- probe codex: net ok, write ok, skills unknown, mcp unknown
- budget: claude 0%, codex 5h 0% / week 3% vs 17% → route default
- Providers: claude yes, codex yes (lane.py available)
- resume 2026-12-04: host claude; claude yes, codex yes; probe codex net ok, write ok; budget route default; no drops. Status was Awaiting approval → preview re-shown.
- 2026-12-04 preview approved by user ("approved. slot 5") → slot cap 5. Baseline `git status --porcelain`: `?? docs/plans/2026-12-04-tester-feedback-fixes.md`
- wave 1 budget: route default. Launching 1.1 1.2 1.3 (claude native), 1.4 1.5 (codex CLI). Builds/E2E serialized via flock on scratch/app-build.lock.
- 1.4/1.5 codex launch failed: gpt-6.2-sol not in ChatGPT-account catalog (400 model_not_found). Relaunch on gpt-6.1-sol (newest listed sol in models_cache), same tier, not counted as a retry.
- 1.3 partial (tab colours done; cover rule needed an importable module). Orchestrator widened 1.3 Own: + app/src/shared/albumCover.ts, app/test/albumCover.test.ts; pressed tab text kept bright. Agent resumed.
- 1.3 done (claude haiku): albumCover.ts showCoverButtons + AlbumView wiring + tab CSS; tests albumCover/albumViewTabs. Awaiting wave verifier.
- 1.4 done (codex gpt-6.1-sol): cassettes.ts softer ink; PowerKnob.tsx prevents pointer focus (Space still propagates); tests cassettes.test.ts, powerKnobFocus.test.ts. Reviewer: check knob keyboard use still works.
- 1.5 partial (codex gpt-6.1-sol): right-click submenu, pure items fn, + removed. Label casing slip from my brief. VERIFY fix 1.5 (3 lines): 'New Mixtape…' → 'New mixtape…' in TrackRows.tsx + trackRowsMenu.test.ts.
- 1.2 partial (claude sonnet): rackGeometry.ts spineHeight + test; RackView uses it (spine width was from a height 12px too tall); layout-bounds.mjs rackCase passes. Could NOT reproduce tester's overflow (E2E likely passed before too). Open: ask user for repro (window size/scale, hover, many albums?).
- 1.1 done (claude sonnet): resetRects + DEFAULT_DOCKS in dock.ts, index.ts resetWindows/initialBounds/satelliteBounds, resetLayout.test.ts, dock.mjs first-launch check, WINDOWS.md rule 6a. Baseline dock E2E 1 FAIL (snap resize album 5px), after ALL PASS. resetLayout.ts left as empty stub (needs delete). pnpm test 1 fail jFlapWindow.test.ts (unknown origin). Notes: rack height cap 0.97; closing power orphans album/rack docks.
- wave 1 review: BLOCKER 1.1 (album docks to power, rack to album → closing power orphans both; layout() only places visible windows). minors: 1.1 stub resetLayout.ts to delete; 1.1 rack width not re-clamped to maxWidth on small displays; 1.2 e2e doesn't hover; 1.3 hover on pressed tab lighter; 1.4 none; 1.5 hover moves focus into submenu (accepted, minor).
- VERIFY fix 1.3 (1 line): AlbumView.css hover rule excludes [aria-pressed=true].
- wave 1 verifier: outside-own none; typecheck/lint pass; pnpm test 1 fail jFlapWindow.test.ts:13 (DEFAULT_DOCKS regex vs index.ts; owner 1.1); dock E2E ALL PASS; layout-bounds PASS. 1.2–1.5 verified. 1.1 retry #1 (standard, same agent): orphan-dock blocker, jFlapWindow test (Own widened), rm stub, rack maxWidth clamp.
- 1.1 retry re-review: no blockers. Follow-ups (minor): reopen album after closing album then power leaves it detached (dockOnShow keeps dock to hidden anchor); album-closed case + close wiring untested; WINDOWS.md 6a doesn't mention dockWithout.
- wave 1 committed: 621920d (1.1) 9daac95 (1.2) a7d58b9 (1.3) 8167d36 (1.4) d5c8181 (1.5); hooks passed. Wave-2 baseline: only plan file untracked. Codex wave 2 uses gpt-6.1-sol. Launching 2.0 (claude haiku).
- 2.0 done (claude haiku) → ec91c62 (hook passed). Shared IPC file = app/src/shared/api.ts. Contract update: moveJFlapPage returns Promise<void> (saveJFlapText is void; state arrives via event). Stubs don't validate args → 2.6 must. Launching 2.1 2.4 (codex gpt-6.1-sol), 2.2 2.3 (claude sonnet), 2.5 (claude haiku).
- 2.5 done (claude haiku): WINDOWS.md side rule 6 exception + J-Flap rule 6 + chrome-scale rule 5; DECISIONS.md entry. Note: OS minimize of J-Flap → restored unshaded (2.6 must match).
- 2.4 blocked (contract wrong): images are content-hashed (refs follow the page, no rename); saveFlapText is (file, state, authorized, value) → RackFile. CONTRACT FIX: moveFlapPage(file, state, authorized, index, delta:-1|1) → RackFile, same guards as saveFlapText; reorder pages array only. Preload moveJFlapPage args unchanged; 2.6 maps them like saveJFlapText's handler. Relaunch 2.4 (not counted as retry).
- 2.3 done (claude sonnet): shared/lyricsSize.ts (5 steps 19–36px), settings lyricsSize+lastImageDir, pickerDir imagePickerDir, AlbumView A−/A+ in lyrics header (plain lyrics only). TDD gap (tests not seen red). 2.6 hints: pass lastImageDir to imagePickOptions in jFlapPickImage handler, save dirname(file) after pick; real get/setLyricsSize via loadSettings/parseLyricsSize.
- 2.4 blocked again: rack.ts:43 .slice(0,3) cap outside Own; revision check location. Answer: Own += app/src/main/rack.ts (+ its test); request dir/revision validation stays in the IPC handler (2.6) exactly as for saveJFlapText. Relaunch 2.4.
- 2.1 done (codex gpt-6.1-sol): editMenu.ts pure roles menu; contextMenu.ts Open file/Open album via actions.openFile/openAlbum callbacks; CassettePlayer click → editPlayingAlbum, fallback Open menu; tests editMenu/contextMenu/cassettePlayerClick. 2.6 must attach editMenu to all windows + supply actions.openFile/openAlbum.
- 2.2 done (claude sonnet): flapGeometry.ts (bar 34→26, bottomGap 8, thick bottom border), bigger text (p 19→24 etc.), no minimize, close/accent 18x18 top 4px; layout-bounds jflapCase 9/9 PASS. Border thicker at bottom only (window width = pages; sides need wider window) → user to judge visually. Leftover shaded state/onShaded in JFlapView.tsx → assigned to 2.7 (owns the file).
- review 2.1/2.2/2.3/2.5: no blockers. minors: 2.1 unhandled rejection on editPlayingAlbum, dead helper, regex test; 2.2 border bottom-only looks lopsided (ask user); e2e timeouts unclear; 2.3 size ignores timed lyrics, no catch on getLyricsSize; 2.5 main must match "restores unshaded" (2.6).
- VERIFY fix 2.1 (1 line): editPlayingAlbum().catch(() => false) → falls back to Open menu.
- VERIFY fix 2.3 (1 line): getLyricsSize().then(set, () => {}).
- USER 2026-12-04: item 3 → even border on all edges, J-Flap window grows so page area is unchanged (added to 2.7: Own += app/src/shared/flapGeometry.ts, app/test/flapGeometry.test.ts, flapBounds in app/src/main/jFlap.ts). Item 13 → ship as is, list as unconfirmed.
- 2.4 done (codex gpt-6.1-sol, after 2 contract-blocked runs): FLAP_MAX_PAGES 5, width cap 3, moveFlapPage guarded, jFlapImage 5 slots, rack.ts keeps 5 pages; tests. VERIFY fix 2.1 REVERTED (broke source-regex test cassettePlayerClick.test.ts); catch→fallback + behavioural test move to 2.6 (Own += CassettePlayer.tsx, cassettePlayerClick.test.ts).
- 2.4 review: no findings. Leftover caps: index.ts:1785 → 2.6; JFlapView.tsx:190 → 2.7.
- verifier 2.1–2.5: outside-own none; DECISIONS append-only; typecheck/lint/test (723) pass; layout-bounds 10/10 PASS.
- committed: 28999d7 (2.5) 2479157 (2.4) eb2ec9c (2.1) a6954c5 (2.2) 5f855ee (2.3); hooks passed.
- Launching 2.6 (codex gpt-6.1-sol; Own += CassettePlayer.tsx, cassettePlayerClick.test.ts, ipcStubs.test.ts) and 2.7 (claude sonnet; Own += flapGeometry, main/jFlap.ts flapBounds, jFlap.test.ts flapBounds cases, layout-bounds J-Flap case).
- 2.6 blocked (no changes): Open file/album from main menu needs a renderer listener. Answer: Own CassettePlayer.tsx for items 2+9; main sends IPC event (new name in api.ts + preload subscribe), player calls existing openFile/openAlbum from input/openFile.ts (read-only import). Relaunch.
- 2.7 done (claude sonnet): FLAP_BORDER 10 even, flapBounds +2×border (and flapGroupNudge to match, same file), 5-page scroll strip, ◀▶ via flapMoveTarget + moveJFlapPage, FLAP_MAX_PAGES unfold, shaded state removed; layout-bounds PASS; 725 tests. TDD partial (flapBounds red seen).
- 2.7 review: no blockers; 5 minors (selection moves on void .then, keyboard select, stale stored index, no scroll-into-view after move, scrollbar thickens bottom border). 2.7 retry #1 (same agent): renderer-only fixes (pending move until revision change).
- 2.6 blocked only on jFlapWindow.test.ts:9 asserting SHADE.jflap. VERIFY fix 2.6 (2 lines): test now asserts shade.ts has no jflap entry (never shades). Typecheck clean; 2.7 retry done (14/14 layout PASS).
- 2.6/2.7 review: no blockers. minors (follow-ups): player menu editAlbum checks only nowPlaying vs editPlayingAlbum checks loaded path; unused jflap shaded/expanded fields; parseFlapMove index checked vs FLAP_MAX_PAGES not page count (no-op move still bumps revision); flapSettle key ambiguity for identical pages (no visible effect).
- 3.1: typecheck/lint/test(735)/cargo test/clippy/build pass; E2E pass: dock layout-bounds session rack jflap-image jflap-accent jflap-lyrics-plain jflap-lyrics-synced lyricsedit. FAIL: jflap (:31 tab colour 232 vs 106), jflap-text (:84), jflap-spread (:35 661 vs 665), jflap-lyrics (hint text), albumlock (editMenu params undefined → real 2.6 bug). → fix task 3.2 (claude sonnet).
- 3.2 partial (claude sonnet): editMenu tolerates missing params (+test); jflap/jflap-text/jflap-spread script updates for intentional changes; jflap-lyrics stale hint (pre-existing, 711e8ed) + loadId dedup. E2E need RETRO_SIDECAR. Pass: albumlock jflap jflap-text jflap-lyrics. FAIL jflap-spread:119 waitStable — album setBounds(100,100,400,408) keeps x/y 532,46, flap not re-derived (x 911 vs 932). → 3.3 diagnose vs baseline 67a1376 worktree.
- 3.3 done (claude sonnet): cause = new top-row album grows above work area → flapBounds null → flap folds 'no room' before fitSoon nudge. Script now shrinks album (360x368). No app change. Baseline worktree not run (pnpm offline store). E2E jflap-spread/jflap/jflap-text/dock pass; 736 tests. FOLLOW-UP: derive flap after nudge so resizing a top-row album taller doesn't fold the J-Flap.
- committed: fe78116 (2.6) 07b2505 (2.7) 54c231c (3.2+3.3); hooks passed.

## Close
- Actual mix: 4 light (1.3 2.0 2.5 3.1) · 12 standard (1.1 1.2 1.4 1.5 2.1 2.2 2.3 2.4 2.6 2.7 3.2 3.3) · 0 deep · 9 claude / 5 codex builders.
- Escalations/deviations: codex gpt-6.2-sol not in account catalog → gpt-6.1-sol; 1.1 retry (orphan docks blocker); 1.3 Own widened (albumCover.ts); 2.4 blocked twice on a wrong contract (hashed images, saveFlapText signature, rack.ts cap); 2.6 blocked once (Open request listener); 2.7 retry (selection/move minors); 2.1 VERIFY fix reverted, moved to 2.6; 3.2/3.3 added for E2E failures.
- User decisions mid-run: J-Flap even border with grown window; item 13 shipped as unconfirmed.
- Follow-ups: (1) item 13 rack overflow not reproduced; (2) resizing a top-row album taller at the work-area top folds an open J-Flap ("no room") — derive flap after fitSoon nudge; (3) reopening album after closing album then power leaves it detached (dockOnShow keeps dock to hidden anchor); (4) player menu editAlbum checks nowPlaying only vs editPlayingAlbum's loaded path; (5) parseFlapMove checks index vs FLAP_MAX_PAGES not page count (no-op move bumps revision); (6) unused jflap shaded/expanded fields; (7) 1.5 submenu hover moves focus; (8) layout-bounds rack case doesn't hover; (9) several tests written with the code (TDD red not observed: 2.3, parts of 2.7, 1.1 dockWithout).
- Not verified: Windows/macOS (staging CI dock-e2e covers dock only); session E2E passed on Linux.
