import { createContext, useContext } from 'react';
import { Vector3 } from 'three';

import type { PropagationEngine } from './propagation-engine';

/**
 * What every part of the scene needs to know about the frame being drawn. One mutable object,
 * written first in each frame and read by the rest, so all parts agree on the time.
 */
export interface Frame {
  time: number;
  readonly sun: Vector3;
  readonly engine: PropagationEngine;
}

export const FrameContext = createContext<Frame | null>(null);

export function useSceneFrame(): Frame {
  const frame = useContext(FrameContext);
  if (!frame) throw new Error('Scene parts must be inside <Globe>');
  return frame;
}
