import { FLOATS_PER_SATELLITE, hermiteWeights, isMissing, type Keyframe } from './keyframes';
import type { Vec3 } from './vec3';

export interface PickView {
  /** Column-major view-projection matrix, as Three.js stores it. */
  readonly viewProjection: ArrayLike<number>;
  readonly camera: Vec3;
  readonly width: number;
  readonly height: number;
}

/** Does the unit sphere hide the point from the camera? Both in Earth radii. */
export function isBehindEarth(camera: Vec3, x: number, y: number, z: number): boolean {
  const dx = x - camera.x;
  const dy = y - camera.y;
  const dz = z - camera.z;
  const a = dx * dx + dy * dy + dz * dz;
  const halfB = dx * camera.x + dy * camera.y + dz * camera.z;
  const c = camera.x * camera.x + camera.y * camera.y + camera.z * camera.z - 1;
  const discriminant = halfB * halfB - a * c;
  if (discriminant <= 0) return false;
  const nearest = (-halfB - Math.sqrt(discriminant)) / a;
  return nearest > 0 && nearest < 1;
}

/**
 * The visible satellite nearest the pointer, within `radius` CSS pixels, or -1.
 *
 * Runs over every satellite in screen space with the same interpolation as the shader.
 * That is a few hundred thousand multiplications, well under a frame, and unlike reading
 * an ID buffer back from the GPU it never stalls the pipeline, gives touch a larger target
 * than the drawn dot, and can be tested without a GPU.
 */
export function pickNearest(
  view: PickView,
  a: Keyframe,
  b: Keyframe,
  time: number,
  shown: Uint8Array,
  pointerX: number,
  pointerY: number,
  radius: number,
): number {
  const m = view.viewProjection;
  const span = b.time - a.time;
  const [pa, va, pb, vb] = hermiteWeights(span === 0 ? 0 : (time - a.time) / span, span / 1000);
  // Compare in normalised device coordinates scaled to pixels, measured from the centre.
  const halfWidth = view.width / 2;
  const halfHeight = view.height / 2;
  const targetX = pointerX - halfWidth;
  const targetY = halfHeight - pointerY;

  let best = -1;
  let bestDistance = radius * radius;
  const p = a.data;
  const q = b.data;
  for (let i = 0; i < shown.length; i++) {
    if (shown[i] === 0) continue;
    const o = i * FLOATS_PER_SATELLITE;
    const x = pa * p[o] + va * p[o + 3] + pb * q[o] + vb * q[o + 3];
    const y = pa * p[o + 1] + va * p[o + 4] + pb * q[o + 1] + vb * q[o + 4];
    const z = pa * p[o + 2] + va * p[o + 5] + pb * q[o + 2] + vb * q[o + 5];
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (w <= 0) continue;
    const dx = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w) * halfWidth - targetX;
    const dy = ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * halfHeight - targetY;
    const distance = dx * dx + dy * dy;
    if (distance >= bestDistance) continue;
    if (isMissing(p, i) || isMissing(q, i) || isBehindEarth(view.camera, x, y, z)) continue;
    best = i;
    bestDistance = distance;
  }
  return best;
}
