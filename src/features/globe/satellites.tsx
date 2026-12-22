import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  ShaderMaterial,
  Vector4,
} from 'three';

import { matchesFilters, ORBIT_TYPES } from '@/core/classify';
import { FLOATS_PER_SATELLITE, hermiteWeights, type Keyframe } from '@/core/keyframes';
import { pickNearest } from '@/core/picking';
import type { Catalogue } from '@/features/catalogue/catalogue-provider';
import { useStore } from '@/state/store';
import { useSceneFrame } from './frame';
import { ORBIT_COLORS } from './palette';

/**
 * Every satellite in one draw call. The buffers hold two keyframes and the vertex shader
 * works out the position between them, so a frame costs the CPU four numbers however many
 * satellites there are.
 */
const vertexShader = /* glsl */ `
  attribute vec3 positionA;
  attribute vec3 velocityA;
  attribute vec3 positionB;
  attribute vec3 velocityB;
  attribute float orbit;
  attribute float shown;
  uniform vec4 weights;
  uniform vec3 sun;
  uniform vec3 colors[4];
  uniform float pixelRatio;
  uniform float emphasis;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    bool missing = dot(positionA, positionA) == 0.0 || dot(positionB, positionB) == 0.0;
    if (shown < 0.5 || missing) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);   // outside the view, so nothing is drawn
      gl_PointSize = 0.0;
      return;
    }
    vec3 p = weights.x * positionA + weights.y * velocityA
           + weights.z * positionB + weights.w * velocityB;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);

    float higher = orbit > 0.5 ? 0.9 : 0.0;   // the few far satellites need a larger dot
    float size = clamp(6.2 / distance(cameraPosition, p), 1.5, 5.0) + higher + emphasis;
    gl_PointSize = pixelRatio * size;

    // Inside the Earth's shadow: behind it as seen from the sun, and within its width.
    float along = dot(p, sun);
    bool dark = along < 0.0 && length(p - along * sun) < 1.0;
    vColor = colors[int(orbit)];
    vAlpha = dark ? 0.36 : 0.95;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float edge = 1.0 - smoothstep(0.32, 0.5, length(gl_PointCoord - 0.5));
    if (edge <= 0.0) discard;
    gl_FragColor = vec4(vColor, vAlpha * edge);
    #include <colorspace_fragment>
  }
`;

const MOUSE_REACH = 12;
const TOUCH_REACH = 24;
/** Moving further than this between press and release turns the globe instead of choosing. */
const DRAG_TOLERANCE = 6;

interface KeyframeSlot {
  readonly buffer: InterleavedBuffer;
  shownKeyframe: Keyframe | null;
}

function createSlot(count: number): KeyframeSlot {
  const buffer = new InterleavedBuffer(new Float32Array(count * FLOATS_PER_SATELLITE), FLOATS_PER_SATELLITE);
  return { buffer, shownKeyframe: null };
}

function upload(slot: KeyframeSlot, keyframe: Keyframe): void {
  if (slot.shownKeyframe === keyframe) return;
  slot.shownKeyframe = keyframe;
  slot.buffer.array = keyframe.data;
  slot.buffer.needsUpdate = true;
}

