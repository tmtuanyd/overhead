import { toSatrec } from '@/core/elements';
import { createObserver } from '@/core/frames';
import { findPasses } from '@/core/passes';
import type { PassReply, PassRequest } from './protocol';

self.onmessage = ({ data }: MessageEvent<PassRequest>): void => {
  const started = performance.now();
  const observer = createObserver(data.latitude, data.longitude);
  const passes = data.rows
    .flatMap((row) => findPasses(toSatrec(row), observer, data))
    .sort((a, b) => (a.rise ?? a.peak).time - (b.rise ?? b.peak).time);
  const message: PassReply = { ticket: data.ticket, passes, ms: performance.now() - started };
  self.postMessage(message);
};
