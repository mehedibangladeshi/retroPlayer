# Plan: New fixes Dec 11 2026 (14 items)
Status: Complete
Host: claude · Planner: claude · Providers: claude+codex
Allowed providers: claude+codex

## Goal / Done when / Non-goals
Goal: implement the 14 items in ~/Documents/new_fixes_Dec_11_2026.txt, filling gaps. Item 14 has a reference image (16 real cassette labels; the red/pink bars are where title text goes).

Note (verbatim):
1. j-flaps border: make it 1/3 of current size.
2. Bring J-flap on top when opened.
3. J-flap description tab (Edit/view): same text and button size on both pages; all elements of both pages 1 size bigger than the current view page. User option to adjust text size. Word limit 1200. Scrollable.
4. Synced lyrics: text size adjuster not working. Increase all elements (buttons, texts) inside the Album art window 1 size.
5. Left click on main player's cassette: submenu with "Change Cassette face...", "Edit Album...", import album, import single.
6. J-Flap arrows: a bit bigger and brighter.
7. Rack cassettes still flow out of the border. Reproduce and fix.
8. Track list title multiline; remove 'year'.
9. Don't show year on Album/cassette spine.
10. Right click copy/cut/paste inside J-flap text box.
11. Cassette rack search: search icon right of the rack window title; click opens a search bar replacing the title; filter albums/artists by text.
12. Player reset button in the right-click menu: clears cassette and playlist.
13. Hovering the J-flap button or lyric button must not show the change-cover option or the dot. Reproduce, then fix.
14. Title text goes to the red marked places; if it does not fit, shrink a bit and use two lines. [image ref]

## Open questions
- [x] Q1 J-Flap: shared size scale on Edit+View (1 step above today's View), A-/A+ global setting, 1200 chars description, title 60.
- [x] Q2 Album window: enlarge tabs/buttons/lyrics 1 step; fix synced lyrics ignoring size.
- [x] Q3 Cassette left click: popup menu (Change face, Edit Album, Import album, Import single).
- [x] Q4 Year removed from playlist heading (multiline) and auto spine text incl. saved spines; custom text kept.
- [x] Q5 Rack search: icon right of title, replaces title, live filter; Esc, x, or click outside closes and restores list (user amendment).
- [x] Q6 Reset: new additive `unload` engine command (protocol.md/rs/ts), clears session.
- [x] Q7 Item 13: dot = cover buttons; scope hover to cover area.
- [x] Q8 Item 14: per-design title box for 16 custom designs; basic keep global box; shrink + 2 lines.
- [x] Q9 Items 7, 10: reproduce over CDP, failing test first.
(Q1-Q4, Q6-Q9 accepted by the user's "next"; confirm in lock.)

## Contracts
- New IPC for J-Flap text size and `unload` command follow existing patterns (lyricsSize in settings.ts / shared/lyricsSize.ts; protocol triple-sync).
- Each wave: one owner per file. index.ts: 1.1 (wave 1), 2.1 (wave 2), 4.1 (wave 4). CassettePlayer.tsx: 4.1 then 4.2. RackView.tsx/css: 1.3 then 2.2. JFlapView.tsx/css: 1.1 then 2.1.
- Item 14 title boxes: new per-design map beside LABEL_COLOURS in shared/cassettes.ts, produced from analyst task 3.2.

### Item 14 title boxes (from 3.2; design px in the 767x616 composition, +/-3 px; conf H/M)
low-fry-cassette 232,153,352,23 H · geq 214,120,353,23 H · red-tape 286,128,208,45 H (two lines fit) · audio-star 211,161,352,23 H (mid-tone, check contrast) · audio-master 221,127,352,23 H · junkman 214,141,352,23 H · audio-king 259,166,352,22 H · red-velvet 184,311,352,23 H (bottom, LIGHT ink) · hero 149,306,273,32 H (bottom) · nagasaki-j 174,183,365,27 M (light ink) · hissmate 226,131,348,23 M · blue-bolt 202,133,352,23 M · sound-machine 169,188,285,23 M · audio-red 214,135,353,23 H · tape-to-tape 177,150,352,22 M · analogic 206,148,338,15 H (thin: needs min font + wrap)
Notes: repo art has no pink bar (markup is only in the jpeg); ink should use per-box mean colour not LABEL_COLOURS; hard-code a TITLE_BOX table; draw each box over the art once to verify. Basic designs keep the global LABEL.title box.

## Waves
Wave 1: 1.1 J-Flap items 1,3,6 · 1.2 Album window items 4,13 · 1.3 Rack overflow item 7
Wave 2: 2.1 J-Flap front + right-click items 2,10 · 2.2 Rack search + spine year items 11,9 · 2.3 Playlist item 8
Wave 3: 3.1 engine unload · 3.2 label-to-design analysis for item 14
Wave 4: 4.1 cassette click menu + Reset items 5,12
Wave 5: 5.1 per-design cassette title boxes item 14

## Log
- Map: graphify — `graphify query "<q>"`, `graphify path "A" "B"`, `graphify explain "X"` (possibly stale)
- Providers: claude+codex available (lane.py available)
- Baseline git status: `?? docs/plans/2026-12-11-new-fixes-dec-11.md` (tree otherwise clean, branch dev)
- Budget: default route (claude ok, codex ok); codex probe net/write ok
- Plan approved by user; slots 3
- W1 done+verified (745 pass), reviewed no blockers. W2: 2.1,2.2 done; 2.3 partial -> fixer 2.4 done (754 pass). 3.1 done, 3.2 done. 4.1 + reviewer(W2,3.1) launched.
- 2.3 brief path error (my fault) -> re-ran same tier, not counted as a retry.
- W4 4.1 done; W5 5.1 done; 2.5, 6.1, 7.1 fix rounds done. Final: 772 JS tests, cargo+clippy green, e2e (final-ui-check, player-menu, cassette-title, rack-overflow, jflap-paste, dock, layout-bounds, session) pass. Mix: 1 light, 14 task runs standard, 0 deep; no escalations. 7.1 found a pre-existing startup-restore race (pendingMixtape cleared by a restore playlist event), fixed. Known: session.mjs album scenario has a rare test-side read flake (line 130).
- 2026-12-11: dock-e2e red on 8669f7c (linux 'first launch default layout', macos 'reset: all five windows visible' + TypeError .items); rerun --failed started; diagnose task 8.1 launched. User pre-approved commit/PR/promote/release; after green: refresh v0.7.1-beta assets without version bump.
