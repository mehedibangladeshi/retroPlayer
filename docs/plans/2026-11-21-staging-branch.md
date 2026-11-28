# Plan: Staging branch
Status: Complete

## Goal / Done when / Non-goals
Goal: add a `staging` branch between `dev` and `main`.
- Day-to-day work goes to `dev`, and a push to `dev` triggers no CI.
- Finished work moves from `dev` to `staging`, which runs the E2E and the other workflows.
- Releases are cut from `staging`, and the code is then merged into `main`.

Done when:
- The workflow triggers are changed and the YAML parses.
- /promote exists and /release follows the new flow.
- CLAUDE.md and DECISIONS.md are updated.
- `staging` exists on origin, pushed after the user confirms.

Non-goals:
- Branch protection.
- PR-based promotion.
- Bundles on every staging push.
- Running the first promotion.

## Open questions
- [x] Staging CI runs dock-e2e plus the package check job. Bundles and the draft release build only on a v* tag. A push to dev runs nothing.
- [x] The tag goes on the staging commit that passed CI. After that, staging is merged into main, so main only holds released code.
- [x] Promotion uses a new /promote project skill: checks, `merge --no-ff dev` into staging, confirm the push, watch staging CI. /release starts from a green staging.
- [x] (My call) `staging` is created from origin/main, the released 0.4.0. The first /promote brings dev in.

## Contracts
MAP: graphify — not useful for CI YAML or skill docs; facts come from the workflow files directly.

Current facts:
- dock-e2e.yml runs on `push: branches: [dev]` and workflow_dispatch.
- package.yml runs on `push: tags: ['v*']` and workflow_dispatch. Its check job runs typecheck, lint, tests, cargo test and clippy, then builds the bundles and a draft release.
- The /release skill (.claude/skills/release/SKILL.md) bumps on dev, merges dev into main, tags main and fast-forwards dev.

Rough split (A/B/R):
- Workflow triggers: 0/1/0, haiku
- Release skill rewrite for the new flow: 1/1/1, sonnet
- Docs (CLAUDE.md, DECISIONS.md, TESTING/DEVELOPMENT if they mention the flow): 0/1/0, haiku
- Create `staging` on origin: orchestrator, after confirmation (outward-facing push)

**C1 Branch flow**
- dev → (/promote: `git merge --no-ff dev -m "chore: merge dev into staging"` on staging, then push dev and staging) → staging CI: dock-e2e plus the package check job.
- /release:
  1. Bump on dev.
  2. Promote.
  3. Gate (a) covers pushing dev and staging, then pushing the tag automatically once staging CI is green.
  4. Annotated tag on the staging merge commit.
  5. Tag CI builds the bundles and the draft release.
  6. Locally: `git switch main && git pull --ff-only && git merge --no-ff staging -m "chore: merge staging into main"`, then `git switch dev && git merge --ff-only staging`, so the tag is reachable from dev.
  7. Gate (b) covers publishing the release and pushing main and dev.
- If staging CI fails: stop, fix on dev, promote again.

**C2 Workflows**
- dock-e2e.yml: `push: branches: [staging]`, replacing dev. Keep workflow_dispatch.
- package.yml: add `push: branches: [staging]` beside the tags trigger.
  - The `bundle` job gets `if: startsWith(github.ref, 'refs/tags/v') || github.event_name == 'workflow_dispatch'`, so a staging push runs only `check`.
  - `release` keeps its tag-only `if`.
  - The check step at :26 is already tag-gated; leave it.

**Ownership**
- 1.1: .github/workflows/dock-e2e.yml, .github/workflows/package.yml
- 1.2: .claude/skills/release/SKILL.md, .claude/skills/promote/SKILL.md (new)
- 1.3: CLAUDE.md, docs/DECISIONS.md, docs/WINDOWS.md (the CI line at :213 only if it names the trigger)

## Waves
| # | Task | Tier | A/B/R | Own | Acceptance |
|---|---|---|---|---|---|
| 1.1 | Workflow triggers (C2) | haiku | 0/1/0 | the 2 workflow files | YAML parses; a staging push would run only check plus dock-e2e; tags are unchanged |
| 1.2 | /promote skill (new) and /release rewrite (C1) | sonnet | 1/1/1 | the 2 SKILL.md files | Every C1 step is present; still 2 gates in /release and 1 push confirmation in /promote; no --no-verify; no AI trailers |
| 1.3 | Docs: CLAUDE.md flow and commands, DECISIONS.md entry | haiku | 0/1/0 | CLAUDE.md, DECISIONS.md, WINDOWS.md | Describes C1 accurately |
| — | Create `staging` from origin/main and push it | orchestrator, after user confirmation | | | `git ls-remote origin staging` shows it |

## Log
- CLOSE: staging created from origin/main 4d18451 and pushed (user confirmed). Mix: 2 haiku, 1 sonnet, 0 opus; 1 retry (1.2) and 1 verify fix. Not committed.
- 1.2 retry done (re-run rule, local tag reuse, run-list wait). VERIFY fix 1.2 (1 line): re-run check uses the origin tag (ls-remote), so a local-only tag from a failed push still counts as a re-run.
- 1.2 review: BLOCKER: a re-run after red staging has no path for an already-bumped version. Minor: tag push failure on re-run. Retry 1 sent (sonnet, same agent).
- 1.2 done (promote and release skills); sonnet reviewer launched.
- 1.3 done: CLAUDE.md flow and commands, DECISIONS entry; WINDOWS.md unchanged (no trigger named). Spot-checked; nothing outside Own.
- 1.1 done and checked: diff matches C2 and both YAML files parse.
- Preview approved ("go"). Baseline porcelain: `?? docs/plans/2026-11-21-staging-branch.md`. W1 launched: 1.1 haiku, 1.2 sonnet, 1.3 haiku.
- Lock confirmed ("go").
- GRILL started
