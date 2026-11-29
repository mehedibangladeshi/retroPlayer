# Performance

## How to run

```sh
pnpm build
cargo build --release --manifest-path engine/Cargo.toml
rm -rf <throwaway-profile> && mkdir -p <throwaway-profile>
node scripts/bench/bench.mjs app <throwaway-profile> "<audio folder>" --ozone-platform=x11 --out <out.json>
```

- Prerequisites: `pnpm build` and `cargo build --release` must have run first.
- Linux only. It needs an audio device and plays audio out loud (about 5 minutes).
- Use a fresh, empty profile directory each run.
- Close any other running instance of the app (including `pnpm dev`) before benchmarking.

## Baseline (2026-11-21, dbd84ac + uncommitted underrun counter)

Machine:

- CPU: Intel(R) Core(TM) i5-6300HQ CPU @ 2.30GHz, 4 CPU(s)
- Kernel: 7.2.6-1-cachyos
- Audio: PulseAudio (on PipeWire 1.6.8), default sample spec float32le 2ch 48000Hz

CPU % is summed per process type (main, renderer, gpu, utility, sidecar). 100 % is one full core.

| scenario | CPU % main / renderer / gpu / utility / sidecar / total | RSS MB total | sidecar RSS MB | underruns |
|---|---|---|---|---|
| idle-player | 0.2 / 0.6 / 0.0 / 0.0 / 2.4 / 3.2 | 1248.8 | 26.6 | n/a |
| play-player | 5.2 / 24.9 / 19.1 / 0.0 / 5.9 / 55.1 | 1143.9 | 26.6 | 0 |
| play-all | 4.1 / 41.6 / 46.0 / 0.0 / 4.9 / 96.6 | 1362.4 | 26.6 | 0 |
| play-power-minimized | 4.4 / 18.5 / 17.3 / 0.0 / 5.2 / 45.5 | 1271.1 | 26.6 | 0 |
| play-all-contention | 2.1 / 9.2 / 8.5 / 0.0 / 2.1 / 22.0 | 1192.3 | 19.1 | 0 |

Window fps / longFrames per scenario:

| scenario | window | fps | longFrames |
|---|---|---|---|
| idle-player | player | 60.0 | 0 |
| play-player | player | 60.1 | 0 |
| play-all | power | 59.2 | 4 |
| play-all | rack | 59.9 | 1 |
| play-all | album | 59.8 | 2 |
| play-all | playlist | 59.9 | 1 |
| play-all | player | 59.8 | 1 |
| play-power-minimized | power | 60.0 | 0 |
| play-power-minimized | rack | 60.0 | 0 |
| play-power-minimized | album | 60.0 | 0 |
| play-power-minimized | playlist | 60.0 | 0 |
| play-power-minimized | player | 60.3 | 0 |
| play-all-contention | power | 60.0 | 0 |
| play-all-contention | rack | 60.0 | 0 |
| play-all-contention | album | 60.0 | 0 |
| play-all-contention | playlist | 60.0 | 0 |
| play-all-contention | player | 59.4 | 0 |

## Raw baseline JSON

