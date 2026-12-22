import type { Vec3 } from './vec3';

export interface Star {
  /** Unit vector in the inertial frame (J2000 axes; precession since then is under 0.4 degrees). */
  readonly direction: Vec3;
  readonly magnitude: number;
  /** B-V: about -0.3 for blue stars, 1.5 or more for red ones. */
  readonly colorIndex: number;
}

/** Reads the flat integer list written by scripts/build-static-assets.py. Brightest first. */
export function decodeStars(flat: readonly number[]): Star[] {
  const stars: Star[] = [];
  for (let i = 0; i + 3 < flat.length; i += 4) {
    const ra = (flat[i] / 100) * (Math.PI / 180);
    const dec = (flat[i + 1] / 100) * (Math.PI / 180);
    stars.push({
      direction: {
        x: Math.cos(dec) * Math.cos(ra),
        y: Math.cos(dec) * Math.sin(ra),
        z: Math.sin(dec),
      },
      magnitude: flat[i + 2] / 100,
      colorIndex: flat[i + 3] / 100,
    });
  }
  return stars;
}

let stars: Promise<Star[]> | undefined;

/** Shared by the globe's background and the sky charts. A failure may be retried. */
export function loadStars(): Promise<Star[]> {
  stars ??= fetch('/data/stars.json')
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json() as Promise<number[]>;
    })
    .then(decodeStars)
    .catch((error: unknown) => {
      stars = undefined;
      throw error;
    });
  return stars;
}
