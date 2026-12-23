import type { Satellite } from '@/core/classify';
import { createObserver } from '@/core/frames';
import { length, normalize, type Vec3 } from '@/core/vec3';
import { simTime, type Place } from '@/state/store';
import { positionAt } from './sampling';

export interface View {
  /** Unit vector from the Earth's centre towards the camera. */
  readonly direction: Vec3;
  /** Camera distance in Earth radii for a landscape window; phones stand further back. */
  readonly distance: number;
}

type Listener = (view: View) => void;
const listeners = new Set<Listener>();
let latest: View | null = null;

/** The camera rig listens here. Moving the camera is an event, not a piece of state. */
export function onViewRequest(listener: Listener): () => void {
  listeners.add(listener);
  // A request made before the globe had loaded still counts.
  if (latest) listener(latest);
  return () => void listeners.delete(listener);
}

function show(view: View): void {
  latest = view;
  listeners.forEach((listener) => listener(view));
}

export function showSatellite(satellite: Satellite): void {
  const position = positionAt(satellite, simTime());
  if (!position) return;
  const radius = length(position);
  const { x, y, z } = normalize(position);
  // A distant orbit seen exactly edge-on is only a line, so look at it from a little above.
  const lift = radius > 2 ? 0.15 : 0;
  show({ direction: normalize({ x, y, z: z + lift }), distance: Math.max(3.4, radius * 2.4) });
}

export function showPlace(place: Place): void {
  show({ direction: createObserver(place.latitude, place.longitude).up, distance: 3.4 });
}

/** Far enough back that a satellite rising on the observer's horizon is in the picture too. */
export function showPass(place: Place, satellite: Satellite): void {
  const position = positionAt(satellite, simTime());
  const { up } = createObserver(place.latitude, place.longitude);
  if (!position) return showPlace(place);
  const toward = normalize(position);
  const direction = normalize({
    x: up.x + toward.x * 0.6,
    y: up.y + toward.y * 0.6,
    z: up.z + toward.z * 0.6,
  });
  show({ direction, distance: Math.max(3.7, length(position) * 2.6) });
}