```json
[
  {
    "scenario": "idle-player",
    "cpuPct": {
      "main": 0.16648907831646245,
      "renderer": 0.6326584976025573,
      "gpu": 0.03329781566329249,
      "utility": 0,
      "sidecar": 2.3641449120937668,
      "total": 3.1965903036760794
    },
    "rssMB": {
      "main": 171.5625,
      "renderer": 720.9765625,
      "gpu": 119.08984375,
      "utility": 210.6640625,
      "sidecar": 26.5546875,
      "total": 1248.84765625
    },
    "frames": {
      "player": {
        "fps": 60.00259147405036,
        "longFrames": 0
      }
    },
    "underruns": null
  },
  {
    "scenario": "play-player",
    "cpuPct": {
      "main": 5.1904841124604895,
      "renderer": 24.920978206621193,
      "gpu": 19.131592081184497,
      "utility": 0,
      "sidecar": 5.855930793545167,
      "total": 55.09898519381135
    },
    "rssMB": {
      "main": 173.6484375,
      "renderer": 602.42578125,
      "gpu": 130.5234375,
      "utility": 210.73046875,
      "sidecar": 26.56640625,
      "total": 1143.89453125
    },
    "frames": {
      "player": {
        "fps": 60.110819947590585,
        "longFrames": 0
      }
    },
    "underruns": 0
  },
  {
    "scenario": "play-all",
    "cpuPct": {
      "main": 4.096722621902478,
      "renderer": 41.60005329070077,
      "gpu": 45.963229416466824,
      "utility": 0.033306687982946975,
      "sidecar": 4.862776445510258,
      "total": 96.55608846256328
    },
    "rssMB": {
      "main": 173.734375,
      "renderer": 790.78515625,
      "gpu": 160.55859375,
      "utility": 210.73046875,
      "sidecar": 26.56640625,
      "total": 1362.375
    },
    "frames": {
      "power": {
        "fps": 59.21887014789748,
        "longFrames": 4
      },
      "rack": {
        "fps": 59.86649771010653,
        "longFrames": 1
      },
      "album": {
        "fps": 59.76750440785348,
        "longFrames": 2
      },
      "playlist": {
        "fps": 59.86652056977787,
        "longFrames": 1
      },
      "player": {
        "fps": 59.76452776062309,
        "longFrames": 1
      }
    },
    "underruns": 0
  },
  {
    "scenario": "play-power-minimized",
    "cpuPct": {
      "main": 4.426545962856953,
      "renderer": 18.538241363243024,
      "gpu": 17.30679624575651,
      "utility": 0,
      "sidecar": 5.192038873726952,
      "total": 45.46362244558345
    },
    "rssMB": {
      "main": 173.04296875,
      "renderer": 717.734375,
      "gpu": 144.484375,
      "utility": 209.234375,
      "sidecar": 26.56640625,
      "total": 1271.0625
    },
    "frames": {
      "power": {
        "fps": 59.96613208486901,
        "longFrames": 0
      },
      "rack": {
        "fps": 59.96672942254633,
        "longFrames": 0
      },
      "album": {
        "fps": 59.96672942254633,
        "longFrames": 0
      },
      "playlist": {
        "fps": 59.96658578304623,
        "longFrames": 0
      },
      "player": {
        "fps": 60.32912224113733,
        "longFrames": 0
      }
    },
    "underruns": 0
  },
  {
    "scenario": "play-all-contention",
    "cpuPct": {
      "main": 2.095250764932819,
      "renderer": 9.179193827324731,
      "gpu": 8.547292802979912,
      "utility": 0,
      "sidecar": 2.128508713582546,
      "total": 21.95024610882001
    },
    "rssMB": {
      "main": 169.23828125,
      "renderer": 678.97265625,
      "gpu": 124.6796875,
      "utility": 200.2421875,
      "sidecar": 19.12890625,
      "total": 1192.26171875
    },
    "frames": {
      "power": {
        "fps": 59.96581948289485,
        "longFrames": 0
      },
      "rack": {
        "fps": 59.9664188054689,
        "longFrames": 0
      },
      "album": {
        "fps": 59.966873540739485,
        "longFrames": 0
      },
      "playlist": {
        "fps": 59.96701814002299,
        "longFrames": 0
      },
      "player": {
        "fps": 59.3815917065711,
        "longFrames": 0
      }
    },
    "underruns": 0
  }
]
```

## After fixes (2026-11-21)

Fixes measured in this run:

- The power-deck animation loops sleep when settled, and the seek bar no longer re-renders React every frame.
- Main skips position and levels events for hidden or minimized windows.
- The engine worker waits 250 ms instead of 5 ms when not playing, and the levels FFT stops when not playing.

Same machine and method as the baseline. CPU % is summed per process type. 100 % is one full core.

| scenario | CPU % main / renderer / gpu / utility / sidecar / total | RSS MB total | sidecar RSS MB | underruns |
|---|---|---|---|---|
| idle-player | 0.2 / 0.4 / 0.0 / 0.0 / 1.1 / 1.8 | 1241.7 | 25.8 | n/a |
| play-player | 4.2 / 41.0 / 49.6 / 0.0 / 5.4 / 100.2 | 1253.9 | 25.8 | 2 |
| play-all | 3.7 / 37.1 / 42.2 / 0.0 / 4.5 / 87.5 | 1249.0 | 25.8 | 1 |
| play-power-minimized | 4.4 / 18.8 / 17.5 / 0.0 / 5.3 / 45.9 | 1251.5 | 25.8 | 1 |
| play-all-contention | 1.9 / 8.7 / 8.2 / 0.0 / 2.2 / 20.9 | 1260.1 | 25.8 | 4 |

