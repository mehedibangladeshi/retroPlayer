# 02: Add opt-in setting and privacy explanation

**What to build:** Add a lyrics lookup setting that is off by default. When enabled, explain that artist, title, album, and decoded duration are sent to LRCLIB and the service can see the user's IP address. Turning it off prevents future requests and leaves local lyrics available.

**Blocked by:** 01 Establish LRCLIB fetch contract and local precedence

**Status:** ready-for-agent

- [ ] node:test: the default setting is disabled and persists through restart.
- [ ] node:test: disabled mode sends no request; enabled mode sends only the approved track fields.
- [ ] CDP check: the setting and privacy explanation are understandable and toggle correctly.
- [ ] node:test: lyrics lookup preferences do not alter engine playback authority or audio controls.

**Notes:** Keep the setting in existing preferences. Do not send paths, filenames, comments, identifiers, cookies, or telemetry. Follow TDD and keep the pre-commit hook green.

Implementation: assign to a codex agent (standard tier); a claude reviewer verifies.
