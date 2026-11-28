---
name: promote
description: Use when the user wants to move finished work from dev to staging, test it on staging CI, or runs /promote.
---

# Promote

Move finished work from `dev` to `staging`, the test gate. A push to `staging` runs the window E2E (`dock-e2e.yml` on Linux, Windows and macOS) and the `check` job of `package.yml` (typecheck, lint, tests, cargo test, clippy). A push to `dev` runs nothing.

One stop only: the push confirmation (step 6). Everything before it is local. Never add a `Co-Authored-By` or any AI trailer, never use `--no-verify`, and never stash, discard or delete anything without asking. Never force-push `staging`.

## Steps

1. Work from the checkout where `dev` is checked out. If the current checkout is not that one, find it with `git worktree list` and work there. `git status` there must be clean; if not, stop and ask, and never stash, commit or discard the user's changes.
2. `git fetch origin`.
3. Show what is promoted: `git log --oneline origin/staging..dev`. If it shows nothing, say there is nothing to promote and stop.
4. Run the local checks once. On any failure, stop and report.
   ```
   pnpm typecheck && pnpm lint && pnpm test
   cargo test --manifest-path engine/Cargo.toml --workspace
   cargo clippy --manifest-path engine/Cargo.toml --all-targets -- -D warnings
   ```
5. Merge into `staging`:
   ```
   git switch staging && git pull --ff-only && git merge --no-ff dev -m "chore: merge dev into staging" && git switch dev
   ```
   If `staging` is missing locally, create it first with `git switch -c staging --track origin/staging`. If the pull or the merge fails, stop and ask.
6. Push confirmation (the only stop). Show the commits the push publishes (`git log --oneline origin/dev..dev` and `git log --oneline origin/staging..staging`) and say that the push starts staging CI. After confirmation:
   ```
   git push origin dev staging
   ```
7. Watch CI. `gh run list --branch staging --limit 4` finds this push's `dock-e2e` and `package` runs: match each run's head SHA to `git rev-parse staging`. Then `gh run watch <id> --exit-status` for each.
8. Report green or red. On red, give the failing job and the first error lines. A red staging means: fix on `dev` and promote again.

## Common mistakes

| Mistake | Fix |
|---|---|
| Promoting with a dirty checkout | Stop and ask; never stash or commit for the user |
| Pushing before the local checks pass | Run step 4 first |
| Force-pushing `staging` after a red run | Never; fix on `dev` and promote again |
| Watching the wrong run | Match the run's head SHA to `git rev-parse staging` |
| `--no-verify` or an AI trailer on a commit | Never |
