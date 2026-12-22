import type { ElementRow } from '@/core/elements';
import type { PropagationReply, PropagationRequest } from '@/workers/protocol';
import { KeyframePipeline } from './keyframe-pipeline';

/** Owns the worker and feeds its answers to the pipeline. */
export class PropagationEngine {
  readonly pipeline: KeyframePipeline;
  private readonly worker: Worker;

  constructor(rows: readonly ElementRow[]) {
    this.worker = new Worker(new URL('../../workers/propagation.worker.ts', import.meta.url), {
      type: 'module',
      name: 'propagation',
    });
    this.pipeline = new KeyframePipeline(({ ticket, time, recycled }) =>
      this.send({ type: 'propagate', ticket, time, recycled }, recycled ? [recycled] : []),
    );
    this.worker.onmessage = ({ data }: MessageEvent<PropagationReply>) => this.receive(data);
    this.worker.onerror = (event) => console.error('Propagation worker failed', event.message);
    this.send({ type: 'load', rows });
  }

  dispose(): void {
    this.worker.terminate();
  }

  private send(message: PropagationRequest, transfer: Transferable[] = []): void {
    this.worker.postMessage(message, transfer);
  }

  private receive(message: PropagationReply): void {
    // Shows up under Timings in the browser's performance panel; docs/quality.md uses it.
    const name = message.type === 'ready' ? 'sgp4: load catalogue' : 'sgp4: propagate catalogue';
    performance.measure(name, { start: performance.now() - message.ms, duration: message.ms });
    if (message.type === 'keyframe') {
      const { ticket, time, buffer } = message;
      this.pipeline.receive(ticket, { time, data: new Float32Array(buffer) });
    }
  }
}
