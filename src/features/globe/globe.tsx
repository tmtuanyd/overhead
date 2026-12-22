'use client';

import { Canvas, useFrame } from '@react-three/fiber';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Vector3 } from 'three';

import { ORBIT_LABELS } from '@/core/classify';
import { speedOf } from '@/core/clock';
import { formatKm, formatSpeed } from '@/core/format';
import { stateAt, toGeodetic } from '@/core/frames';
import { sunDirection } from '@/core/sun';
import { useCatalogue, useSatellite, type Catalogue } from '@/features/catalogue/catalogue-provider';
import { useSimTime } from '@/features/time/use-sim-time';
import { simTime, useStore } from '@/state/store';
import { CameraRig, FIELD_OF_VIEW, type Insets } from './camera-rig';
import { Earth } from './earth';
import { FrameContext, useSceneFrame, type Frame } from './frame';
import { LabelTracker, LANDMARKS, type LabelKey } from './labels';
import { PropagationEngine } from './propagation-engine';
import { Satellites } from './satellites';
import { satrecOf } from './satrecs';
import { SelectedOrbit } from './selected-orbit';
import { Stars, Sun } from './sky';

/** Mounted first, so everything drawn afterwards sees this frame's time and sun. */
function FrameStart() {
  const frame = useSceneFrame();
  useFrame(() => {
    frame.time = simTime();
    const { x, y, z } = sunDirection(frame.time);
    frame.sun.set(x, y, z);
    frame.engine.pipeline.update(frame.time, speedOf(useStore.getState().clock));
  });
  return null;
}

function Selection() {
  const satellite = useSatellite(useStore((state) => state.selected));
  return satellite && <SelectedOrbit key={satellite.id} satellite={satellite} />;
}

function useFrameState(catalogue: Catalogue): Frame | null {
  const [frame, setFrame] = useState<Frame | null>(null);
  useEffect(() => {
    const engine = new PropagationEngine(catalogue.satellites.map((satellite) => satellite.row));
    // A worker is an external resource: it can only start after mounting and must be closed.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFrame({ time: simTime(), sun: new Vector3(1, 0, 0), engine });
    return () => engine.dispose();
  }, [catalogue]);
  return frame;
}

function HoverCard() {
  const satellite = useSatellite(useStore((state) => state.hovered));
  const time = useSimTime(500);
  if (!satellite) return null;
  const state = stateAt(satrecOf(satellite), time);
  return (
    <>
      <b>{satellite.name}</b>
      {state && (
        <small>
          {formatKm(toGeodetic(state.position).altitudeKm)} up at {formatSpeed(state.inertialSpeed)},{' '}
          {ORBIT_LABELS[satellite.orbit].name.toLowerCase()} orbit
        </small>
      )}
    </>
  );
}

function SelectedName() {
  const satellite = useSatellite(useStore((state) => state.selected));
  return satellite?.name ?? '';
}

export default function Globe({ insets }: { readonly insets: Insets }) {
  const catalogue = useCatalogue();
  return catalogue && <LoadedGlobe catalogue={catalogue} insets={insets} />;
}

function LoadedGlobe({ catalogue, insets }: { readonly catalogue: Catalogue; readonly insets: Insets }) {
  const frame = useFrameState(catalogue);
  const place = useStore((state) => state.place);
  const labels = useRef(new Map<LabelKey, HTMLElement>());
  const label = useCallback(
    (key: LabelKey) => (node: HTMLElement | null) => {
      if (node) labels.current.set(key, node);
      return () => void labels.current.delete(key);
    },
    [],
  );
  if (!frame) return null;

  return (
    <div className="globe">
      <Canvas
        flat
        dpr={[1, 2]}
        camera={{ fov: FIELD_OF_VIEW, near: 0.02, far: 100 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          const canvas = gl.domElement;
          canvas.tabIndex = 0;
          canvas.setAttribute('role', 'img');
          canvas.setAttribute(
            'aria-label',
            'Globe with every active satellite. Arrow keys turn it, plus and minus zoom. Use the search box to choose a satellite.',
          );
        }}
      >
        <FrameContext value={frame}>
          <FrameStart />
          <CameraRig insets={insets} />
          <Stars />
          <Sun />
          <Earth />
          <Selection />
          <Satellites catalogue={catalogue} />
          <LabelTracker nodes={labels} />
        </FrameContext>
      </Canvas>
      <div className="labels" aria-hidden="true">
        {LANDMARKS.map(([id, name]) => (
          <span key={id} ref={label(id)} className="label label-landmark">
            <span>{name}</span>
          </span>
        ))}
        <span ref={label('hovered')} className="label label-hovered">
          <span>
            <HoverCard />
          </span>
        </span>
        <span ref={label('selected')} className="label label-selected">
          <span>
            <SelectedName />
          </span>
        </span>
        {place && (
          <span ref={label('place')} className="label label-place">
            <span>{place.name}</span>
          </span>
        )}
      </div>
    </div>
  );
}
