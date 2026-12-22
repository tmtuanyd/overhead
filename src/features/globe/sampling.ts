import type { Satellite } from '@/core/classify';
import { stateAt, toScene } from '@/core/frames';
import { sampleKeyframes } from '@/core/keyframes';
import type { Vec3 } from '@/core/vec3';
import type { Catalogue } from '@/features/catalogue/catalogue-provider';
import type { Frame } from './frame';
import { satrecOf } from './satrecs';

/**
 * Where a satellite is drawn in this frame, in scene units. Labels and markers use the same
 * keyframes as the dots, so they sit exactly on them even while a jump is loading.
 */
export function drawnPosition(frame: Frame, catalogue: Catalogue, id: number): Vec3 | null {
  const { pipeline } = frame.engine;
  const index = catalogue.indexOf.get(id);
  if (!pipeline.pair || index === undefined) return null;
  return sampleKeyframes(pipeline.pair.a, pipeline.pair.b, pipeline.drawableTime(frame.time), index);
}

/** Direct SGP4, for when there is no frame to ask. */
export function positionAt(satellite: Satellite, time: number): Vec3 | null {
  const state = stateAt(satrecOf(satellite), time);
  return state && toScene(state.position);
}
