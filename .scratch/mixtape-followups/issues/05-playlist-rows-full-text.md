# 05: Long titles and artists in playlist rows show their full text

**What to build:** In a Mixtape's playlist window a long title or artist still ends in an ellipsis, with the full text only in the tooltip, and the artist line reserves a fixed 100 design px for the row buttons. Let rows use their width: the text wraps to a second line (or scrolls) so the full text is readable, and the space for the buttons scales with the buttons instead of a fixed number.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Red first: a pure test of the layout helper (or a CDP assertion in the new live script) that a 60-character title and a 40-character artist are fully visible without the buttons overlapping text.
- [ ] The button area is sized from the buttons themselves (no fixed pixel padding), and the rack preview rows are unchanged and read-only.
- [ ] The playlist window still has exactly one childless drag strip and no other `-webkit-app-region` (`app/test/dragRegions.test.ts` passes).
- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm test` pass; checked in the built app with a long-named track.

## Known and not ticketed

Recorded here so they are not lost: the directory-swap race between checking a folder and reading it is accepted (needs a local attacker writing in the user's own folders, and Node has no no-follow directory handles); importing several roots at once sorts them, so the pick order is not kept; a reply that arrives after its scan timed out is still recorded, after the next album.
