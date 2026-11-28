# Plan: J-Flap feature — mockups + tickets
Status: Complete
Host: claude · Planner: claude · Providers: claude+codex
Allowed providers: claude+codex
## Goal / Done when / Non-goals
Goal: design the J-Flap (a foldable insert booklet that flips open to the right of the album art, max 3 pages, each page an image or title+description, bordered with album-art colour) and write tickets for it with `/to-tickets` under `.scratch/`.
Done when: HTML/CSS mockups approved via `/impeccable`; tickets in `.scratch/j-flap/issues/`.
Non-goals: implementing the feature; Lyrics and Cassette box buttons beyond placing them; image assets (all visuals drawn in code).
## Open questions
Scout facts: AlbumView (#album) is a separate 937x937 side window; its 3 tabs are baked into album-buttons.png and not wired (display only); side windows need satellites + SHADE + DEFAULT_DOCKS + dragRegions test entries; rack spines have only an edit button (no clear icon); per-album data lives in rack.json `AlbumCustom` keyed by album dir; no crop/zoom UI and no cover colour extraction exist.
- [x] Q1 docked side window `#jflap`, hinged rotateY flip from album's right edge
- [x] Q2 close: J-FLAP tab toggle, fold-back handle on hinge, Esc, window close; mockup shows the handle
- [x] Q3 `AlbumCustom.jflap` in rack.json, images in userData/jflap/, solid dominant-accent border from cover
- [x] Q4 (user changed) CASSETTE BOX tab = current album-art view; J-FLAP tab = flap; LYRIC tab = current track's lyrics when present in track metadata. All three tabs wired.
- [x] Q5 one square page at a time, flip between pages, arrow to blank next page (max 3), blank page not saved until content, creation order
- [x] Q6 inline edit (crop editor / text fields), clear with inline confirm, later pages close up
- [x] Q7 title 60 / description 600 chars, jpg/png/webp ≤50 MB → 1:1 JPEG ≤1000 px
- [x] Q8 HTML/CSS mockups in .scratch/j-flap/mockups/ via /impeccable; tickets only after mockup approval
- Assumption to confirm: LYRIC view replaces the cover area inside the Album window (scrollable text, "No lyrics" empty state); engine must read lyrics tags (protocol change).
## Contracts
MAP: graphify — `graphify query "<q>"`, `graphify path "A" "B"`, `graphify explain "X"` (possibly stale)
Mockup contract (all three mockup files): design size 937x937 album window, flap panel same size, docked right. Dark chrome tokens from scout: #1b2a33, #2c2f38, #e8e8ec, #a8a8a0; flap paper #e0e0e0-ish; border accent = CSS var `--accent` (demo pink #e0709a). Edit/clear = round icon buttons like `.rk-edit` (rgba(20,16,12,.7), #f1e3c8, 1px rgba(255,255,255,.5), pencil icon, hidden until hover/focus). Fonts: Liberation Sans fallback sans-serif. No images/assets: everything CSS/inline SVG; placeholder "photos" are CSS gradients. Each file self-contained (inline CSS+JS), no network.
## Waves
Wave 1 (mockups, parallel, claude, skill /impeccable):
- 1.1 `.scratch/j-flap/mockups/01-shell.html`: album window + 3 tabs, J-FLAP tab toggles hinged rotateY flip open to the right, fold-back handle on hinge, Esc closes, empty page with two big add buttons.
- 1.2 `.scratch/j-flap/mockups/02-pages.html`: image page, text page, edit + clear icons with inline clear confirm, subtle right arrow, blank next page with add buttons, page-turn flip, 3-page state (no arrow past 3).
- 1.3 `.scratch/j-flap/mockups/03-editors-lyrics.html`: image crop editor (square viewport, drag, wheel/slider zoom, save/cancel), text editor (title 60 / description 600 counters), LYRIC view replacing the cover (scrollable, "No lyrics" empty state), CASSETTE BOX tab returns to art.
Wave 2 (after user approves mockups): 2.1 analyst drafts ticket breakdown; orchestrator quizzes user; 2.2 writer publishes `.scratch/j-flap/issues/NN-slug.md` per to-tickets template.
## Log
- Reference image: ~/Downloads/reff/jflap reff.png (album art window with CASSETTE BOX / J-FLAP / LYRIC buttons; pink-bordered 4-panel strip unfolding right with text, photos and "add" tiles).
- Lock confirmed, preview approved (2026-11-28). Baseline git status: `?? assets/ui/custom tape collection/`, `?? docs/plans/2026-11-28-j-flap-tickets.md`. Budget: claude unknown, codex ok; route default; slots 3.
- Wave 1 launched: 1.1, 1.2, 1.3 standard→sonnet claude (agent IDs below).
- Wave 1 built: 1.1 partial-but-ok (01-shell), 1.2 done, 1.3 done; none were browser-rendered by builders.
- Verifier (haiku): no changes outside Own; no external loads; console errors: 02-pages.html SyntaxError line 141 (FAIL); 01 and 03 clean.
- Retry 1.2 sent to same agent (standard->standard) with the exact error; allowed node --check + headless chrome screenshot.
- Note: 03 renders a 520px window with 104x30 tabs vs 937-scaled in 01/02 (consistency to fix after user feedback).
- Retry 1.2 done: stray `]` removed; node --check ok; first render shows image page + accent border + dots. Hover/clear/flip not exercised by any agent. Waiting for user feedback on mockups (wave 2 gated).
- SCOPE CHANGE (user feedback on wave 1 mockups): (1) flap shows all 3 pages at once, folding open left to right (accordion strip, like reference); (2) keep design language close to Album art UI; (3) tabs CASSETTE BOX / J-FLAP / LYRIC converted from PNG to code, Montserrat (assets/font/Montserrat), text colour = Play button's font colour, must be clearly visible; (4) one COMPLETE integrated mockup; (5) LYRIC replaces cover art: synced lyrics when available, else scrollable; (6) deliver at least 3 design options to choose from. Wave 1 files are superseded (kept as history). Awaiting scout facts + delta preview approval.
- Scout facts (redesign): album art assets in assets/ui/album (3 PNG 1874px @2x; window 937). Palette: panel #2F3138, plate #373A41 + 1px #505158 border, radius ~6, shadow blur4 y2; title buttons #43464F; hairlines #696969 / #CDCDCD (glass bezel r8); cover sits flush, no coloured frame. Tab labels baked in PNG, dim grey ~#6A6B75. Play label is baked in assets/ui/png/body-bottom.png, colour ~#6A6A6B (same dim grey). Montserrat: static weights in assets/font/Montserrat/static; app already uses the variable font via `@assets/...?url` + inline @font-face. Engine has NO lyrics support (album.rs:123 reads StandardTag; Lyrics/SYLT unverified, LRC likely inside USLT/LYRICS text).
- CONFLICT to settle: Play-button grey (~#6A6A6B) on plate (#373A41) is low contrast, which is why current tabs look invisible. Asked user.
## Wave A (redesign, replaces wave 1): A1 "Graphite Strip", A2 "Liner Notes", A3 "Glass Film": each ONE complete integrated mockup in .scratch/j-flap/mockups/v2/option-{a,b,c}-*.html. Own: its file only.
- Delta approved by user ("go with your recommendation", incl. tab colour rule: resting #6A6A6B on darker inset plate, bright lit state). Wave A launched: A1/A2/A3 standard->sonnet claude. Common brief in scratchpad jflap-v2-common.brief. Baseline unchanged + .scratch/j-flap/.
- Wave A built+verified: A/B/C no console errors across 27 state shots, no external loads, Montserrat resolves; only note: C empty-state ghost labels (PAGE 2/3) low contrast. Interactions (drag/wheel/hover/clear/live fold animation) untested by any agent. Awaiting user pick/feedback; wave B = refine chosen option, then 2.1 ticket breakdown quiz, 2.2 write tickets.
- USER PICKED OPTION A with corrections (2026-11-29): (1) all J-Flap pages square; (2) title and description both optional, both empty = page removed, one present = show only that; (3) accent colours generated from the cover art + curated presets + user can change (per album); (4) flap window width is DYNAMIC: shows only the filled pages (+ a right arrow on the last page to reveal the blank add/edit page when <3 filled, mirroring the left close arrow), docked to the album window; (5) update Option A for final confirmation; (6) afterwards "let codex do most of the work" (tickets and implementation routed to codex where possible).
- Interpretations to confirm: "pages/tabs square" = flap pages (album tab plates unchanged); add/edit page appears as an extra square page after the filled ones; with 3 filled no arrow.
- Delta approved ("go"). Wave B: B1 (resume Option A builder, claude standard) -> B2 verify w/ CDP interactions -> user confirm -> 2.1/2.2 on codex.
- B1 done (option-a-final.html). B2 (CDP interaction verification, sonnet): all 10 checks PASS, no console errors. Findings: resting tab contrast 2.98:1 (#6A6A6B on #1F2126); CASSETTE BOX + J-FLAP both lit when flap open (by design); palette popover covers right page text. Awaiting user final confirmation, then 2.1/2.2 on codex.
- User CONFIRMED option-a-final.html; tab contrast decision: keep Play grey, active tab bright (as built). Wave 2: 2.1 analyst on codex (read-only), brief at scratchpad t21.brief.
- 2.1 done (codex gpt-6.1-sol, read-only): 12-ticket breakdown at scratchpad t21.md; presenting to user for approval (to-tickets step 4). 2.2 writes files after approval (codex light).
- User approved breakdown + recommendations (window scale-down, rack-only, album close/hide/shade folds flap, keep bounded source image, teal fallback). 2.2 launched on codex light (luna) workspace-write.
- 2.2 done (codex luna), verifier (haiku) PASS on all 6 checks. Actual mix: 4 standard-claude builders/verifiers (mockups, B1, B2 + wave A x3), light haiku verifiers x3, 1 standard codex analyst, 1 light codex writer. Escalations: 1.2 retry once (syntax error), two scope changes (redesign, option A corrections). Nothing committed.
