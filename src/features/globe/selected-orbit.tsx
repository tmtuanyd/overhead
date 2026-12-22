import { useFrame } from '@react-three/fiber';
import { gstime, propagate } from 'satellite.js';
import { useEffect, useMemo, useRef } from 'react';
import { BufferGeometry, Color, LineBasicMaterial, LineLoop, Quaternion, Vector3 } from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

import type { Satellite } from '@/core/classify';
import { EARTH_RADIUS_KM, fromGeodetic, stateAt, toGeodetic, toScene } from '@/core/frames';
import { useCatalogue } from '@/features/catalogue/catalogue-provider';
import { useStore } from '@/state/store';
import { useSceneFrame } from './frame';
import { ORBIT_COLORS, SUNLIGHT } from './palette';
import { drawnPosition } from './sampling';
import { satrecOf } from './satrecs';

const ORBIT_POINTS = 360;
const TRACK_POINTS = 420;
/** High enough above the ellipsoid that the line never dips into the drawn surface. */
const TRACK_HEIGHT_KM = 12;
/** A day of ground track is enough for a slow satellite. */
const LONGEST_TRACK_MS = 24 * 3_600_000;

function createLine(width: number, opacity: number): Line2 {
  const material = new LineMaterial({
    linewidth: width,
    vertexColors: true,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const line = new Line2(new LineGeometry(), material);
  line.frustumCulled = false;
  line.renderOrder = 2;
  return line;
}

function setPoints(line: Line2, positions: number[], colors: number[]): void {
  // LineGeometry sizes its buffers once, so a changed length needs a new geometry.
  line.geometry.dispose();
  line.geometry = new LineGeometry();
  if (positions.length < 6) {
    line.visible = false;
    return;
  }
  line.visible = true;
  line.geometry.setPositions(positions);
  line.geometry.setColors(colors);
}

/**
 * The orbit as it is in space: one revolution in the inertial frame, where it closes on
 * itself. The scene turns with the Earth, so the loop is turned by sidereal time as a whole.
 */
function orbitLoop(satellite: Satellite, time: number, color: Color): [number[], number[]] {
  const satrec = satrecOf(satellite);
  const periodMs = ((2 * Math.PI) / satrec.no) * 60_000;
  const positions: number[] = [];
  const colors: number[] = [];
  for (let i = 0; i <= ORBIT_POINTS; i++) {
    const teme = propagate(satrec, new Date(time + periodMs * (i / ORBIT_POINTS - 0.5)));
    if (!teme || !Number.isFinite(teme.position.x)) continue;
    const { x, y, z } = teme.position;
    positions.push(x / EARTH_RADIUS_KM, y / EARTH_RADIUS_KM, z / EARTH_RADIUS_KM);
    colors.push(color.r, color.g, color.b);
  }
  return [positions, colors];
}

/** Where it has been directly overhead, fading, and where it will be, bright. */
function groundTrack(satellite: Satellite, time: number, color: Color): [number[], number[]] {
  const satrec = satrecOf(satellite);
  const periodMs = ((2 * Math.PI) / satrec.no) * 60_000;
  const past = Math.min(periodMs * 0.5, LONGEST_TRACK_MS / 3);
  const future = Math.min(periodMs * 1.5, LONGEST_TRACK_MS);
  const positions: number[] = [];
  const colors: number[] = [];
  for (let i = 0; i <= TRACK_POINTS; i++) {
    const at = time - past + ((past + future) * i) / TRACK_POINTS;
    const state = stateAt(satrec, at);
    if (!state) continue;
    const { latitude, longitude } = toGeodetic(state.position);
    const { x, y, z } = toScene(fromGeodetic(latitude, longitude, TRACK_HEIGHT_KM));
    const strength = at < time ? 0.35 * (1 - (time - at) / past) : 1 - 0.75 * ((at - time) / future);
    positions.push(x, y, z);
    colors.push(color.r * strength, color.g * strength, color.b * strength);
  }
  return [positions, colors];
}

function createFootprint(): LineLoop<BufferGeometry, LineBasicMaterial> {
  const circle = Array.from({ length: 128 }, (_, i) => {
    const angle = (i / 128) * 2 * Math.PI;
    return new Vector3(Math.cos(angle), Math.sin(angle), 0);
  });
  const loop = new LineLoop(
    new BufferGeometry().setFromPoints(circle),
    new LineBasicMaterial({ color: SUNLIGHT, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  loop.frustumCulled = false;
  loop.renderOrder = 2;
  return loop;
}

const UP = new Vector3(0, 0, 1);

/** The orbit, the ground track, and the circle on the ground that can see the satellite. */
export function SelectedOrbit({ satellite }: { readonly satellite: Satellite }) {
  const frame = useSceneFrame();
  const catalogue = useCatalogue();
  const hidden = useStore((state) => state.selected !== satellite.id);
  const built = useRef<{ orbit: number; track: number }>({ orbit: NaN, track: NaN });

  const parts = useMemo(
    () => ({
      orbit: createLine(1.4, 0.75),
      track: createLine(2.2, 0.95),
      footprint: createFootprint(),
      orbitColor: new Color(ORBIT_COLORS[satellite.orbit]),
      trackColor: new Color(SUNLIGHT),
      direction: new Vector3(),
      turn: new Quaternion(),
    }),
    [satellite],
  );

  useEffect(() => {
    built.current = { orbit: NaN, track: NaN };
    return () => {
      for (const part of [parts.orbit, parts.track, parts.footprint]) {
        part.geometry.dispose();
        part.material.dispose();
      }
    };
  }, [parts]);

  useFrame(() => {
    const { time } = frame;
    const periodMs = ((2 * Math.PI) / satrecOf(satellite).no) * 60_000;
    const age = (then: number): number => (Number.isNaN(then) ? Infinity : Math.abs(time - then));
    // The orbit's shape drifts over days; the track's bright end moves all the time.
    if (age(built.current.orbit) > periodMs) {
      setPoints(parts.orbit, ...orbitLoop(satellite, time, parts.orbitColor));
      built.current.orbit = time;
    }
    if (age(built.current.track) > periodMs / 200) {
      setPoints(parts.track, ...groundTrack(satellite, time, parts.trackColor));
      built.current.track = time;
    }
    parts.orbit.rotation.set(0, 0, -gstime(new Date(time)));

    const position = catalogue && drawnPosition(frame, catalogue, satellite.id);
    parts.footprint.visible = position !== null;
    if (!position) return;
    parts.direction.set(position.x, position.y, position.z);
    // From radius r, the horizon is a circle whose plane is 1/r from the centre.
    const plane = 1 / parts.direction.length();
    parts.direction.normalize();
    parts.footprint.position.copy(parts.direction).multiplyScalar(plane * 1.002);
    parts.footprint.quaternion.copy(parts.turn.setFromUnitVectors(UP, parts.direction));
    parts.footprint.scale.setScalar(Math.sqrt(1 - plane * plane) * 1.002);
  });

  if (hidden) return null;
  return (
    <>
      <primitive object={parts.orbit} />
      <primitive object={parts.track} />
      <primitive object={parts.footprint} />
    </>
  );
}
