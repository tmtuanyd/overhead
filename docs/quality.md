# Quality

## Test strategy

The risk in this project is a number that looks right and is not. So the calculations are tested against other people's answers, not against this code's own output.

| Level | What it proves | Command |
| --- | --- | --- |
| Reference tests | Positions, sun and passes agree with independent sources | `npm test` |
| Unit tests | Clock, interpolation, picking, address, request slots, parsing | `npm test` |
| End-to-end | The main flow, WebGL missing, failed load, accessibility, on a desktop and a phone size | `npm run e2e` |

Any console error fails an end-to-end test. All of them use the snapshot, and those that check passes a fixed time, so the sky does not change under them.

### Agreement with references

| Compared with | Quantity | Largest difference |
| --- | --- | --- |
| Vallado et al., AIAA 2006-6753 | TEME position, over 600 points, all orbit types | under 1 m |
| Skyfield, which also models polar motion and UT1 | Earth-fixed position | 43 m low orbit, 112 m GPS, 272 m geostationary |
| Skyfield with JPL DE421 | Height of the sun | 0.0016° |
| Skyfield | 51 passes | rise and set 0.23 s, peak 0.11 s, height 0.004° |

This shows that the calculation is right, not that the elements are. Elements are off by about a kilometre when new, and drift.

## Performance

Measured on an Apple M4 Pro with Node 26 and headless Chromium using the GPU, on localhost, with 17,084 satellites. Phones are slower, and none was measured.

| What | Result | How |
| --- | --- | --- |
| One keyframe: SGP4 and frame change for all | median 10.3 ms, 95th percentile 11.8 ms | `npm run bench`, 60 runs after warm-up |
| Same, in the browser's worker | median 8.3 ms, slowest 21 ms over 30 keyframes; the very first about 41 ms | 10 s at 900 times; `sgp4:` entries in the performance panel |
| Pick the satellite under the pointer | median 0.22 ms | `npm run bench` |
| 24 hours of passes for the 155 brightest | median 217 ms, in a worker | `npm run bench` |
| Largest Contentful Paint | 390 to 470 ms desktop; 445 to 485 ms at 390 px with the CPU slowed four times | Production build, no network delay |
| Layout shift | 0 | Same |
| Longest main-thread task while loading | 85 ms desktop, about 230 ms slowed four times | Same |
| JavaScript, compressed | 516 KB, half of it Three.js | `npm run budget`, limit 600 KB in CI |
| Element data | 867 KB compressed, 2.5 MB raw | As arrays. As objects it was 1,022 KB and 5.4 MB, over the response limit of some hosts. |

Frame rate is not given: a headless browser does not measure it honestly.

### The shader against the CPU

The interpolation exists in GLSL and in TypeScript. To compare them, Hubble was drawn alone at three pixels to one, the same view was captured without it, and the centre of the difference was compared with the CPU's position. In the eleven views where Hubble was in front of the Earth, six at normal speed and five at 900 times, they differed by at most 0.06 CSS pixels. This was done once by hand, not in CI.

## Security

There are no accounts, no database, no uploads and no secrets. What is left:

| Threat | Answer |
| --- | --- |
| Visitors make this site flood CelesTrak | No request parameter reaches it. Permission to ask depends on the clock and the shared record, not on traffic ([ADR 2](adr/0002-slots-for-upstream-requests.md)). |
| CelesTrak sends damaged or hostile data | Every row is checked for type and range; a list that is too short or has over 2% bad rows is refused. Names are only ever rendered as text. |
| A visitor's location leaks | It stays in the browser: in `localStorage`, never in a request, a log or the address. Passes are calculated on the device. |
| A crafted link | Every value in the address is parsed and checked, and dropped if wrong |
| Script injection, framing | Content Security Policy with own origin only, `frame-ancestors 'none'`, `nosniff`, a narrow Permissions Policy |

**Accepted:** the policy allows inline scripts, because Next.js puts its start-up data inline and a nonce would end static serving. The page renders no HTML from outside. There is no rate limiter: the only costly answer is cached in memory and by the CDN, and a limiter needs a shared store.

## Operating it

- `GET /api/health` tells `ok` from `degraded`, with the age of the data. Degraded still serves the site, so do not restart on it.
- Logs are one JSON object a line with a request id, also returned in `X-Request-Id`.
- `upstream.failed` is the event to alert on. CelesTrak expects a person to look before the software tries again and again.

## Known limits

- The live path has downloaded from CelesTrak since 23 December 2026. How it behaves when CelesTrak refuses or fails has been seen only against a simulated one.
- Two server instances can ask in the same second at the start of a slot ([ADR 2](adr/0002-slots-for-upstream-requests.md)).
- A tab left open keeps the elements it started with. Their age is shown and grows.
- Refraction, polar motion, UT1, clouds and brightness are ignored.
- Tested in Chromium only. No real phone, Safari, Firefox or screen reader.
- React Three Fiber logs one deprecation warning about `THREE.Clock`. It comes from the library.

## Left out on purpose

- **Database, accounts, queue.** Nothing here needs them.
- **Automatic retries.** Against CelesTrak's rules.
- **WebAssembly SGP4, a spatial index, a GPU picking pass.** Each solves a problem the measurements above do not show.
- **Clouds.** There is no live source here, and invented ones would mislead someone deciding whether to go outside.
- **Error reporting from browsers.** It needs an outside service.
