# Settings proposal

Awaiting approval. The controls and behaviours below are proposed additions to Settings. The current dialog contains Sound effects, Effects volume, Preview and a read-only keyboard shortcut list.

Feedback numbers refer to the 14-item batch. Item 10 covers the Settings window and item 12 covers keyboard shortcuts in the task brief. The J-Flap accent proposal also relates to item 7, which asks for a choice of J-Flap background. Priority suggests implementation order if approved.

| Setting | What it would do | `settings.json` key | UI control | Effort | Priority | Feedback |
| --- | --- | --- | --- | --- | --- | --- |
| Shortcut rebinding | Assign a key to each action. If a key conflicts in the same window, show the conflicting action and offer to replace it or cancel. Reserve OS shortcuts and allow the same key in independent window contexts. | `shortcuts.bindings` by action ID | Key capture per action, with Reset to defaults | L | High | 10, 12 |
| Resume last session on launch | Restore the last track and position when enabled. Start paused and wait for Play. | `playback.resumeLastSession` and existing `session` | Toggle | S | High | 10 |
| Hold-seek step | Set the number of seconds moved on each repeat when holding rewind or fast-forward. | `playback.holdSeekStepSeconds` | Preset selector, default 10 s | S | Medium | 10 |
| Loop default | Choose the initial loop setting for new playback sessions. The power deck can override it for the current session. | `playback.loopDefault` | On/off selector | S | Medium | 10 |
| Reduced reel animation | Keep the reels still during playback while progress and controls continue to update. | `appearance.reduceReelAnimation` | Toggle | S | High | 10 |
| Default J-Flap accent | Choose the default appearance for new flaps. Saved album-specific settings take precedence. | `appearance.jFlapDefaultAccent` | Preset swatches | M | Medium | 7, 10 |
| Reset window layout | Restore the shipped window arrangement using the existing Reset Windows action. | Existing `window`, `playlistWindow`, `albumWindow`, `rackWindow`, `powerWindow` and `hiddenWindows` | Reset layout button with confirmation | S | Medium | 10 |
| Lock windows | Expose the existing window lock when all visible windows form one docked group. | Existing `windowsLocked` | Toggle with a reason when unavailable | S | Medium | 10 |
| Startup window behaviour | Choose whether to restore the last visible windows or open only the player on launch. | `startup.windowMode` | Two-option selector | M | Low | 10 |
| Hover sound | Mute the spine hover effect independently of the master sound switch. | `sound.effects.spineHover` | Toggle under Sound | S | Medium | 10 |
| Per-sound toggles | Enable or disable each installed effect while honouring the master switch and volume. | `sound.effects.<soundName>` | Toggle per effect, grouped under Sound | M | Low | 10 |
| Update checks | Offer a manual check and optional automatic checks when a release source is available. | `updates.autoCheck` | Check now button and automatic checks toggle | L | Low | 10 |
