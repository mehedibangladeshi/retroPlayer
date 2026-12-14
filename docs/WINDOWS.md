# Window behaviour

These are the rules every app window follows. Read this file before you add a window or change any window code
(`app/src/main/index.ts`, `dock.ts`, `shade.ts`, `windowSize.ts`, `platform.ts`, or a view's drag region). A new
window must follow every rule here. A fix or change must not break any rule. To change a rule, ask the user first,
then update this file and add an entry to `docs/DECISIONS.md` in the same commit.

Terms: the **player** is the main window. A **side window** (called a satellite in code) is any other window, today the
playlist (`playlist`), the album art (`album`), the cassette rack (`rack`), the power deck (`power`) and the J-Flap (`jflap`, URL `#jflap`). Each window's id in the dock graph is its hash, and the player is `player`.

The J-Flap is a dependent side window with the approved exceptions in **J-Flap window** below. Those exceptions
override only the named rules; all other window and OS safeguards still apply.

## Every window

1. Frameless and transparent (`frame: false`, `transparent: true`, `backgroundColor: '#00000000'`). The view draws
   its own chrome from our artwork and clips itself to the artwork's corner radius. No native controls or OS-specific styling.
2. Never full screen or maximized: `maximizable: false`, `fullscreenable: false`, and `on('maximize', () => w.unmaximize())`,
   because Linux ignores `maximizable: false`.
3. Double-click does nothing on any window.
4. Secure renderer: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, the shared preload
   (`../preload/index.cjs`), `setWindowOpenHandler` denies, and `will-navigate` is blocked except for the dev URL.
5. It holds no authoritative state. It renders engine events. Main forwards every engine event to each live window, and it
   resends the state on `did-finish-load`. Main accepts IPC only from the app's own windows (`fromAppWindow`).
   Engine commands are accepted only from windows that need them (today the player and the playlist).
6. Created with `show: false`, then shown on `ready-to-show`.
7. Content size equals window size (`useContentSize: true`). The view scales its fixed design composition to the
   window, so its artwork coordinates stay in design px. A free window (rule 8) scales by its tighter side and grows the
   composition to fill the rest (`stretchFit`): its art layers are drawn nine-slice (`nineSlice`, borders in `SLICE` in
   `layout.ts`) so the corners keep the title, buttons, lamps and grip, and only plain frame stretches. Text may keep a
   fixed screen size instead: the playlist divides `PLAYLIST.TEXT_PX` by its scale (`textMetrics` in `playlistText.ts`). Side-window chrome is the exception: it is drawn at a fixed scale (see Chrome scale).
   J-Flap page composition follows J-Flap window rule 3 instead of fixed-window composition scaling.
8. Except for the self-resizing J-Flap (J-Flap window rule 3), user-resizable within limits that depend on the display the window is on. With `H` the work-area height of that
   display: the height stays within `minHeight = 200` (flat, so small screens work) and
   `maxHeight = max(200, min(round(0.90·H), 2 × the window's design height))`, and the width within the widths its
   design aspect gives at those heights (`displayLimits` in `windowSize.ts`, passed as the window's min and max size). Every ordinary window's minimum height is the same 200, so docked windows can always line up with the player; the playlist and the rack take only their minimum widths from `app/src/shared/freeMin.ts` (220 and 330 DIP).
   With no saved bounds, or saved bounds that no longer fit the display's work area (`fitsWorkArea`), a window opens
   at `initialHeight` (about 60% of `H`, never above its design height, aspect kept). The default player height (`defaultPlayerHeight`) fits the default five-window group in 75% of the primary work area.
   Limits are re-applied on display metrics changes, display added or removed, and when a window's move ends on another
   display. A window now out of range is clamped (`clampToLimits`, aspect kept) and stays docked. A shaded window is not
   resized; its limits apply when it is unshaded. The numbers and sources are in `docs/DECISIONS.md`. The player, album and power deck keep their design
   aspect (`setAspectRatio`). An X11 window manager (KWin) does not enforce the aspect on an edge resize, so when a user
   resize ends the window is brought back in proportion (`proportional`): the dimension the user changed most leads,
   and the edge the user moved stays put. The playlist and the cassette rack are **free** (`free: true` in
   `satellites`): their width and height change independently, with no aspect lock and no proportion fix.

## Side windows

1. Added to the `satellites` list in `app/src/main/index.ts` with its `hash`, `title`, `aspect`, `free`, size limits
   (`...displayLimits(...)`, rule 8 above) and settings `key`. Everything below then comes from the shared satellite code. Do not write per-window copies of it.
2. Opens at launch with the player (after the player is shown, so it can dock), unless the user hid it.
   The J-Flap starts folded, as specified in J-Flap window rule 2.
3. No taskbar or Dock entry of its own: the app has one icon, and activating it (a taskbar or Dock click) brings every
   visible window forward. Side windows are `skipTaskbar: true`, and on Windows and Linux they are always children of the
   player (`parent: win`): Windows gives an owned window no taskbar button and raises it with its owner, and Linux
   taskbars fold a transient window into its main window (KWin ignores `skipTaskbar` for XWayland windows). macOS has
   one Dock icon per app anyway, and there only docked windows are children (a child window moves with its parent).
   Closing it only hides it, and quitting closes it for real. Its bounds are saved under its settings key, except for the derived J-Flap bounds (J-Flap window rule 2).
4. The J-Flap follows J-Flap window rules 3–5 instead. Every other side window is user-resizable on its own (`resizable: true`), keeping its design aspect ratio (`setAspectRatio`) unless it is free
   (rule 8 above). It opens at the player's height and its design shape the first time (`matchHeight`), then at its
   saved size. A shaded window's bar is drawn at the fixed chrome scale (see Chrome scale).
   Resizing the player never resizes it. Resizing one window leaves the others alone, unless the windows are locked
   (see Window lock). A docked window keeps its dock while it is resized: it is placed back 2 px from
   its anchor (a drag on its docked edge grows it the other way), and windows docked to it follow. A shaded
   window is not resizable.
5. Exactly one drag region: a childless strip in its top bar, to the left of minimize and close. Nothing else in the
   view sets `-webkit-app-region`, except the empty body of the album and power windows while the windows are locked
   (see Window lock). `app/test/dragRegions.test.ts` enforces this, so add the new view to that test.
6. Minimize does not minimize. It rolls the window up into its top bar (the window shade) and back. It needs a `SHADE`
   entry (design width and top-bar height) in `app/src/shared/shade.ts`. If the OS minimizes it anyway, main brings it back and shades it.
   Exception: the J-Flap has no minimize/shade control and never shades (J-Flap window rule 6, approved 2026-12-04). If the window manager minimizes the player
   with it (openbox minimizes a transient window's whole group), that is a minimize of the app, and restoring the player brings it back.
7. Minimizing the player hides the visible side windows, and restoring the player shows them again.
8. Closing the player saves every window's bounds, then closes them all.
9. Closing the J-Flap folds it; its visibility and menu exceptions are in J-Flap window rule 2.
   Closing any other side window only hides it. A right-click anywhere on the player opens a native menu, built only from the
   page's `context-menu` event on every OS (`app/src/main/contextMenu.ts`). Its Windows submenu lists every side window
   with a checkmark for visible, a separator, `Reset Windows`, `Fill Gaps` and, last, `Lock Windows` (see Window lock). Picking a window shows or hides it.
   Its Keyboard Shortcuts submenu lists every shortcut with its key, for display only (the windows handle the keys).
   Closed windows are saved (`hiddenWindows` in settings.json) and stay closed at the next launch until shown again.
   The cassette rack has its own native right-click menu (Sort: Recent / Sort: Custom, Remove from rack over a
   spine, and `Clear cassette rack…`, disabled when the rack is empty; it asks first and drops the saved progress,
   see `docs/ARCHITECTURE.md`, Rack history). The rack page asks for it over `rack:menu` with the spine under the pointer; main pops it on the rack window.
   On Windows and Linux, `system-context-menu` comes first on a right-click over a drag region. It is only
   `preventDefault()`ed to hide the OS window menu and never opens a menu: a menu popped from it closed about 5 ms
   later on Linux, and two back to back left none open on Windows.
10. The J-Flap folds on reset and does not join the default five-window layout.
    `Windows → Reset Windows` does what a first launch does: all four side windows are shown and unshaded,
    `hiddenWindows` is cleared, the player goes to its default size on its display, the side windows go to the player's
    height, `DEFAULT_DOCKS` applies, the group is nudged onto the work area, and the bounds are saved once every window is shown.

## Docking

1. Except for the album-dependent J-Flap (J-Flap window rule 4), any window docks to any side (left, right, top, bottom) of any other window. Docks form a tree rooted at the
   player: `Dock { to, side, ratio }`, where the ratio is the offset along the shared edge.
2. Windows docked to a window follow it, so everything docked to the player, directly or through a chain, moves
   with the player, live while it is dragged.
3. A window dropped within `SNAP_PX` (12 px) of another window's edge snaps to a 2 px gap from it (rule 10). Its start or end edge also aligns
   with that window's, whichever is closer, if that is within 12 px too (`snap`).
3a. Tiling: when a user resize ends, each edge it moved snaps to a parallel edge of another window within 12 px
   (`snapResize` in `dock.ts`), leaving the 2 px gap. A free window snaps each edge on its own. An aspect window snaps by the dimension the
   user changed most. This runs at resize end on every OS, because `will-resize` does not exist on Linux.
3b. `Windows → Fill Gaps` (`fillGaps`) is on demand, never automatic. Inside the bounding box of the player's visible
   group, each visible free window grows right, down, left, then up into empty space, until it stops at the 2 px gap from another window
   (a shaded bar counts) or the box edge, within its limits. Aspect windows never change.
4. The J-Flap never tears off; see J-Flap window rule 4. Dragging any other docked side window tears it off its dock, unless the windows are locked (see Window lock). Windows docked to it come along. Dropping the player near
   a loose window snaps the player to it and picks the window up.
5. A side window never ends up over the player. If it is saved over the player, it is docked back to its default side.
6. The J-Flap always has its explicit album-right attachment (J-Flap window rule 4), not an inferred dock.
   Other docks are not saved. They are rebuilt from the window positions (`inferDocks`) after every drop and at startup, so
   a layout survives a restart. A new window needs an entry in `DEFAULT_DOCKS` to set where it docks by default.
6a. Default layout (first launch and `Windows → Reset Windows`; `DEFAULT_DOCKS` and `resetRects` in `dock.ts`): bottom row power deck | player |
   playlist, docked edge to edge (2 px gaps). Top row: the album directly above the power deck (left edges aligned), the rack to its right, top-aligned
   with the album and ending at the playlist's right edge (its width is computed to fill; the height is kept just under the maximum so the rack's
   width limit allows it). Both rows are the same height. Existing users' saved layouts are untouched (`LAYOUT_VERSION` is not bumped).
   While the side windows are being shown (first launch, Reset Windows) `launchGate` (`launchGate.ts`) is open: no drag, resize or settle event reads a
   dock back from the half-built geometry, and when the last window is up the group is laid out once from its docks. (A window whose anchor is not shown
   yet sits at its start spot beside the playlist; a stray OS event then docked the album to the player, on top of the playlist.) A window that never
   shows releases the gate after 15 s.
7. A shaded window stays docked, and windows docked below it move up.
8. When a side window is shown, and after a user resize, the player's group is nudged onto the screen, unless
   that would push the player onto a loose window. A window manager ignores the nudge while the user still holds the
   window, so it is retried every 250 ms until the group fits (`fitSoon`).
9. Pure geometry lives in `app/src/main/dock.ts` and is unit-tested in `app/test/dock.test.ts`. Window code calls it.
   Do not put geometry in `index.ts`.
10. The album/J-Flap hinge is flush (0 DIP); it is the sole gap exception. Other attached windows are 2 px apart. `GAP = 2` in `dock.ts` is in DIP, so the gap is the same at any display scaling.
    Snap, place, layout, `snapResize` and `fillGaps` all leave exactly that gap, including at the corners where three
    windows meet. Dock inference accepts windows 0 to 3 px apart, so an older flush layout re-docks and gets the gap.
    The windows are transparent, so the desktop shows through the gap. A detached window has no gap rule.

## Chrome scale

Side-window chrome (the title bar, its title and icons, the frame and the border) is drawn at one fixed scale,
`CHROME_SCALE = 0.55` in `app/src/shared/chrome.ts`, so it keeps its size when the window is resized. Before, each view
drew its whole design composition, title bar included, inside one `scale(fit)` transform that followed the window size.
1. Album and power: the composition is split at design y = `barH`. The bar is drawn at `CHROME_SCALE` and nine-sliced to
   the window width. The body below scales with the window (`winW / designW`). The window keeps
   `w / (h − extraH) = designW / (designH − barH)`, with `extraH = barH · 0.55`. On macOS this is `setAspectRatio` with
   `extraSize`. On Windows and Linux a whole-window aspect lock is refreshed for each height, with a correction at resize
   end, so a long drag can jump slightly at the end.
2. Playlist and rack: their nine-slice frame art also holds the paper and cover edges, so the whole window is drawn at
   `CHROME_SCALE`, and resizing shows more or less area instead of enlarging the art. This is the owner's choice over
   misaligned frames or new art.
3. A shaded window's bar is `round(barH · 0.55)` tall at any size.
4. The player is unchanged, because its bezel is product art, not chrome.
5. J-Flap chrome keeps the fixed chrome scale (the J-Flap never shades, so there is no shaded bar). Only square page content scales down to fit
   (J-Flap window rule 3); page borders are part of that composition, not the shared docking gap.

Limitation: the power window's side and bottom border is baked into its body art, so it still scales. Only its title bar
is fixed. The "SUPER LX- RETRO" title is drawn as an `<img>` in the fixed bar.

## Window lock

"Lock Windows" is a checkbox, the last item of the player menu's Windows submenu. It is saved as `windowsLocked` in
`settings.json`, broadcast to every window over `window:locked` (read with `window:getLocked`), and read in the renderer
through `useLocked()`.
1. It can be turned on only when every visible window is attached in the player's group, or when it is already on.
   Turning it off is always allowed and changes no geometry.
2. At startup the saved lock is restored. If the restored layout is not one attached group, the lock is cleared and
   saved as false.
3. While locked, dragging any window moves every visible window in the group together. There is no tear-off, no snap and
   no change of docks, and the gaps stay at 2 px except the flush album/J-Flap hinge.
4. A single move report that jumps more than 200 px is ignored, unless the next report agrees or the position holds for
   50 ms. Openbox sends such bogus reports.
5. J-Flap size is derived after group resizing, not multiplied as an independent window (J-Flap window rule 5).
   While locked, resizing any other window resizes the whole group by one factor at resize end (`groupResize` in `dock.ts`).
   Every window's limits are respected. Fixed bars and gaps do not scale, matched heights stay matched, and the group's
   top-left corner stays put.
6. The J-Flap has the page-fit exception in J-Flap window rules 3/5. Display or work-area changes resize the remaining group as a whole and keep it on screen (`fitGroup`). One window is never
   resized alone.
7. The J-Flap folds when the album hides; it is never re-anchored to another window.
   Any other window docked to a hidden window is re-anchored to the nearest visible ancestor for layout. A window reopened while
   locked returns to its dock spot.
8. The empty areas of the album and power windows become drag surfaces only while locked: the body gets the `.locked`
   class and `-webkit-app-region: drag`, and every button is `no-drag`. Rack and playlist content never drags.
   Album implements its body surface with a childless `::before` layer, before the controls. Putting `drag` on the body
   itself lets later artwork and edges inherit it and overwrite the controls' `no-drag` regions in Chromium.
   `app/test/dragRegions.test.ts` enforces this.

Limitation: on macOS no move events arrive during a drag, so the group follows at the drop. Group resize applies at
resize end, so windows can overlap briefly during a drag. Untested on Windows and macOS.

The album-art window shows an edit button over the cover while an album is loaded. It opens main's native image dialog
to change the now-playing album's saved cover. The button has no `-webkit-app-region` and is covered by
`app/test/dragRegions.test.ts`.

## J-Flap window

Approved on 2026-11-29 as part of the J-Flap plan; no further policy approval is needed before ticket 04.
Design reference: `.scratch/j-flap/mockups/v2/option-a-final.html`, states `#state=closed`, `#state=empty` and
`#state=p3`. This section defines policy for subsequent implementation; it does not claim the window exists yet.

Amended rules: **Every window 7–8** (composition and sizing), **Side windows 2/4/9–10** (startup, resize,
visibility/menu and reset), **Docking 1/4/6/10** (attachment, tear-off, inference and gap), **Chrome scale**
(new rule 5), and **Window lock 5–7** (group resize, display fitting and hidden anchors). Window lock rule 3
also preserves the flush hinge. Side windows 3/6 retain ownership and shade safeguards with the lifecycle
clarifications below. No other window's size, gap, drag, security or OS rules change.

1. One frameless, transparent side window, hash `#jflap`, id `jflap`, supervised through the shared satellite
   machinery. Keep the secure preload, sender authorization, denied navigation/popups, `show: false`/ready-to-show,
   single app icon and platform parenting rules. No maximize, full screen or double-click action. It has exactly
   one childless top-bar drag strip left of its controls; its pages and editors never become drag surfaces, even
   under the lock. Extend drag-region coverage when the window is implemented.
2. Available only for the currently targeted album already in the cassette rack; no automatic rack entry.
   Main owns eligibility, target and visibility. The album's J-Flap tab toggles it independently of cover/lyric mode.
   Startup and Reset Windows always leave it folded, including with saved pages. Closing it, its fold control or
   Escape folds/hides it without deleting saved pages, and returns focus to the album tab when available.
   Exception to the inactive-show rule: when the user opens the J-Flap (the album tab), it shows with `show()`, `moveTop()` and `focus()` so it comes on top and takes focus (`showsWithFocus`, `main/showFocus.ts`). Restores after a player minimize and the Linux restore path still use `showInactive`. Edit menus act on the window's own contents (`editMenu(params, webContents)`), not on whichever window holds OS focus.
   Closing, hiding or shading the album folds the J-Flap, clears its transient reveal/editor state and discards
   unsaved drafts. Showing/unshading the album does not reopen it; the user must open it again. Losing rack
   eligibility also folds it. Retargeting discards drafts and stale replies before showing the new target's pages.
   It has no independent Windows-menu visibility toggle or persisted hidden/open flag, and no independently
   restored bounds. Reset clears its transient state, not saved album pages. App minimization follows the shared
   hide/restore path but does not reopen a flap folded by an album hide/close/shade action.
3. Self-resizing, not user-resizable: no independent resize grip, aspect lock, 200 DIP minimum, `matchHeight`,
   saved-size restoration or `displayLimits` aspect sizing. Each page is a 794×794 design-pixel square; adjacent
   pages share a 2-design-pixel border. An open empty flap shows one add page. Otherwise width includes only
   filled pages plus an explicitly revealed add page, at most three; folded pages reserve no window space.
   Height and vertical alignment normally follow the album's cover/glass region in the reference. Compute a
   single page scale for three pages even when fewer are visible, so adding a page does not change their size.
   Cap that scale by the album-derived size, available work-area height after fixed chrome, and available width
   to the right of the album for the full three-page composition including its fixed chrome/controls. Never
   enlarge pages above the album-derived size. Resize native bounds to the current visible composition through
   shared geometry and programmatic-move helpers; hidden content must be inert, not a transparent click target.
   Recompute on album move/resize, display/work-area changes and page reveal/fold. Keep chrome at fixed scale.
   First apply the ordinary on-screen group nudge where permitted, then shrink pages if three pages would not
   fit. Do not detach, flip to the left, overlap the album, span displays or shrink unrelated windows to make room.
   If there is insufficient space even for fixed chrome and a positive page square, fold the flap and show a
   readable explanation in the album window; saved pages remain intact and reopening retries the fit.
4. Always dock flush to the album window's right edge (0 DIP), vertically aligned with its cover/glass region;
   smaller pages keep that top alignment. Its explicit dock overrides inference and `DEFAULT_DOCKS` for it;
   it is not a new default-layout member. No other window docks to the J-Flap. It cannot tear off, snap to another
   edge/window, or be grown by Fill Gaps. Dragging its sole strip delegates to an album drag: unlocked, the album
   follows ordinary tear-off/snap rules with the flap attached; locked, the whole group moves. The hinge stays
   flush through moves, resizing, shade and lock. All other window-to-window gaps remain 2 DIP.
5. Under Window lock the visible J-Flap is a dependent member of the album's group, never an independent resize
   driver or a reason to clear a valid lock. Group scaling/display fitting uses the ordinary windows first, then
   derives the J-Flap bounds from the album and page-fit rule 3, preserving fixed chrome and the flush hinge.
   Page reveal/fold may resize this window alone while locked; it never scales the rest of the group. It never
   re-anchors to a visible ancestor when the album hides: it folds instead. Reopening while locked returns only
   to the album-right hinge and recalculates fit.
6. The J-Flap has no minimize/shade control and never shades. This is an approved exception to Side windows rule 6
   (tester feedback, 2026-12-04: drop minimize to give the flap room); other side windows keep their shade behaviour.
   If the OS minimizes the J-Flap anyway, main restores it unshaded. An album hide/close/shade overrides this state and fully folds it;
   reopening starts unshaded. The shared macOS detach-before-hide, Linux resize helper, Windows fractional-scale
   move handling and programmatic-move suppression remain mandatory.

## Album Edit window

The Album Edit window is a dialog, not a side window. It edits the customisation of one album in the cassette rack
(see `docs/ARCHITECTURE.md`, Rack history). Its URL hash is `#edit`.

1. One frameless, transparent, non-resizable dialog, 760x532 DIP. It is centred over the player and kept on its
   display's work area. Its parent is the player window on every OS, and it is `skipTaskbar: true`.
2. Not minimizable or maximizable. A `maximize` event is undone at once, because Linux ignores `maximizable: false`.
   The OS system menu is suppressed.
3. Not a satellite. It never docks, never counts toward the window lock, and is not in `openIds` or `hiddenWindows`.
   It never saves its bounds and never comes back on restart. It gets no engine events.
4. Single instance. Opening it again while it is open retargets it to the new album.
5. The drag-region rule (rule 5 of Side windows) applies: one childless strip in its top bar, left of the close button.
   Nothing else in the view sets `-webkit-app-region`.
6. Opened from the player's right-click menu: `Edit Album…` opens at Cover, and `Change cassette face…` opens at
   Cassette design. Both are enabled when the now-playing album is in the rack. It also opens from the rack spine's
   right-click menu, `Edit album…`, and the Edit button shown on a spine on hover in the rack. Main may retarget the
   dialog to a section (`cover`, `colours`, `title` or `cassette`); the section is validated in main and is not supplied
   by the renderer.
7. Its IPC is listed in `docs/ARCHITECTURE.md` (Album edit). App windows may open or retarget it; only the edit window
   may use the rest.
8. The dialog has a section navigation column, a section pane and a live preview column showing the cover, spine and
   cassette. The Cassette design section shows named previews in a 2x2 grid. The 760x532 DIP size stays fixed. Only the
   section pane scrolls, above a separate bottom action row (about y=472–508)
   with Reset, Cancel and Save. These buttons use the player's button style: 9px 18px padding, 9px radius,
   `#2c2f38` background and 14px text. The whole dialog uses the bundled Montserrat font.
9. Reset clears the form's spine colour, ink, text, position and style, drops a newly picked cover, and previews the
   default cover while keeping the cassette design. It does not save. Cancel discards the form; Save after Reset removes
   an existing saved custom cover unless a new cover was picked after Reset.

## About, Donate and Settings windows

These three are dialogs like Album Edit, not side windows (hashes `#about`, `#donate`, `#settings`; `app/src/main/aboutWindow.ts`). Frameless, non-resizable, parented to the player, `skipTaskbar`, centred over the player. They never dock, count toward the lock, save bounds or get engine events, and have no shade button. One instance each; opening an open one focuses it. Each has one childless drag strip left of its close button. They are opened from the player's right-click menu (`Settings…`, `About`, `Donate (bKash)…`); About's Donate button opens Donate. They may close themselves and use the sound-settings IPC.

## OS rules (keep these when you change window code)

## OS rules (keep these when you change window code)

- **Own moves vs user drags:** the app records every position it sets or leaves, and ignores move and resize events
  at those positions for 1 s (`programmatic` / `isOwn`). A resize is ours only if the size matches too (`isOwn(w, true)`),
  because a user resize from the far corner keeps the position. Every programmatic move must go through these helpers
  (`setRect`, `resizeFixed`, `sync`), or the app will read its own move as a user drag.
- **Consequences are not drags:** a window's move or resize within 300 ms of a user change to another window is a
  consequence of it (a window manager keeps a side window on screen and moves it elsewhere than the app asked), never a
  drag of that window (`busyElsewhere`). Otherwise growing the player at a screen edge tears a side window off its dock.
- **Tear-off is confirmed 50 ms later**, because openbox briefly reports (0,0) while it reparents a window.
- **Windows:** use `setPosition` for a pure move, because `setBounds` can drift the size at fractional scaling.
  Windows keeps a window at least about 39 px tall, so a narrow window's shade bar can come out taller than asked;
  the shade docks the height the window really got.
- **macOS:** no move events arrive during a drag, so docked windows become the player's child windows
  (`setParentWindow`). A side window that macOS minimizes is restored with retries. Hide a side window through
  `hideSatellite`, which detaches it first: macOS drops a hidden child window from its parent while Electron still
  reports the parent, so it would never be attached again and activating the app would leave it behind.
- **Linux:** native Wayland gives apps no window positions, so the app runs on XWayland (`--ozone-platform=x11`: a one-time
  relaunch in `app/src/main/platform.ts`, passed directly by `pnpm dev`). On KWin under X11, re-show a side window
  with hide and `showInactive` instead of `restore()`. Set a side window's size inside `resizeFixed`, which lifts
  the resize lock of a shaded window and sets the minimum size.

## Checklist for a new window

- [ ] A failing test first (TDD rule), then the window.
- [ ] Every window rule and every side-window rule above holds.
- [ ] It is in `satellites`, `DEFAULT_DOCKS`, `SHADE`, `Settings`, and the `fromAppWindow` / `Sidecar` window lists.
- [ ] Its view is covered by `app/test/dragRegions.test.ts`.
- [ ] `scripts/e2e/dock.mjs` covers it: it docks on each side, follows a player drag, tears off and snaps back, has no
      taskbar entry of its own, comes forward when the player is activated, keeps its dock when it or the player is
      resized, and has the per-display size limits and ends a resize in proportion (or, if free, keeps its new width and
      height).
      Run the script locally and on CI (`.github/workflows/dock-e2e.yml`) on Linux, Windows and macOS.
- [ ] `docs/ARCHITECTURE.md` and this file are updated if anything changed.

## Known bugs

- **Power deck size on Linux (openbox, X11), found 2026-11-21.** When the power deck's size is set from code, openbox can leave it up to about 6 px off its body aspect: a requested height of 330 lands at 155x336, and after a width drag 220x468 (the whole-window ratio of the previous height) instead of about 225 wide. Re-locking the native aspect at the corrected height after a resize (`keepProportion`, `app/src/main/resizeEnd.ts`) did not change it. Windows and macOS are not affected. Since the Album window became a taller bar window (2026-12, top tab strip) it is hit too: openbox reverts the album to the size its previous whole-window aspect lock gives (338 -> 334 -> 338 in a Docker Xvfb + openbox repro), so the album and power deck can end 3-5 px off flush. The dock E2E allows 8 px on Linux only for the album and power-deck checks (`BAR_TOL` and `flushTopBar` in `scripts/e2e/dock.mjs`; Windows and macOS stay exact) until a stable relock under openbox is found. Relocking before `setBounds`, or only on a size change, did not fix it.
