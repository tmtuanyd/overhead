import type { SatRec } from 'satellite.js';

import type { Satellite } from '@/core/classify';
import { toSatrec, type ElementRow } from '@/core/elements';

const satrecs = new WeakMap<ElementRow, SatRec>();

/**
 * Main-thread SGP4 record for one satellite, for the detail panel and the orbit line. The
 * worker has its own records for the whole catalogue.
 */
export function satrecOf(satellite: Satellite): SatRec {
  let satrec = satrecs.get(satellite.row);
  if (!satrec) {
    satrec = toSatrec(satellite.row);
    satrecs.set(satellite.row, satrec);
  }
  return satrec;
}
