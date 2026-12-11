---
name: release
description: Use when the user wants to cut, ship, tag or publish a release of Cassette Player Retro, bump the app version, make a beta or stable release, write release notes, or runs /release.
---

# Release

Cut a release of Cassette Player: Retro: bump the version on `dev`, promote to `staging`, test, tag `staging`, let CI build the bundles, write tester notes, open and merge a pull request into `main`, publish. Branches: `dev` (work), `staging` (test gate), `main` (released code only). Arguments (e.g. `minor stable`, `patch`, `0.4.0`, `beta`) pre-fill the version and channel choices.

Three stops in total: one combined version + channel question (step 2), gate (a) before the push to `staging` (which also authorises the tag once staging CI is green), gate (b) before publishing the draft and merging the pull request into `main` (`main` is protected: direct pushes are rejected with "Changes must be made through a pull request", so it only ever changes through a PR). The gates exist because they are the only public, hard-to-undo steps. Nothing else asks (except the stop-and-ask failures named below); everything before gate (a) is local and runs without extra prompts. Never add a `Co-Authored-By` or any AI trailer to the bump commit (the `git-commit` skill rejects it) and never use `--no-verify` (the pre-commit hook runs typecheck, lint, tests, cargo test and clippy).

## Steps

### 1. Readiness check

1. Work from the checkout where `dev` is checked out. If the current checkout is not that one (e.g. you were invoked from another worktree), find it with `git worktree list` and run the release there. `git status` there must be clean; if not, stop and ask, and never stash, commit or discard the user's changes. Then `git fetch origin`. Local `dev` may be ahead of `origin/dev`; the push publishes those commits, so say so at gate (a).
2. Find the last tag and list what ships: `git log --oneline <lastTag>..dev`.
3. For every headline user-facing feature, verify it is reachable in the running app's code: the menu item is wired in `app/src/main`, an IPC handler is registered for every IPC call the renderer makes, the new function is actually called. A commit message saying "wired in a later commit" is a red flag: grep for that later commit.
   Real example: Lock Windows landed with "Main wires the behaviour in a later commit" and that commit never came. The menu checkbox did nothing and `IPC.getLocked` had no handler.
4. If anything is half-wired, stop and ask the user: finish it, ship without it, or hide it.

### 2. Version and channel

Re-run check first: compare `node -p "require('./app/package.json').version"` with `git ls-remote --tags origin 'vX.Y.Z*'`. If `app/package.json` already equals the version being released and no `vX.Y.Z*` tag exists on `origin` (a local-only tag from a failed push still counts as a re-run; gate (a) item 3 pushes it), this is a re-run after a red staging (the bump commit is already on `dev`, `staging` and `origin`). Keep that version, skip `propose` and the version question (still confirm the channel), skip step 3, and go straight to step 4 to promote the fixes.

1. Run `node scripts/release-bump.mjs propose`. It prints the current version, last tag, and the proposed `patch|minor|major` and next version from the commits since the last tag (breaking -> major, or minor while on 0.x; any `feat` -> minor; else patch).
2. Ask the user once to confirm both the bump and the channel, pre-filled from the arguments. Beta is the default.

| | Beta | Stable |
|---|---|---|
| Tag | `vX.Y.Z-beta` | `vX.Y.Z` |
| Title | `Cassette Player: Retro X.Y.Z beta` | `Cassette Player: Retro X.Y.Z` |
| Notes | ordinal opening line, "Beta: tested on Linux..." limitation | no ordinal, no "beta" wording; keep the platform caveat as "Tested on Linux; the Windows and macOS builds are checked by automated window tests only." |
| Publish flag | `--prerelease` | `--prerelease=false` |

CI always creates the draft as a prerelease and needs no change; the publish flag fixes it.

3. Get the ordinal word for a beta with `node scripts/release-bump.mjs ordinal` (e.g. Eleventh). Do not guess it.
4. While waiting for the answer, draft the full change list for the notes (step 7) and show it with the question, so the user can correct it early.

### 3. Bump commit (local)

Skip this whole step on a re-run (see step 2): `bump X.Y.Z` would commit nothing.

