# Technical tasks

The work as it was cut up, in dependency order. "Done" means the check in the last column was run on the code in this repository. FE is the browser, BE the server, CORE the shared pure code.

| # | Goal | Accepted when | Verified by | Status |
| --- | --- | --- | --- | --- |
| CORE-1 | Orbits and frames: SGP4, TEME to ECEF, geodetic position, look angles | Within 1 m of the published SGP4 vectors; near an independent library elsewhere | `positions.test.ts`: Vallado's verification file and Skyfield | Done |
| CORE-2 | Sun, shadow and passes with rise, peak, set and visibility | Times within a second of Skyfield; never "visible" in daylight or shadow | `passes.test.ts`, 51 reference passes | Done |
| CORE-3 | Clock that cannot drift | Live, paused, faster and jumped all follow from one stored anchor | `core.test.ts` | Done |
| CORE-4 | Interpolation between keyframes | Within 10 m of SGP4 at normal speed, 500 m at 900 times | `core.test.ts`, four orbit types | Done |
| BE-1 | Client for CelesTrak that keeps its rules | CSV, compressed, stops at the first response other than 200, rejects a damaged list | `server.test.ts` | Done |
| BE-2 | Two-hour slots with stale and snapshot fallback | Requests at least two hours apart under steady traffic, failures and restarts | `server.test.ts` over simulated days; a production server against a simulated CelesTrak | Done; not yet run against the real one |
| BE-3 | `/api/elements` with one error shape and documented contract | ETag gives 304, CDN headers, request id, OpenAPI matches the schemas | `openapi.test.ts`, manual requests | Done |
| BE-4 | Health and logs | The state of the data can be read without the page; failures are one searchable event | Manual requests | Done; no alert is connected |
| BE-5 | Dated snapshot and its refresh script | Fails without writing anything if a download fails or is too soon | Run against a simulated CelesTrak | Done |
| FE-1 | Worker that produces keyframes in transferred buffers | No orbit calculation on the main thread for the full list; buffers reused | `keyframe-pipeline.test.ts`, performance panel | Done |
| FE-2 | All satellites in one draw call, moved by the vertex shader | Dots match the CPU's positions to within a pixel | Measured on screenshots, see quality.md | Done; not automated |
| FE-3 | Late, abandoned and too many keyframe requests | Late answers dropped; dragging the slider never builds a queue | `keyframe-pipeline.test.ts` | Done |
| FE-4 | Picking by mouse and finger | Nearest within reach, nothing behind the Earth, far below a frame | `core.test.ts`, `npm run bench`, end-to-end test | Done; touch checked only in an emulated phone |
| FE-5 | Earth with true day and night | Light follows the calculated sun; public domain images | Sun checked against Skyfield; looked at on screenshots | Done |
| FE-6 | Time controls | Always clear when not live; warns when data is too far away | End-to-end test | Done |
| FE-7 | Passes over a place | Location asked for only on request and never sent or put in a link | End-to-end test checks the address | Done |
| FE-8 | Shareable address | Restores satellite, time and filters; bad values ignored | `core.test.ts`, end-to-end test | Done |
| FE-9 | Works without WebGL, and after a failed load | Passes still listed; retry works | End-to-end test | Done |
| FE-10 | Keyboard, screen reader, 390 px phone | No faults found by axe in the main views | End-to-end test on two sizes | Done; no real screen reader or phone used |
| FE-11 | Size budget | Under 600 KB of compressed JavaScript | `npm run budget`, in CI | Done, 516 KB |

## Not done

| Goal | Why not |
| --- | --- |
| Run the live path against CelesTrak | Development data was downloaded once, by hand, to respect its limits. The first deployment will be the first live run: watch for `upstream.downloaded` in the logs. |
| Real phones, Safari and Firefox | Not available during the work |
| Predicted brightness | No open, reliable source of standard magnitudes was found |
