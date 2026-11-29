# 01: Approve J-Flap window policy

Status: done (verified in code 2026-11-29)

**What to build:** Define the J-Flap as a self-resizing frameless side window docked flush to the album window's right edge, with page sizing that scales down when three pages exceed available screen width. Resolve shade, album hide/close, startup/reset, tear-off, locked resizing and insufficient-screen-space behavior. The design reference is `.scratch/j-flap/mockups/v2/option-a-final.html` (#state=closed, #state=empty, #state=p3); list every amended rule in docs/WINDOWS.md and record the approved policy in docs/DECISIONS.md.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Review and explicitly amend Every window rules 7–8, Side windows rules 2/4/9–10, Docking rules 1/4/6/10, and Chrome scale and Window lock rules 5–7 where required.
- [ ] Specify shade, album hide/close, startup/reset, tear-off, locked resizing and insufficient-screen-space behavior; include rack-only availability and no automatic rack entry.
- [ ] Preserve security, one drag strip and OS safeguards in the agreed policy.
- [ ] Obtain user approval for the exact window-rule exceptions before ticket 04 starts, and add the policy decision to docs/DECISIONS.md.

**Notes:** This ticket needs user approval before ticket 04 begins. Fold the J-Flap when the album closes, hides or shades. Implementation must follow the approved flush-dock and fit policy.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