export function Satellites({ catalogue }: { readonly catalogue: Catalogue }) {
  const frame = useSceneFrame();
  const canvas = useThree((state) => state.gl.domElement);
  const filters = useStore((state) => state.filters);
  const selected = useStore((state) => state.selected);
  const count = catalogue.satellites.length;

  const { geometry, material, slots, shown } = useMemo(() => {
    const a = createSlot(count);
    const b = createSlot(count);
    const visible = new Uint8Array(count);
    const orbits = Uint8Array.from(catalogue.satellites, (s) => ORBIT_TYPES.indexOf(s.orbit));
    const created = new BufferGeometry();
    created.setAttribute('positionA', new InterleavedBufferAttribute(a.buffer, 3, 0));
    created.setAttribute('velocityA', new InterleavedBufferAttribute(a.buffer, 3, 3));
    created.setAttribute('positionB', new InterleavedBufferAttribute(b.buffer, 3, 0));
    created.setAttribute('velocityB', new InterleavedBufferAttribute(b.buffer, 3, 3));
    created.setAttribute('orbit', new BufferAttribute(orbits, 1));
    created.setAttribute('shown', new BufferAttribute(visible, 1));
    created.setDrawRange(0, count);
    return {
      geometry: created,
      slots: { a, b },
      shown: visible,
      material: new ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: {
          weights: { value: new Vector4() },
          sun: { value: frame.sun },
          colors: { value: ORBIT_TYPES.map((type) => new Color(ORBIT_COLORS[type])) },
          pixelRatio: { value: 1 },
          emphasis: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
      }),
    };
  }, [catalogue, count, frame]);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useEffect(() => {
    let visible = 0;
    catalogue.satellites.forEach((satellite, i) => {
      // The chosen satellite stays, whatever the filters say.
      shown[i] = satellite.id === selected || matchesFilters(satellite, filters) ? 1 : 0;
      visible += shown[i];
    });
    geometry.getAttribute('shown').needsUpdate = true;
    // A handful of satellites would be lost at the size that suits seventeen thousand.
    material.uniforms.emphasis.value = visible < 400 ? 2.2 : visible < 3000 ? 0.8 : 0;
  }, [catalogue, filters, selected, geometry, material, shown]);

  const pointer = useRef<{ x: number; y: number } | null>(null);
  const pick = useRef<(x: number, y: number, reach: number) => number | null>(() => null);

  useEffect(() => {
    let press: { x: number; y: number } | null = null;
    const local = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top };
    };
    const onMove = (event: PointerEvent): void => {
      pointer.current = event.pointerType === 'mouse' && event.buttons === 0 ? local(event) : null;
    };
    const onLeave = (): void => {
      pointer.current = null;
    };
    const onDown = (event: PointerEvent): void => {
      press = event.isPrimary ? local(event) : null;
    };
    const onUp = (event: PointerEvent): void => {
      if (!press || !event.isPrimary) return;
      const { x, y } = local(event);
      const still = Math.hypot(x - press.x, y - press.y) < DRAG_TOLERANCE;
      press = null;
      if (!still) return;
      const id = pick.current(x, y, event.pointerType === 'mouse' ? MOUSE_REACH : TOUCH_REACH);
      if (id !== null) useStore.getState().select(id);
    };
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerup', onUp);
    return () => {
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      useStore.getState().hover(null);
    };
  }, [canvas]);

  useFrame(({ camera, size, gl }) => {
    const { pipeline } = frame.engine;
    if (!pipeline.pair) return;
    const { a, b } = pipeline.pair;
    upload(slots.a, a);
    upload(slots.b, b);
    const time = pipeline.drawableTime(frame.time);
    const span = b.time - a.time;
    const uniforms = material.uniforms;
    (uniforms.weights.value as Vector4).set(...hermiteWeights((time - a.time) / span, span / 1000));
    uniforms.pixelRatio.value = gl.getPixelRatio();

    pick.current = (x, y, reach) => {
      camera.updateMatrixWorld();
      const viewProjection = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse);
      const view = { viewProjection: viewProjection.elements, camera: camera.position, ...size };
      const index = pickNearest(view, a, b, time, shown, x, y, reach);
      return index === -1 ? null : catalogue.satellites[index].id;
    };
    // Satellites move under a resting pointer, so look every frame while it is over the globe.
    const at = pointer.current;
    const hovered = at ? pick.current(at.x, at.y, MOUSE_REACH) : null;
    useStore.getState().hover(hovered);
    canvas.style.cursor = hovered === null ? 'grab' : 'pointer';
  });

  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={3} />;
}