Window fps / longFrames per scenario:

| scenario | window | fps | longFrames |
|---|---|---|---|
| idle-player | power | 59.9 | 1 |
| idle-player | player | 59.9 | 1 |
| play-player | power | 59.6 | 3 |
| play-player | player | 60.3 | 0 |
| play-all | power | 58.6 | 2 |
| play-all | rack | 60.0 | 0 |
| play-all | album | 59.8 | 2 |
| play-all | playlist | 60.0 | 0 |
| play-all | player | 60.0 | 2 |
| play-power-minimized | power | 60.0 | 0 |
| play-power-minimized | rack | 59.9 | 1 |
| play-power-minimized | album | 59.8 | 2 |
| play-power-minimized | playlist | 59.9 | 1 |
| play-power-minimized | player | 59.6 | 3 |
| play-all-contention | power | 60.0 | 0 |
| play-all-contention | rack | 60.0 | 0 |
| play-all-contention | album | 59.9 | 1 |
| play-all-contention | playlist | 60.0 | 0 |
| play-all-contention | player | 57.4 | 1 |

## Before / after

Total CPU % per scenario, one row each. Renderer + gpu and sidecar columns show before → after (change). Single runs each.

| scenario | total before | total after | change (points) | renderer + gpu before → after (change) | sidecar before → after (change) |
|---|---|---|---|---|---|
| idle-player | 3.2 | 1.8 | -1.4 | 0.6 → 0.4 (-0.2) | 2.4 → 1.1 (-1.3) |
| play-player [*](#play-player-outlier) | 55.1 | 100.2 | +45.1 | 44.0 → 90.6 (+46.6) | 5.9 → 5.4 (-0.5) |
| play-all | 96.6 | 87.5 | -9.1 | 87.6 → 79.3 (-8.3) | 4.9 → 4.5 (-0.4) |
| play-power-minimized | 45.5 | 45.9 | +0.4 | 35.8 → 36.3 (+0.5) | 5.2 → 5.3 (+0.1) |
| play-all-contention | 22.0 | 20.9 | -1.1 | 17.7 → 16.9 (-0.8) | 2.1 → 2.2 (+0.1) |

## Notes

- Single runs, so differences under about 5 points are noise.
- An underrun is a callback that had to play silence while playing. End of track is excluded. A seek while playing can count one.
- Deferred: the reel animation cost in the player window, and audio thread priority. The baseline had no underruns under contention; the after-fix run had 4 (see the table above).

### play-player outlier

The after-fix run reported play-player at 100.2 % total (renderer 41.0 + GPU 49.6). A follow-up diagnosis on the same build could not reproduce it. Two 20 s per-process runs (player visible, 4 side windows hidden, playing):

| run | player renderer % | GPU % | main % | sidecar % | total % |
|---|---|---|---|---|---|
| 1 | 13.9 | 17.0 | 3.9 | 5.1 | about 40 |
| 2 | 13.4 | 17.2 | 3.7 | 5.2 | about 40 |

Hidden windows reported `visibilityState` hidden and 0 rAF callbacks per second, each under 1 % CPU. A profiler showed them about 99 % idle.

Another app instance (its own Electron and a debug engine-sidecar, about 9 % CPU) and a browser were running during all of these runs.

Conclusion: the 100 % after-fix figure is treated as an outlier and is left as recorded. Play-player after the fixes is about 40 % total (renderer about 14, GPU about 17). Close other app instances before future runs.

## Raw after-fix JSON

```json
[
  {
    "scenario": "idle-player",
    "cpuPct": {
      "main": 0.1996207206308015,
      "renderer": 0.399241441261603,
      "gpu": 0.03327012010513358,
      "utility": 0.03327012010513358,
      "sidecar": 1.0979139634694082,
      "total": 1.7633163655720798
    },
    "rssMB": {
      "main": 172.53515625,
      "renderer": 704.859375,
      "gpu": 128.3671875,
      "utility": 210.0859375,
      "sidecar": 25.8125,
      "total": 1241.66015625
    },
    "frames": {
      "power": {
        "fps": 59.866497710106444,
        "longFrames": 1
      },
      "player": {
        "fps": 59.86773407587887,
        "longFrames": 1
      }
    },
    "underruns": null
  },
  {
    "scenario": "play-player",
    "cpuPct": {
      "main": 4.161534107933549,
      "renderer": 40.98278789492959,
      "gpu": 49.605486566567905,
      "utility": 0,
      "sidecar": 5.426640476745348,
      "total": 100.17644904617639
    },
    "rssMB": {
      "main": 171.3515625,
      "renderer": 696.37109375,
      "gpu": 157.81640625,
      "utility": 202.5625,
      "sidecar": 25.83203125,
      "total": 1253.93359375
    },
    "frames": {
      "power": {
        "fps": 59.61311488527474,
        "longFrames": 3
      },
      "player": {
        "fps": 60.31930217669653,
        "longFrames": 0
      }
    },
    "underruns": 2
  },
  {
    "scenario": "play-all",
    "cpuPct": {
      "main": 3.6591045173308494,
      "renderer": 37.09001397112633,
      "gpu": 42.21276029538952,
      "utility": 0,
      "sidecar": 4.490719180360588,
      "total": 87.45259796420729
    },
    "rssMB": {
      "main": 171.73828125,
      "renderer": 686.4609375,
      "gpu": 162.36328125,
      "utility": 202.5625,
      "sidecar": 25.83203125,
      "total": 1248.95703125
    },
    "frames": {
      "power": {
        "fps": 58.60505980311896,
        "longFrames": 2
      },
      "rack": {
        "fps": 59.966873540739584,
        "longFrames": 0
      },
      "album": {
        "fps": 59.76750440785348,
        "longFrames": 2
      },
      "playlist": {
        "fps": 59.966132084868924,
        "longFrames": 0
      },
      "player": {
        "fps": 60.00218551006832,
        "longFrames": 2
      }
    },
    "underruns": 1
  },
  {
    "scenario": "play-power-minimized",
    "cpuPct": {
      "main": 4.355053191489362,
      "renderer": 18.81648936170213,
      "gpu": 17.45345744680851,
      "utility": 0,
      "sidecar": 5.319148936170213,
      "total": 45.944148936170215
    },
    "rssMB": {
      "main": 171.703125,
      "renderer": 705.30078125,
      "gpu": 146.109375,
      "utility": 202.56640625,
      "sidecar": 25.83203125,
      "total": 1251.51171875
    },
    "frames": {
      "power": {
        "fps": 59.96613208486901,
        "longFrames": 0
      },
      "rack": {
        "fps": 59.86652056977787,
        "longFrames": 1
      },
      "album": {
        "fps": 59.76690905468672,
        "longFrames": 2
      },
      "playlist": {
        "fps": 59.86711691519991,
        "longFrames": 1
      },
      "player": {
        "fps": 59.60568546538282,
        "longFrames": 3
      }
    },
    "underruns": 1
  },
  {
    "scenario": "play-all-contention",
    "cpuPct": {
      "main": 1.896018361440974,
      "renderer": 8.681768286598144,
      "gpu": 8.18281608621894,
      "utility": 0,
      "sidecar": 2.162126201643216,
      "total": 20.922728935901276
    },
    "rssMB": {
      "main": 171.78515625,
      "renderer": 713.86328125,
      "gpu": 146.078125,
      "utility": 202.56640625,
      "sidecar": 25.83203125,
      "total": 1260.125
    },
    "frames": {
      "power": {
        "fps": 59.96627520629004,
        "longFrames": 0
      },
      "rack": {
        "fps": 59.966873540739485,
        "longFrames": 0
      },
      "album": {
        "fps": 59.86649771010653,
        "longFrames": 1
      },
      "playlist": {
        "fps": 59.96627520628987,
        "longFrames": 0
      },
      "player": {
        "fps": 57.433377282352446,
        "longFrames": 1
      }
    },
    "underruns": 4
  }
]
```
