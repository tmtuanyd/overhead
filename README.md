# Overhead

A live 3D globe of every active satellite, and what will pass over you tonight.

**Live demo: <https://overhead-sable.vercel.app>**

![London at dusk, with a bright rocket stage selected: its orbit, ground track, the area that can see it, and its path across the local sky](docs/screenshot.jpg)

- **About 17,000 satellites in their real positions**, computed in your browser from CelesTrak's public orbital data, over an Earth lit by the sun as it is right now.
- **Point at or choose any of them** for its name, altitude, speed, orbit and ground track. Search by name or catalogue number; filter by group and orbit.
- **Tonight over you.** Give it a place and it lists the passes worth going outside for: when, where to look, how high, and whether the satellite will be sunlit while your sky is dark. Your location never leaves the browser.
- **Move through time**: pause, speed up to 900 times, drag along the day, or jump to a date. It says when you are not live, and when a time is too far from the data to be trusted.
- **Share what you see.** The address holds the satellite, time and filters, but not your place.

A personal project. No accounts, keys or environment variables.

## Run it

Node 22.12 or newer; built with 26.

```bash
npm install
npm run dev        # http://localhost:3000, on the saved data
npm test           # unit tests, including positions and passes against published values
npx playwright install chromium
npm run build && npm run e2e
```

Development and tests use the snapshot in `data/snapshot`, so working on the app never downloads from CelesTrak. `npm run build && npm start` uses live data, at most once every two hours. Set `OVERHEAD_SOURCE=snapshot` or `live` to override either.

## How it works

One API route hands the browser the orbital elements. A Web Worker runs SGP4 over the whole catalogue every 30 simulated seconds, less often at higher speeds, and passes the result to the GPU, which works out the frames in between. A second worker finds passes. Details and a diagram are in [docs/architecture.md](docs/architecture.md).

## Decisions worth a look

| Decision | Gained | Cost |
| --- | --- | --- |
| [The GPU interpolates between keyframes](docs/adr/0003-keyframes-from-a-worker.md) | The main thread computes no orbits, whatever the frame rate | A jump in time shows the old positions for a moment |
| [Two-hour slots decide when to call CelesTrak](docs/adr/0002-slots-for-upstream-requests.md) | Its rules hold under any traffic, failures and restarts included | Data is up to four hours old by design |
| [The scene is Earth-fixed](docs/adr/0001-earth-fixed-scene.md) | One frame for drawing, passes and picking | Orbits and stars must turn instead |
| [Picking runs on the CPU](docs/adr/0004-picking-on-the-cpu.md) | No GPU stall, bigger targets for fingers, testable | Work grows with the catalogue: 0.2 ms today |
| [A dated snapshot is in the repository](docs/adr/0005-snapshot-in-the-repository.md) | The app always works, offline tests | About 1 MB in git each time it is refreshed |

Test results, measurements, security notes and known limits are in [docs/quality.md](docs/quality.md). The work as tasks is in [docs/tasks.md](docs/tasks.md).

## Known limits

- SGP4 with public elements is good to about a kilometre when fresh and drifts by a few kilometres a day. Fine for looking up, never for anything that matters.
- "Visible" means sunlit, above 10 degrees, and in a dark sky. It knows nothing about clouds, city light or how bright an object is beyond CelesTrak's list of the brightest.
- The map has no clouds, because it has no live ones to show. The air at the edge of the Earth is drawn about eight times thicker than it is.
- Planned manoeuvres are not in the data. A satellite that has just moved can be minutes off.

## Credits

Orbital data from [CelesTrak](https://celestrak.org/) and [Space-Track.org](https://www.space-track.org/); Earth images from NASA. Everything borrowed, with its licence, is in [CREDITS.md](CREDITS.md).

Ideas came from [Perigee](https://github.com/dlamarre-dev/Perigee) (one points object, SGP4 in workers) and [KeepTrack](https://keeptrack.space/) (separate workers for positions and orbits). No code was taken from either.

Code under the [MIT licence](LICENSE).
