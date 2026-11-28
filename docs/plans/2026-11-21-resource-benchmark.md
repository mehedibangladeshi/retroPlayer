# Plan: Resource benchmark
Status: Complete

## Goal / Done when / Non-goals
Goal: measure how much CPU, memory and GPU the app uses, and find out why it slows down when other apps are running. This follows user reports of high resource use.
Done when:
- bench.mjs runs all 5 scenarios from start to finish on this Linux machine.
- docs/PERFORMANCE.md has the baseline and the after-fix numbers.
- Every fix has a test.
- Under contention, underruns are no higher than at baseline.
- Idle and paused CPU is lower than at baseline.

Non-goals:
- A CI job.
- Windows or macOS runs.
- GPU or transparency changes without numbers that justify them.

## Open questions
- [x] "Slows down" covers both audio glitches and UI stutter. Measure them as two separate numbers.
- [x] Outcome: measure, then fix the top hotspots test-first, and re-run. Fixes get a second (delta) preview.
- [x] Platform: Linux, run locally by hand (it needs an audio device). No CI job.
- [x] Underruns: add an atomic counter in the audio callback (and count device xruns), exposed as a protocol field documented in PROTOCOL.md with matching Rust and TS types.
- [x] Contention load: built-in Node worker-thread CPU burners, N = core count, normal priority.
- [x] Scenarios (default, my call): idle with the player only · playing with the player only · playing with all windows open · playing with the power deck hidden (minimized) · playing with all windows open under contention.
- [x] Processes: Electron main, each renderer, the GPU process and the sidecar, all read from /proc on Linux (see C2).
- [x] Deliverable: scripts/bench/bench.mjs plus docs/PERFORMANCE.md (baseline, hotspots, after-fix numbers). No CI job.

## Scout findings (hypotheses, to be confirmed by measurement)
- **Renderer loops:**
  - PowerVisualizer.tsx:36 and PowerMeter.tsx:18 run their rAF loops all the time, even when paused or stopped. They stop only on unmount.
  - PowerSeek re-renders React every frame through useSmoothPosition (useEngine.ts:45).
  - Nothing handles visibilitychange, and backgroundThrottling is left at its default.
- **IPC fan-out:**
  - Main sends position and levels at ~20 Hz each to every window, hidden ones included (sidecar.ts:142).
  - Each levels message is about 1 KB.
  - Hidden windows are only hidden, not destroyed (index.ts:605).
- **Window cost:** all windows are `transparent: true`, which may add compositing cost.
- **Sidecar idle wakeups:**
  - The worker wakes every 5 ms (IDLE_WAIT, player.rs:36), about 200 times a second even when idle.
  - The levels FFT runs every 30 ms all the time (output.rs:216).
- **Sidecar under contention:**
  - The audio thread gets no realtime priority.
  - The cpal buffer uses the device default.
  - Nothing counts underruns: the callback zero-fills silently (output.rs:517), and the Xrun error is ignored (output.rs:430).
  - The ring holds 96k frames, about 2 s.
- **Existing perf tooling:** none. The CDP drivers in scripts/e2e are the pattern to follow.

## Contracts
MAP: graphify — `graphify query "<q>"`, `graphify path "A" "B"`, `graphify explain "X"`, `graphify section "<heading>"` (fresh)

**C1 Underrun counter**
- Rust has a cumulative `u64` counter, starting at 0 for each engine process. It is a lock-free `AtomicU64` with Relaxed ordering.
- It goes up by 1 for each output callback that had to zero-fill frames (a partial fill also counts as 1).
- It also goes up by 1 for each cpal `StreamError` that is an xrun or underrun, if that cpal version reports one.
- The callback only does `fetch_add`: no allocation, logging or locking.
- Wire format: the `position` event gets a new field `underruns: number`, in camelCase on the wire. It always appears in `position`.
- TS: `underruns: number` on the position event type in app/src/shared/protocol.ts.
- The change goes in PROTOCOL.md first. The protocol version stays the same (the field is additive), unless PROTOCOL.md's rules say otherwise.

**C2 Bench CLI**
- Usage: `node scripts/bench/bench.mjs <appDir> <abs throwaway profile> <audio file or folder> [--seconds N=30] [--out file.json] [--ozone-platform=x11]`. Linux only.
- It uses the release sidecar: RETRO_SIDECAR=engine/target/release/engine-sidecar. It exits with an error if that file is missing, and tells you to run `cargo build --release`.
- Scenarios, in order:
  - S1 `idle-player`
  - S2 `play-player`
  - S3 `play-all`
  - S4 `play-power-minimized`
  - S5 `play-all-contention`, with N = os.cpus().length worker_threads busy-looping at normal priority
