# 08: Adjust and replace an image crop

Status: done (verified in code 2026-11-29)

**What to build:** Complete the inline crop editor with drag, wheel, slider, zoom buttons, Reset, Choose another, Cancel and Save. Use `.scratch/j-flap/mockups/v2/option-a-final.html` (#state=img-editor) for the editor dimensions and interactions.

**Blocked by:** 07 Import and save an image page

**Status:** ready-for-agent

- [ ] node:test, red first: arbitrary aspect ratios, 1–4× zoom, centre-preserving zoom and clamping prevent empty crop space; reject non-finite crop inputs.
- [ ] CDP check: 520-square editor with inset 440-square crop; scaled pointer movement, pointer cancellation, wheel and slider agree with saved pixels.
- [ ] node:test/CDP check: preserve a bounded editable source plus crop metadata for repeat editing; replacement/Cancel/Esc retain the original saved page.
- [ ] TDD is followed and the pre-commit hook remains green; record the CDP check in the ticket report.

**Notes:** Use the bounded-size source image retained by ticket 07 so users can re-crop later.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
