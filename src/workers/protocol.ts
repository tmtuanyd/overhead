import type { ElementRow } from '@/core/elements';
import type { Pass } from '@/core/passes';

export type PropagationRequest =
  | { readonly type: 'load'; readonly rows: readonly ElementRow[] }
  | {
      readonly type: 'propagate';
      readonly ticket: number;
      readonly time: number;
      /** A used buffer handed back for reuse, so steady playback allocates nothing. */
      readonly recycled: ArrayBuffer | null;
    };

export type PropagationReply =
  | { readonly type: 'ready'; readonly ms: number }
  | {
      readonly type: 'keyframe';
      readonly ticket: number;
      readonly time: number;
      readonly buffer: ArrayBuffer;
      /** Satellites SGP4 could not place at this time. */
      readonly missing: number;
      readonly ms: number;
    };

export interface PassRequest {
  readonly ticket: number;
  readonly rows: readonly ElementRow[];
  readonly latitude: number;
  readonly longitude: number;
  readonly from: number;
  readonly to: number;
  readonly minPeak: number;
}

export interface PassReply {
  readonly ticket: number;
  readonly passes: readonly Pass[];
  readonly ms: number;
}
