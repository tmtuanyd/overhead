import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { MathUtils, PerspectiveCamera, Spherical, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { sunDirection } from '@/core/sun';
import { simTime } from '@/state/store';
import { onViewRequest, type View } from './view';

export const FIELD_OF_VIEW = 35;
const HOME_DISTANCE = 4.15;
const NEAREST = 1.18;
const FARTHEST = 40;
const FLIGHT_SECONDS = 1.1;

/** The scene is z-up, so polar angles are measured from the north pole, not from y. */
const toSpherical = (v: { x: number; y: number; z: number }): Spherical =>
  new Spherical().setFromCartesianCoords(v.y, v.z, v.x);
const fromSpherical = (s: Spherical, out: Vector3): Vector3 => {
  const v = new Vector3().setFromSpherical(s);
  return out.set(v.z, v.x, v.y);
};

/** On a narrow window the width limits how large the globe can be, so stand further back. */
const portraitFactor = (aspect: number): number => Math.max(1, 0.92 / aspect);

/** Parts of the window covered by panels, in CSS pixels. The globe is centred in the rest. */
export interface Insets {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

const prefersReducedMotion = (): boolean =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Starts with the evening edge in view: daylight on one side, city lights on the other. */
function homeDirection(): Vector3 {
  const sun = sunDirection(simTime());
  const longitude = Math.atan2(sun.y, sun.x) + MathUtils.degToRad(62);
  const latitude = MathUtils.degToRad(18);
  return new Vector3(
    Math.cos(latitude) * Math.cos(longitude),
    Math.cos(latitude) * Math.sin(longitude),
    Math.sin(latitude),
  );
}

export function CameraRig({ insets }: { readonly insets: Insets }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const canvas = useThree((state) => state.gl.domElement);
  const flight = useRef<{ from: Spherical; to: Spherical; progress: number } | null>(null);
  const offset = useRef({ x: 0, y: 0, ready: false });

  const controls = useMemo(() => {
    camera.up.set(0, 0, 1);
    const created = new OrbitControls(camera);
    created.enableDamping = true;
    created.dampingFactor = 0.08;
    created.enablePan = false;
    created.minDistance = NEAREST;
    created.maxDistance = FARTHEST;
    created.zoomSpeed = 0.7;
    return created;
  }, [camera]);

  useEffect(() => {
    camera.position
      .copy(homeDirection())
      .multiplyScalar(HOME_DISTANCE * portraitFactor(camera.aspect || window.innerWidth / window.innerHeight));
    controls.connect(canvas);
    controls.update();
    const stop = (): void => {
      flight.current = null;
    };
    controls.addEventListener('start', stop);

    const fly = ({ direction, distance }: View): void => {
      const from = toSpherical(camera.position);
      const to = toSpherical(direction);
      to.radius = Math.min(FARTHEST, distance * portraitFactor(camera.aspect));
      to.phi = MathUtils.clamp(to.phi, 0.25, Math.PI - 0.25);
      // Go round the shorter way.
      to.theta = from.theta + MathUtils.euclideanModulo(to.theta - from.theta + Math.PI, 2 * Math.PI) - Math.PI;
      flight.current = { from, to, progress: prefersReducedMotion() ? 1 : 0 };
    };
    const unsubscribe = onViewRequest(fly);

    const onKeyDown = (event: KeyboardEvent): void => {
      const turn = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      const zoom = { '+': 0.85, '=': 0.85, '-': 1.18 }[event.key];
      if (!turn && !zoom) return;
      event.preventDefault();
      flight.current = null;
      const at = toSpherical(camera.position);
      const step = 0.12 * Math.min(1, at.radius - 0.8);
      if (turn) {
        at.theta += turn[0] * step;
        at.phi = MathUtils.clamp(at.phi + turn[1] * step, 0.05, Math.PI - 0.05);
      }
      at.radius = MathUtils.clamp(at.radius * (zoom ?? 1), NEAREST, FARTHEST);
      fromSpherical(at, camera.position);
    };
    canvas.addEventListener('keydown', onKeyDown);
    return () => {
      canvas.removeEventListener('keydown', onKeyDown);
      controls.removeEventListener('start', stop);
      unsubscribe();
      controls.disconnect();
    };
  }, [camera, canvas, controls]);

  useFrame(({ size }, delta) => {
    const current = flight.current;
    if (current) {
      current.progress = Math.min(1, current.progress + delta / FLIGHT_SECONDS);
      const t = MathUtils.smootherstep(current.progress, 0, 1);
      const { from, to } = current;
      fromSpherical(
        new Spherical(
          // Interpolating the logarithm makes the zoom feel even from far to near.
          Math.exp(MathUtils.lerp(Math.log(from.radius), Math.log(to.radius), t)),
          MathUtils.lerp(from.phi, to.phi, t),
          MathUtils.lerp(from.theta, to.theta, t),
        ),
        camera.position,
      );
      if (current.progress === 1) flight.current = null;
    }
    // Turn more gently close to the ground, where the same angle covers more of the screen.
    controls.rotateSpeed = MathUtils.clamp((camera.position.length() - 1) * 0.32, 0.03, 0.7);
    controls.update();

    const target = { x: (insets.right - insets.left) / 2, y: (insets.bottom - insets.top) / 2 };
    const ease = offset.current.ready && !prefersReducedMotion() ? 1 - Math.exp(-delta * 9) : 1;
    const x = MathUtils.lerp(offset.current.x, target.x, ease);
    const y = MathUtils.lerp(offset.current.y, target.y, ease);
    offset.current = { x, y, ready: true };
    camera.setViewOffset(size.width, size.height, x, y, size.width, size.height);
  });

  return null;
}