1. `node scripts/release-bump.mjs bump <patch|minor|major|X.Y.Z>` rewrites `app/package.json`, `engine/Cargo.toml` and `engine/Cargo.lock` and prints old -> new.
2. Check `git status --porcelain` shows exactly those three files. Forgetting `engine/Cargo.lock` makes the lockfile drift.
3. Commit with the `git-commit` skill: `build(release): bump the app and engine version to X.Y.Z for the <theme> release`. `<theme>` is a few words naming the release's main change.

### 4. Promote (local)

Do the `/promote` steps 1-5 locally (see `.claude/skills/promote/SKILL.md`): clean checkout, fetch, list what is promoted, run the local checks, then:

```
git switch staging && git pull --ff-only && git merge --no-ff dev -m "chore: merge dev into staging" && git switch dev
```

If `staging` is missing locally, create it with `git switch -c staging --track origin/staging`. If the pull or the merge fails, stop and ask. If `git switch staging` fails because `staging` is checked out in another worktree, stop and ask rather than working around it. The `chore: merge dev into staging` commit on `staging` is the release commit. Nothing is tagged yet.

### 5. Gate (a): push, test, tag

Show the user: the version, channel, tag, the commits the push publishes (`git log --oneline origin/dev..dev` and `git log --oneline origin/staging..staging`, including any local-only `dev` commits). Say that the push starts staging CI, and that once staging CI is green the tag is created and pushed automatically, which starts the bundle build. The bump commit and the merge from steps 3 and 4 are local only and can still be undone, which is why they need no extra confirmation. Ask for confirmation, then:

1. `git push origin dev staging`
2. Watch the staging runs: `gh run list --branch staging --limit 4` finds the `dock-e2e` and `package` runs (match the head SHA to `git rev-parse staging`), then `gh run watch <id> --exit-status` for each. If no run shows yet, wait a few seconds and list again. If either is red, STOP and report the failing job; no tag. Recovery: fix on `dev`, then re-run `/release` with the same version if nothing was tagged.
3. When both are green, tag staging's tip and push the tag. If the tag already exists locally (a re-run after a failed tag push), do not recreate it: check that `git rev-parse <tag>^{commit}` equals `git rev-parse staging`, then just push it; if it points elsewhere, stop and ask, and never delete or move it.
   ```
   git tag -a vX.Y.Z-beta -m "Cassette Player: Retro X.Y.Z beta" $(git rev-parse staging)
   git push origin <tag>
   ```

Use `vX.Y.Z` and `Cassette Player: Retro X.Y.Z` for stable. Tag the merge commit on `staging`, not the bump commit on `dev`, and never `main`. Always annotated (`-a`), never lightweight.

### 6. Tag CI

```
gh run list --workflow package.yml --branch <tag> --limit 1
gh run watch <id> --exit-status
```

`--branch <tag>` picks the tag's run, not another workflow run. The `package` workflow runs a check job (typecheck, lint, tests, cargo test, clippy, and the tag base must equal `app/package.json`'s version), then four bundles, then a draft prerelease. It takes 12-20 minutes. Then `gh release view <tag>` must list all eight assets: `Cassette-Player-Retro-X.Y.Z-` followed by `win-x64.exe`, `win-x64.zip`, `mac-arm64.dmg`, `mac-arm64.zip`, `mac-x64.dmg`, `mac-x64.zip`, `linux-x86_64.AppImage`, `linux-x64.tar.gz`.

If CI fails, stop and report the failing job. The usual recovery is to fix on `dev` and cut the next patch version with a new tag. Never delete, move or re-push a tag without asking.

### 7. Release notes

Read [references/release-notes-template.md](references/release-notes-template.md) now: it has the exact structure, the verbatim download table and first-launch text, and the style rules. Cover every user-visible change since the last tag, not only what the user named: go through the whole log with bodies, `git log --format='%h %s%n%b' <lastTag>..dev` (some commits squash several changes into the body); after the tag exists the range is `<lastTag>..<tag>`. Take the standing Known limitations from the previous release (`gh release view <lastTag>`), and check `docs/ASSETS_TODO.md` for placeholder art before writing a placeholder line. Never invent a limitation; ask if unsure. Write for testers (plain language, bold menu paths, bold area label with a colon per bullet, nested sub-bullets for big features, `**Fixes:**` last, no commit hashes, file names or internal terms). Keep standing known limitations, drop fixed ones, add new placeholder art or untested areas.

