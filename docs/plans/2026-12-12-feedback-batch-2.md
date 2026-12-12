# Plan: Feedback batch 2 (14 items: scroll, search, fold, About/Donate, Settings, sounds, theming)
Status: Executing (wave 1)
Host: claude · Planner: host · Providers: claude+codex
Allowed providers: claude+codex · Slots: 5 (user opted in)
## Goal / Done when / Non-goals
Goal: implement the 14 feedback items. Commit on dev per wave; no promote/release unless asked.
Done when: each item verified (node:test + cargo test + CDP e2e where it shows in the app); mockup-gated items (5, 7, 14) built only after the user picks a mockup.
Non-goals: shortcut rebinding, other Settings sections (documented as proposal only); promote/release.
## Open questions (settled)
- bKash: number 01677001494, QR image /home/mehedi/Documents/bkash.jpeg (copy into assets).
- Mockups: local HTML/CSS pages in docs/mockups/.
- New sounds from /home/mehedi/Documents/sounds refined/sounds refined (cassette_box_button_sound, cassette_spine_double_click, jflap_button, lyric_button, spine_hover_sound, stop_sound(updated)).
- Q3-Q6 recommended answers taken ("next"): Settings = Sound section + read-only shortcuts, rest proposal; fold = restore old behaviour; chrome = player size; commit on dev only.
## Contracts
- Protocol (additive): sound gain independent of music volume. Rust, protocol.ts and PROTOCOL.md change together (task 1.1).
- IPC for settings: getSoundSettings / setSoundSettings {enabled, volume}; persisted in settings.json (task 2.2/2.1).
- Sound names in shared/sounds.ts: click, stop, seek, motor + spineHover, spineDouble, flapTab, lyricTab, boxTab.
## Waves
(see preview)
## Log
- Providers: claude yes, codex yes. Probe codex: net ok, write ok. Budget: route default.
- Scout a38e1e7653d226a79 done (report in session).
- Baseline git status --porcelain: only `?? docs/plans/2026-12-12-feedback-batch-2.md`
- Status Executing (wave 1). Launched: 1.1 codex sol (bm1xy9s53), 1.4 codex sol (bhirlmrxt), 1.2 claude sonnet (ad282466140350475), 1.3 claude sonnet (ace0b1f6030209de0), 1.5 claude sonnet (a00ae7e1d7cc8b7eb)
- Wave 1 verified (verifier clean; codex reviewer: 1.3 blocker + minors fixed, 1.2 minor fixed). Committed a60ff4f on dev (mockups not yet committed).
- Mockup fix 1.5b launched (a083bc8f6550c8f45) per user request "use impeccable, fix the pages".
- Wave 2 launched: 2.1 ab5a8e34f0402fd03, 2.3 a9480f130b229a933, 2.4 ad3c65f95d54b2d57 (all claude sonnet). 2.2 (codex) waits for 2.1.
