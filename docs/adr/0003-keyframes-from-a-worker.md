# 3. Propagate keyframes in a worker and interpolate on the GPU

**Status:** accepted

## Context

About 17,000 satellites must move smoothly at up to 900 times real speed, on phones too. Propagating all of them takes about 10 ms on a fast laptop, more than half of a 60 Hz frame before anything is drawn.

## Options

1. **SGP4 on the main thread each frame.** Simple, and too slow.
2. **SGP4 on the GPU.** The algorithm needs double precision and has long branches for deep-space orbits. A great deal of work to make right, and hard to check.
3. **A worker produces positions every frame.** Frees the main thread but uploads 200 KB or more a frame, and a late answer is a visible stutter.
4. **A worker produces keyframes of position and velocity; the shader draws a cubic Hermite curve between two of them.**

satellite.js also offers WebAssembly for the propagation itself.

## Decision

Option 4. Because velocity is known, not guessed, the curve is far better than a straight line: tests hold it within 10 m of SGP4 with keyframes 30 s apart, and within 500 m at 300 s, which is used only above 60 times speed. A keyframe is a `Float32Array` transferred without copying and handed back for reuse. Each step uploads one keyframe, because the curve does not care which of the two is older.

The JavaScript SGP4 stays. A keyframe is needed at most about three times a second and takes roughly 10 ms in the worker, so faster code would change nothing a visitor can notice. It would add a WebAssembly file and `wasm-unsafe-eval` to the security policy. The library's threaded build also starts workers from its own file, which hung the Turbopack build, so both builds are aliased to an empty module.

## Costs

- After a jump in time, the old positions stay on screen until two keyframes arrive, usually a few tens of milliseconds.
- The interpolation exists twice, in GLSL and in TypeScript. Only the TypeScript one has unit tests. The other was compared with it by measuring drawn dots (see [quality.md](../quality.md)), which no automated test repeats.
- While the time slider is dragged, one request at a time is outstanding and intermediate positions are skipped.

## Revisit when

The catalogue includes debris (over 30,000 objects) or a target device takes more than about 100 ms a keyframe. Then try the WebAssembly build first.
