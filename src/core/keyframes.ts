import type { Vec3 } from './vec3';

/**
 * The worker produces keyframes: position and velocity of every satellite at one moment,
 * six floats each, in scene units and scene units per second. Between two keyframes the
 * GPU, and the picking code on the CPU, use the same cubic Hermite curve.
 */
export const FLOATS_PER_SATELLITE = 6;

/**
 * Simulated milliseconds between keyframes. A cubic through both positions and both
 * velocities is wrong by at most (w*h)^4 / 384 of the orbit radius, so a low orbit
 * (w = 0.0012 rad/s) stays within centimetres at 30 s, half a metre at 60 s and 0.3 km at 300 s.
 * All are far below a pixel, so faster playback can use wider steps and still ask the
 * worker for only a few keyframes a second.
 */
export function keyframeStep(speed: number): number {
  if (speed <= 10) return 30_000;
  if (speed <= 60) return 60_000;
  return 300_000;
}

/** Hermite basis weights at s in [0, 1] for a span of `seconds`. */
export function hermiteWeights(s: number, seconds: number): readonly [number, number, number, number] {
  const s2 = s * s;
  const s3 = s2 * s;
  return [
    2 * s3 - 3 * s2 + 1,
    (s3 - 2 * s2 + s) * seconds,
    3 * s2 - 2 * s3,
    (s3 - s2) * seconds,
  ];
}

export interface Keyframe {
  readonly time: number;
  readonly data: Float32Array;
}

/** SGP4 had no answer for this satellite; the worker writes zeros, the Earth's centre. */
export function isMissing(data: Float32Array, index: number): boolean {
  const o = index * FLOATS_PER_SATELLITE;
  return data[o] === 0 && data[o + 1] === 0 && data[o + 2] === 0;
}

/** Works whichever keyframe is the earlier one: the curve is symmetric. */
export function sampleKeyframes(
  a: Keyframe,
  b: Keyframe,
  time: number,
  index: number,
): Vec3 | null {
  if (isMissing(a.data, index) || isMissing(b.data, index)) return null;
  const span = b.time - a.time;
  const [pa, va, pb, vb] = hermiteWeights(span === 0 ? 0 : (time - a.time) / span, span / 1000);
  const o = index * FLOATS_PER_SATELLITE;
  const at = (axis: 0 | 1 | 2): number =>
    pa * a.data[o + axis] +
    va * a.data[o + 3 + axis] +
    pb * b.data[o + axis] +
    vb * b.data[o + 3 + axis];
  return { x: at(0), y: at(1), z: at(2) };
}
