# Architecture

Overhead is one Next.js application. The server does one job: it supplies orbital elements while keeping CelesTrak's rules. Everything a visitor sees is computed in their browser, because it depends on their clock, their place and their graphics card, and because their place should stay there.

```mermaid
flowchart LR
  CT[CelesTrak<br>GP elements, CSV]

  subgraph Server
    R[/api/elements<br>route handler/] --> S[elements-service<br>two-hour slots]
    H[/api/health/] --> S
    S --> M[(shared data cache<br>one record per slot)]
    M -.->|unused slot only| C[celestrak client<br>parse, validate]
    S --> F[(data/snapshot)]
  end
  C --> CT

  subgraph Browser
    P[CatalogueProvider] --> E[PropagationEngine]
    E <-->|transferred buffers| W1[propagation worker<br>SGP4, TEME to ECEF]
    E --> K[KeyframePipeline]
    K --> G[satellites: 1 draw call<br>interpolated in the shader]
    K --> X[picking, labels, markers]
    P --> T[TonightProvider] <--> W2[passes worker]
    T --> U[pass list, time strip]
    Z[(Zustand store<br>clock, selection, filters, place)] --> G & X & T & U
    Z <-->|not the place| URL[address bar]
  end
  R -->|JSON, CDN-cached| P
```

## Where things live

| Folder | Holds | Depends on |
| --- | --- | --- |
| `src/core` | Orbits, frames, sun, passes, interpolation, picking, clock, URL. Pure functions, no React, no Three.js. | satellite.js |
| `src/server` | CelesTrak client, slot service, snapshot, schemas, logging | `core` |
| `src/workers` | Two thin workers and their message types | `core` |
| `src/state` | UI state | `core` |
| `src/features` | What the visitor sees, one folder a feature | all of the above |
| `src/ui` | Buttons, combobox, icons | nothing |

The page itself is static. Below the title there is nothing worth rendering on the server: it would be wrong as soon as the visitor's clock ticked.

## One frame

1. `FrameStart` reads the simulated time from the clock, places the sun, and tells the pipeline.
2. The pipeline checks that two keyframes surround that time and orders the next one early.
3. `Satellites` uploads a keyframe only if it is new, then sets four Hermite weights. The vertex shader does the rest for all satellites.
4. Labels and markers sample the same two keyframes on the CPU, so they sit on their dots.

React renders none of this. It renders text, a few times a second.

## State

| State | Kept in | Why |
| --- | --- | --- |
| Catalogue | `CatalogueProvider` | Server state: loaded once, immutable |
| Time, selection, filters, panel | Zustand | Read by React and by the frame loop, which cannot use hooks |
| Same, shareable part | Address bar | Written from the store, read once at the start |
| Place | Zustand and `localStorage` | Personal, so never in a URL or a request |
| Positions | Typed arrays in the pipeline | Change every frame |

The clock is not a counter. It is an anchor and a rate, and the time is worked out when asked ([core/clock.ts](../src/core/clock.ts)). It cannot drift, and a tab that slept is right when it wakes.

## The data route

`GET /api/elements` is described by [openapi.json](openapi.json), which is generated from the Zod schemas that validate the data; a test fails if they differ. The route takes no input that reaches CelesTrak. [ADR 2](adr/0002-slots-for-upstream-requests.md) explains when it may ask for more.

What the visitor gets, in order of preference: this slot's or the last slot's data; the newest from the past day; the snapshot. The status and age travel with the data and are always on screen.
