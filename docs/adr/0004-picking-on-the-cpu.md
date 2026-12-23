# 4. Pick satellites on the CPU, in screen space

**Status:** accepted

## Context

Any of 17,000 moving dots, two pixels wide, must answer to a mouse and to a finger. Their positions exist only on the GPU.

## Options

1. **Three.js raycasting.** Would test the raw buffers, which hold keyframes, not positions.
2. **Render satellite numbers to a hidden target and read one pixel back.** The usual answer. Reading back stalls the pipeline unless done asynchronously, a second pass is needed, and a two-pixel dot is still a two-pixel target unless a neighbourhood is searched.
3. **Repeat the interpolation on the CPU, project, and take the nearest dot within a radius.**

## Decision

Option 3. It is one loop over typed arrays that the pipeline already holds: 0.2 ms for the whole catalogue. The radius is 12 pixels for a mouse and 24 for a finger. Satellites behind the Earth are skipped with a ray and sphere test, done only for candidates.

It runs every frame while a mouse rests on the globe, since the satellites move even when the mouse does not.

## Costs

- Work grows with the number of satellites. A spatial index would fix that but would need rebuilding every frame.
- It must agree with the shader; see ADR 3.

## Revisit when

There are several hundred thousand objects.
