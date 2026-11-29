# 04: A live e2e script covers the Mixtape flows that were only hand-driven

**What to build:** A script in `scripts/e2e/`, run by hand like `session.mjs` because it needs an audio device, that drives the built app over the Chrome DevTools Protocol and checks the Mixtape flows currently verified only by throwaway drivers.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Creates a Mixtape through the row "+" menu and "New mixtape…"; the spine appears and a double-click plays it.
- [ ] Alt+ArrowDown reorders a row, and after quitting and relaunching the same profile the order is still the new one (the previous check read the file on disk only).
- [ ] Setting a cover through Edit album shows on the spine and survives a relaunch; deleting the spine shows the native confirm (Cancel is the default) and then removes the Mixtape.
- [ ] Importing a folder of several album subfolders into two fresh profiles gives the same spine order; a whitespace-only title in Edit album shows "Title cannot be blank."
- [ ] The script exits non-zero on any failed check, prints one line per check, and is documented next to the session script in `CLAUDE.md` and `docs/TESTING.md`.
