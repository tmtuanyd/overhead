import { useFrame } from '@react-three/fiber';
import { useRef, type RefObject } from 'react';
import { Vector3 } from 'three';

import { matchesFilters } from '@/core/classify';
import { createObserver } from '@/core/frames';
import { isBehindEarth } from '@/core/picking';
import type { Vec3 } from '@/core/vec3';
import { useCatalogue } from '@/features/catalogue/catalogue-provider';
import { useStore } from '@/state/store';
import { useSceneFrame } from './frame';
import { drawnPosition } from './sampling';

/** Always named, to show that the dots are real things that can be chosen. */
export const LANDMARKS: readonly (readonly [id: number, name: string])[] = [
  [25544, 'Space Station'],
  [48274, 'Tiangong'],
  [20580, 'Hubble'],
];

export type LabelKey = number | 'hovered' | 'selected' | 'place';
export type LabelNodes = RefObject<Map<LabelKey, HTMLElement>>;

/**
 * Moves the HTML labels with the globe. They are ordinary DOM text, so they stay sharp, but
 * their positions are written straight to the style: going through React would mean a render
 * every frame.
 */
export function LabelTracker({ nodes }: { readonly nodes: LabelNodes }) {
  const frame = useSceneFrame();
  const catalogue = useCatalogue();
  const projected = useRef(new Vector3());

  useFrame(({ camera, size }) => {
    if (!catalogue) return;
    const { selected, hovered, place, filters } = useStore.getState();
    const passesFilters = (id: number): boolean => {
      const index = catalogue.indexOf.get(id);
      return index !== undefined && matchesFilters(catalogue.satellites[index], filters);
    };
    const target = (key: LabelKey): Vec3 | null => {
      if (key === 'place') return place && createObserver(place.latitude, place.longitude).up;
      if (key === 'hovered') return hovered === selected ? null : at(hovered);
      if (key === 'selected') return at(selected);
      return key === selected || key === hovered || !passesFilters(key) ? null : at(key);
    };
    const at = (id: number | null) => (id === null ? null : drawnPosition(frame, catalogue, id));

    for (const [key, node] of nodes.current) {
      const point = target(key);
      // A place sits on the surface, where rounding could put it just behind the sphere.
      const lift = key === 'place' ? 1.004 : 1;
      const visible =
        point !== null &&
        !isBehindEarth(camera.position, point.x * lift, point.y * lift, point.z * lift);
      node.style.visibility = visible ? 'visible' : 'hidden';
      if (!visible) continue;
      const { x, y } = projected.current.set(point.x, point.y, point.z).project(camera);
      node.style.transform = `translate3d(${((x + 1) / 2) * size.width}px, ${((1 - y) / 2) * size.height}px, 0)`;
    }
  });
  return null;
}
