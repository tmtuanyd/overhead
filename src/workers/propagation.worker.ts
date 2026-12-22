import type { SatRec } from 'satellite.js';

import { toSatrec } from '@/core/elements';
import { EARTH_RADIUS_KM, stateAt } from '@/core/frames';
import { FLOATS_PER_SATELLITE } from '@/core/keyframes';
import type { PropagationReply, PropagationRequest } from './protocol';

let satrecs: SatRec[] = [];

const reply = (message: PropagationReply, transfer: Transferable[] = []): void =>
  self.postMessage(message, { transfer });

function propagateAll(time: number, out: Float32Array): number {
  let missing = 0;
  for (let i = 0; i < satrecs.length; i++) {
    const state = stateAt(satrecs[i], time);
    const o = i * FLOATS_PER_SATELLITE;
    if (state === null) {
      out.fill(0, o, o + FLOATS_PER_SATELLITE);
      missing++;
      continue;
    }
    out[o] = state.position.x / EARTH_RADIUS_KM;
    out[o + 1] = state.position.y / EARTH_RADIUS_KM;
    out[o + 2] = state.position.z / EARTH_RADIUS_KM;
    out[o + 3] = state.velocity.x / EARTH_RADIUS_KM;
    out[o + 4] = state.velocity.y / EARTH_RADIUS_KM;
    out[o + 5] = state.velocity.z / EARTH_RADIUS_KM;
  }
  return missing;
}

self.onmessage = ({ data: message }: MessageEvent<PropagationRequest>): void => {
  const started = performance.now();
  if (message.type === 'load') {
    satrecs = message.rows.map(toSatrec);
    reply({ type: 'ready', ms: performance.now() - started });
    return;
  }
  const bytes = satrecs.length * FLOATS_PER_SATELLITE * Float32Array.BYTES_PER_ELEMENT;
  const buffer =
    message.recycled?.byteLength === bytes ? message.recycled : new ArrayBuffer(bytes);
  const missing = propagateAll(message.time, new Float32Array(buffer));
  reply(
    {
      type: 'keyframe',
      ticket: message.ticket,
      time: message.time,
      buffer,
      missing,
      ms: performance.now() - started,
    },
    [buffer],
  );
};
