# Credits

## Data and images

| What | Source | Terms |
| --- | --- | --- |
| Orbital elements, including `data/snapshot/` | [CelesTrak](https://celestrak.org/), Dr. T.S. Kelso, from data of the US Space Force published on [Space-Track.org](https://www.space-track.org/) | Space-Track's documentation gives "express blanket approval for transfer/redistribution of basic SSA data", which includes these element sets, "conditioned on appropriate citation". Fetched as CelesTrak's [usage policy](https://celestrak.org/usage-policy.php) asks. Read on 22 December 2026. |
| Day map, `public/earth/day-*` | [Blue Marble: Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/), December 2004, NASA Earth Observatory (Reto Stöckli) | NASA imagery, not copyrighted. Resized. |
| Night lights, `public/earth/night-*` | [Black Marble 2016](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/), greyscale, NASA Earth Observatory (Joshua Stevens, Suomi NPP VIIRS data from Miguel Román) | NASA imagery, not copyrighted. Resized. |
| Stars, `public/data/stars.json` | Bright Star Catalogue, 5th edition (Hoffleit and Warren, 1991), from [NASA HEASARC](https://heasarc.gsfc.nasa.gov/W3Browse/star-catalog/bsc5p.html) | Public. Stars to magnitude 6. |
| Cities, `public/data/cities.json` | [Natural Earth](https://www.naturalearthdata.com/), populated places | Public domain |
| Verification values, `tests/reference/SGP4-VER.TLE` and `tcppver.out` | Vallado, Crawford, Hujsak and Kelso, [Revisiting Spacetrack Report #3](https://celestrak.org/publications/AIAA/2006-6753/), AIAA 2006-6753 | Published for checking SGP4 implementations |
| Verification values, `tests/reference/skyfield.json` | Calculated with [Skyfield](https://rhodesmill.org/skyfield/) (MIT) and the JPL DE421 ephemeris | Made for this project |

NASA does not endorse this project.

## Software

Next.js, React, Three.js, React Three Fiber, satellite.js, Zustand, Zod and Tailwind CSS (all MIT); [tz-lookup](https://github.com/photostructure/tz-lookup) (CC0); the [Overpass](https://github.com/RedHatOfficial/Overpass) typeface (SIL Open Font Licence 1.1).
