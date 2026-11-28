# J-Flap tickets

These 12 tickets implement the approved J-Flap breakdown, using `.scratch/j-flap/mockups/v2/option-a-final.html` and its named hash states as the design source of truth. Every ticket uses TDD, keeps the pre-commit hook green, records its CDP check in the report, and is implemented by a codex agent.

| # | Ticket | Type | Depends on |
|---|--------|------|-----------|
| 01 | Approve J-Flap window policy | docs | – |
| 02 | Preserve customization across independent editors | prefactor | – |
| 03 | Establish lyrics support and fixture strategy | spike | – |
| 04 | Replace tabs and open one empty J-Flap | feat | 01, 02 |
| 05 | Create, edit and clear persistent text pages | feat | 04 |
| 06 | Unfold only the visible square pages | feat | 05 |
| 07 | Import and save an image page | feat | 05, 06 |
| 08 | Adjust and replace an image crop | feat | 07 |
| 09 | Choose and persist the album accent | feat | 05 |
| 10 | Deliver the versioned lyrics contract and empty view | feat | 03, 04 |
| 11 | Read and display plain tagged lyrics | feat | 10 |
| 12 | Play, seek and follow synchronized lyrics | feat | 11 |

Suggested order: 01, 02, 03 first; then 04, 05, 06, 07, 08, 09; then 10, 11, 12. Tickets 08 and 09 may run in parallel.

Approved decisions:

- The J-Flap is a self-resizing frameless side window docked flush to the album window's right edge. If three pages exceed available screen width, scale page size down to fit.
- Ticket 01 lists every docs/WINDOWS.md rule it amends, is presented to the user for approval before ticket 04 starts, and records a docs/DECISIONS.md entry.
- J-Flap is available only for albums in the rack; it does not add albums to the rack automatically.
- Closing, hiding or shading the album window also folds the J-Flap.
- Keep a bounded-size source image per image page so it can be re-cropped later (tickets 07/08).
- If the cover is missing or has no usable colour, accent falls back to mockup teal #42c3e6.
- Resting tab label is Play grey #6A6A6B on inset plate #1F2126; the active tab is bright #E8E8EC on a lighter plate with an accent underline.