Write the notes to a file in the scratchpad directory, not in the repo.

### 8. Prepare the merge to main

`main` is protected, so it never receives a local merge or a direct push. Fast-forward `dev` to `staging` so the new tag is reachable from `dev` (otherwise the next `propose` and notes range use the old tag):

```
git switch dev && git merge --ff-only staging
```

If `dev` moved meanwhile and the fast-forward fails, stop and ask. The pull request itself is opened in step 9.

### 9. Gate (b): publish

Show the user the notes and the change list, and say that `dev` will be pushed and a pull request from `staging` into `main` will be opened and merged. Ask for confirmation, then:

```
gh release edit <tag> --title "<title>" --notes-file <file> --draft=false --prerelease        # beta
gh release edit <tag> --title "<title>" --notes-file <file> --draft=false --prerelease=false  # stable
git push origin dev
gh pr create --base main --head staging --title "chore: merge staging into main (X.Y.Z <channel>)" --body "Release <tag>: merges the tested staging commit into main."
gh pr view <n> --json mergeable,mergeStateStatus,statusCheckRollup    # must be MERGEABLE and CLEAN with green checks
gh pr merge <n> --merge
```

Never use `--admin`, never bypass or edit the branch rule, never push `main`. If the PR is not mergeable (red checks, required review, conflicts), stop and report. After the merge, sync the local `main` without a checkout: `git fetch origin`, then if `git diff --quiet main origin/main` (or `main` is a plain ancestor) run `git branch -f main origin/main`; if `main` is checked out in another worktree or the trees differ, stop and ask. The commit on `main` is GitHub's `Merge pull request #N from .../staging`.

Finish with `gh release view <tag>` and report the release URL.

## Quick reference

| Step | Command |
|---|---|
| Propose | `node scripts/release-bump.mjs propose` |
| Bump | `node scripts/release-bump.mjs bump <patch\|minor\|major\|X.Y.Z>` |
| Ordinal | `node scripts/release-bump.mjs ordinal` |
| Promote | `git switch staging && git pull --ff-only && git merge --no-ff dev -m "chore: merge dev into staging" && git switch dev` |
| Push (gate a) | `git push origin dev staging`, watch staging CI to green |
| Tag | `git tag -a vX.Y.Z-beta -m "Cassette Player: Retro X.Y.Z beta" $(git rev-parse staging)`, then `git push origin <tag>` |
| Watch tag CI | `gh run list --workflow package.yml --branch <tag> --limit 1`, `gh run watch <id> --exit-status` |
| Prepare | `git switch dev && git merge --ff-only staging` |
| Publish (gate b) | `gh release edit <tag> --title ... --notes-file <file> --draft=false --prerelease[=false]`, then `git push origin dev`, `gh pr create --base main --head staging`, `gh pr merge <n> --merge`, `git fetch origin && git branch -f main origin/main` |

## Common mistakes

| Mistake | Fix |
|---|---|
| Tagging the bump commit on `dev`, or tagging `main` | Tag the `chore: merge dev into staging` commit (staging's tip), never the bump commit, never `main` |
| Tagging before staging CI is green | Wait for `dock-e2e` and the `package` check to pass; red means no tag |
| Merging `dev` into `main`, pushing `main` directly, or `--admin` | `main` only changes through a PR from `staging`; direct pushes are rejected by the "Protect Main Branch" rule and must not be bypassed |
| Lightweight tag (`git tag vX.Y.Z`) | Use `git tag -a ... -m ...` |
| Forgetting `engine/Cargo.lock` | Use the bump script; `git status --porcelain` must show all three files |
| Adding `Co-Authored-By` or an AI trailer to the bump commit | None; the `git-commit` skill rejects it |
| Guessing the ordinal word | Run `node scripts/release-bump.mjs ordinal` |
| Notes list only what the user named | Walk the full `git log <lastTag>..<tag>` and list every user-visible change |
| Publishing a beta as a full release, or a stable as prerelease | Beta: `--prerelease`; stable: `--prerelease=false` |
| Shipping a half-wired feature (menu item without a handler) | Do the step 1 reachability check and ask |
| Tag base differs from `app/package.json` version | Bump first; CI's check job rejects a mismatch |
| Re-pushing or deleting a tag after a CI failure | Stop and ask |
