# 1. Draw the scene in Earth-fixed coordinates

**Status:** accepted

## Context

SGP4 returns positions in TEME, a frame that does not turn with the Earth. Cities, ground tracks and observers live on the turning Earth. Three.js, for its part, assumes y is up. Mixing conventions is the classic source of satellites drawn over the wrong continent.

## Options

1. **Inertial scene, turning Earth.** Looks natural for orbits, but every place, track, footprint and pass needs a conversion, and the ground slides under a visitor looking at their city.
2. **Earth-fixed scene (ECEF).** The Earth and every place stand still. Satellites are converted once, in the worker.
3. **Convert ECEF to Three.js's y-up axes.** Conventional for Three.js, but it adds a third frame.

## Decision

Option 2, with z up and one unit equal to the Earth's equatorial radius. TEME becomes ECEF in one function, `stateAt`, by turning through Greenwich mean sidereal time and removing the Earth's rotation from the velocity. The camera's up vector is set to z. The globe is the WGS84 ellipsoid laid out by geodetic latitude, as the maps are.

## Costs

- Orbits only close on themselves in the inertial frame, so the orbit line and the stars are turned by sidereal time each frame.
- UT1-UTC and polar motion are ignored. Against Skyfield, which models them, the largest difference found is 43 m in low orbit and 272 m at geostationary height, below SGP4's own error.

## Revisit when

The scene shows the Moon or other planets, or data precise to metres.