- For each scenario, it first samples CPU for `--seconds`, with no probe injected. Then it runs a 10 s frame probe, so the probe's rAF does not skew CPU.
- CPU and memory per process come from /proc/<pid>/stat, /proc/<pid>/status (VmRSS) and /proc/<pid>/cmdline, across the descendants of the electron process.
- Each process is classified as main, renderer, gpu, utility or sidecar, from `--type=` in its cmdline (no `--type=` means main) and from the `engine-sidecar` name.
- The frame probe uses CDP Runtime.evaluate in each window. It reports frames/s and the number of frames over 33 ms.
- Underruns come from `onEvent` on the preload API (shared/api.ts:12), in the player window. The value reported is the end value minus the start value for each scenario. It prints `n/a` if the field is absent.
- Output is a table on stdout plus JSON (`--out`):
  `{scenario, cpuPct:{main,renderer,gpu,utility,sidecar,total}, rssMB:{...same}, frames:{<window>:{fps,longFrames}}, underruns}`
- Pure logic (stat parsing, CPU % from tick deltas, classification, aggregation) lives in `scripts/bench/metrics.mjs`, tested by `app/test/benchMetrics.test.ts`.

**Ownership**
- 1.1: engine/**, docs/PROTOCOL.md, app/src/shared/protocol.ts, docs/DECISIONS.md
- 1.2: scripts/bench/**, app/test/benchMetrics.test.ts
- 2.1: docs/PERFORMANCE.md (new)
- Wave 3 fixes and the final rerun: decided after the baseline (delta preview)

## Waves
| # | Task | Tier | A/B/R | Files owned | Depends on | Acceptance |
|---|---|---|---|---|---|---|
| 1.1 | Underrun counter (C1), test-first | sonnet | 0/2/2 | engine/**, PROTOCOL.md, shared/protocol.ts, DECISIONS.md | — | A Rust test proves zero-fill increments the counter. The stdio test sees `underruns` in `position`. cargo test, clippy, typecheck all pass |
| 1.2 | Bench script (C2), metrics test-first | sonnet | 1/1/2 | scripts/bench/**, app/test/benchMetrics.test.ts | — | benchMetrics tests pass. `node scripts/bench/bench.mjs --help` works. pnpm test, lint, typecheck all pass |
| 2.1 | Run baseline, write PERFORMANCE.md | haiku | 0/0/2 | docs/PERFORMANCE.md | 1.1, 1.2 | All 5 scenarios recorded, with raw JSON in an appendix |
| 3.1 | Power deck: PowerVisualizer and PowerMeter rAF loops sleep once settled and wake on new levels; PowerSeek writes the DOM via a ref instead of re-rendering React every frame. A pure "settled" helper is tested first. | sonnet | 1/1/1 | app/src/renderer/src/views/power/**, app/test/powerSettle.test.ts | 2.1 | Helper tests are red then green; power-minimized/play-all gap shrinks; visuals unchanged (CDP check) |
| 3.2 | Main fan-out: skip `position` and `levels` for hidden or minimized windows; `state` and every other event still go to all windows. A pure predicate is tested first. | haiku | 0/1/1 | app/src/main/sidecar.ts (+ a new pure module if needed), app/test/eventFanout.test.ts | 2.1 | Predicate tests are red then green; a shown window catches up within one tick |
| 3.3 | Sidecar idle: no FFT while not playing; the worker blocks instead of waking every 5 ms when not Playing; PROTOCOL.md gets the eof-exclusion line. Test-first on the extracted wait/should-analyse functions. | sonnet | 1/1/2 | engine/**, docs/PROTOCOL.md | 2.1 | cargo test and clippy pass; idle sidecar CPU drops from 2.4 % toward 0 |
| 4.1 | Rerun the bench and add the after-fix numbers and a before/after table to PERFORMANCE.md; add the bench command to CLAUDE.md | haiku | | PERFORMANCE.md, CLAUDE.md | 3.1-3.3 | |
| (deferred) | Reels/player-window cost: re-measure after 3.2 first. Audio thread priority: no underruns under contention, so no evidence it is needed. | | | | | |

## Log
- Preview approved ("go"). Baseline porcelain: ` M CONTEXT.md`, `?? docs/plans/2026-11-21-resource-benchmark.md`
- W1 launched: 1.1 sonnet, 1.2 sonnet
- 1.1 retry done: eof AtomicBool guard. Red run evidence: left 1, right 0 at output.rs:696. cargo test, clippy and typecheck reported clean.
- VERIFY fix 1.2 (2 lines): wrapped the frame probe inject and removal in IIFEs. The top-level const was redeclared on each scenario, so the run threw from S2 on (reviewer blocker, confirmed in source). Minors accepted: --seconds NaN, ticks lost when a process exits mid-window, underrun window covers the CPU sample plus the frame probe, S1 needs a fresh profile.
- CLOSE: final verify all green (typecheck, lint, pnpm test 402, cargo test, clippy, 6 device tests, bench --help). Actual mix: 5 haiku builders (2.1, 2.1b, 3.2, 4.1, 4.2), 4 sonnet builders (1.1, 1.2, 3.1, 3.3), 0 opus. Retries: 1.1 x1 (eof false positive), 3.3 x1 (play wake blocker). 1 VERIFY fix (1.2 probe IIFE). Deferred: reel/player-window compositing (~30 % of a core), audio thread priority.
- Diagnosis (sonnet analyst): play-player 100 % does not reproduce; 2 runs give about 40 % total (renderer 14, gpu 17). Hidden windows 0 rAF, about 99 % idle. No code regression. A user dev instance with a debug sidecar (about 9 % CPU) ran throughout as competing load. Launched 4.2 (haiku, PERFORMANCE.md note) and the final verifier (haiku).
- 4.1 done: total CPU before -> after: idle 3.2->1.8, play-player 55->100 (REGRESSION, renderer+gpu 44->91), play-all 97->88, power-minimized 46->46, contention 22->21. Underruns after: 2/1/1/4. Docs written. Launched a sonnet analyst to diagnose the play-player regression (per-PID, hidden-window rAF).
- 3.3 retry done: Command::Wake sent from play(). Red run (assert at player.rs:838) then green, player-core 79 pass, clippy clean. The final verifier re-checks it.
- 4.1 launched (haiku): rebuild, after-fix bench, PERFORMANCE.md before/after, CLAUDE.md bench bullet.
- W3 verifier: nothing outside Own; pnpm test 402, lint, typecheck, cargo test and clippy all pass (before the 3.3 retry). 3.1 and 3.2 VERIFIED.
- 3.1 review: no findings (static only).
- 3.3 review: BLOCKER (confirmed in source): play() flips to Playing without waking the worker, so up to 250 ms lag. Minor: stale tap samples on wake. 3.3 retry 1 sent (sonnet, same agent), test-first.
- 3.1 done: settled() helper, visualizer and meter loops sleep, PowerSeek writes through refs, useSmoothPosition removed. Red (missing export) then green, 402 pass. W3 verifier (haiku) and 3.1 reviewer (sonnet) launched.
- 3.2 done: wantsEvent in eventFanout.ts; red (module missing) then green, pnpm test 402, typecheck and lint pass.
- 3.3 review launched (sonnet).
- 3.3 done: idle_wait gives 250 ms when not playing; levels thread parks untimed when settled. Red then green, player-core 78 pass, clippy clean. Worker wakeups idle/paused 200/s -> 4/s; levels 33/s -> 0. Device-failure detection may lag up to 250 ms when not playing.
- Wave 3 delta approved ("ok"). W3 launched: 3.1 sonnet, 3.2 haiku, 3.3 sonnet.
- 2.1b done: classify test went red then green (395 pass). Corrected baseline, CPU % main/renderer/gpu/sidecar/total: idle 0.2/0.6/0/2.4/3.2; play-player 5/25/19/6/55; play-all 4/42/46/5/97; power-minimized 4/19/17/5/46; contention 2/9/9/2/22. Underruns 0 in every play scenario. All windows ~60 fps; power window has 4 long frames in play-all.
- 2.1 done, but every Chromium child was classified as main: setproctitle joins argv with spaces. Totals are valid. First totals: idle 0.7%, play-player 50%, play-all 91%, power-minimized 46%, contention 21%. Underruns 0/0/4/3/0. Launched 2.1b (haiku): classify fix test-first, then a re-run.
- 2.1 launched (haiku): baseline run on Off the Wall FLAC, --ozone-platform=x11, fresh profile in the scratchpad.
- W1 VERIFIED: no files outside Own; cargo test, clippy, pnpm test (394), lint, typecheck and --help all pass. 1.1 review: no blockers. Minors accepted: a seek while playing counts 1+ underruns (the bench never seeks); PROTOCOL.md does not mention the eof exclusion (doc follow-up at 4.1).
- W1 verify launched: haiku verifier, sonnet reviewer for 1.1, sonnet reviewer for 1.2.
- 1.2 reported done: 7 tests written before the code, pnpm test 394 pass, lint and typecheck clean. Uses window.retro, main inspector on :9341 and CDP on :9340. Not yet run live.
- 1.1 reported done. Tests were not written red-first. Found a false positive: track end counts as an underrun. Resent to the same agent (retry 1, sonnet) for an EOF guard, test-first with red evidence.
- Lock confirmed by user ("ok"); CONTEXT.md: +Underrun
- GRILL started; map fresh (graph mtime 14:09:42, HEAD 14:09:31)

## Next briefs (draft)
- 2.1 (haiku, general-purpose), after W1 is verified.
  - Before launch: ask the user for a music folder of 4+ minutes and warn that audio will play out loud.
  - Steps: `pnpm build` → `cargo build --release --manifest-path engine/Cargo.toml` → `node scripts/bench/bench.mjs app <scratchpad>/bench-profile <folder> --out <scratchpad>/baseline.json [--ozone-platform=x11 if Wayland]`.
  - Write docs/PERFORMANCE.md with:
    - machine info (CPU model, cores, kernel, audio server via `pactl info`);
    - the command used;
    - a table per scenario;
    - raw JSON in an appendix.
  - No interpretation beyond the numbers.
