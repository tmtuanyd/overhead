import { keyframeStep, type Keyframe } from '@/core/keyframes';

export interface KeyframeRequest {
  readonly ticket: number;
  readonly time: number;
  readonly recycled: ArrayBuffer | null;
}

/** The two keyframes on screen. A new object only when one of them has changed. */
export interface KeyframePair {
  readonly a: Keyframe;
  readonly b: Keyframe;
}

type Pending =
  | { readonly role: 'next'; readonly ticket: number; readonly time: number }
  | { readonly role: 'pair'; readonly tickets: readonly number[]; readonly got: Keyframe[] };

const PREFETCH_AFTER = 0.25;

const start = ({ a, b }: KeyframePair): number => Math.min(a.time, b.time);
const end = ({ a, b }: KeyframePair): number => Math.max(a.time, b.time);

/**
 * Keeps two keyframes around the current time, and one ready beyond them.
 *
 * Playing forward, the time leaves the pair every so often. The older keyframe is then
 * replaced by the one that is waiting, so each step uploads one keyframe, not two, and
 * nothing stalls.
 *
 * A jump asks for a new pair. Only one pair is ever on order: dragging the time slider
 * changes the time every frame, and a queue of answers nobody wants any more would grow
 * without limit on a slow device. When the pair arrives and the time has moved on, the next
 * update orders another for wherever the slider is by then. Late answers to abandoned
 * requests are recognised by their ticket and dropped.
 */
export class KeyframePipeline {
  pair: KeyframePair | null = null;

  private next: Keyframe | null = null;
  private pending: Pending | null = null;
  private lastTicket = 0;
  private readonly spare: ArrayBuffer[] = [];

  constructor(private readonly post: (request: KeyframeRequest) => void) {}

  /** Call once a frame, before drawing. */
  update(time: number, speed: number): void {
    const step = keyframeStep(speed);
    if (this.pair && this.next && time > end(this.pair) && time <= this.next.time) {
      this.advance(this.pair, this.next);
    }
    if (this.pair && time >= start(this.pair) && time <= end(this.pair)) {
      const due = time > start(this.pair) + (end(this.pair) - start(this.pair)) * PREFETCH_AFTER;
      if (speed > 0 && due && !this.next && this.pending?.role !== 'next') {
        const at = end(this.pair) + step;
        this.pending = { role: 'next', time: at, ticket: this.request(at) };
      }
      return;
    }
    if (this.isComing(time)) return;

    this.recycle(this.next);
    this.next = null;
    this.pending = {
      role: 'pair',
      got: [],
      tickets: [this.request(time), this.request(time + step)],
    };
  }

  receive(ticket: number, keyframe: Keyframe): void {
    const pending = this.pending;
    if (pending?.role === 'next' && pending.ticket === ticket) {
      this.next = keyframe;
      this.pending = null;
    } else if (pending?.role === 'pair' && pending.tickets.includes(ticket)) {
      pending.got.push(keyframe);
      const [a, b] = pending.got;
      if (!b) return;
      this.recycle(this.pair?.a ?? null);
      this.recycle(this.pair?.b ?? null);
      this.pair = { a, b };
      this.pending = null;
    } else {
      this.recycle(keyframe);
    }
  }

  /** The time to draw: the one asked for, or the nearest we have positions for. */
  drawableTime(time: number): number {
    return this.pair ? Math.max(start(this.pair), Math.min(end(this.pair), time)) : time;
  }

  /** Whether to wait for what is on order rather than ask again. */
  private isComing(time: number): boolean {
    if (this.pending?.role === 'pair') return true;
    return (
      this.pending?.role === 'next' &&
      this.pair !== null &&
      time > end(this.pair) &&
      time <= this.pending.time
    );
  }

  private request(time: number): number {
    const ticket = ++this.lastTicket;
    this.post({ ticket, time, recycled: this.spare.pop() ?? null });
    return ticket;
  }

  private advance({ a, b }: KeyframePair, next: Keyframe): void {
    const aIsOlder = a.time < b.time;
    this.recycle(aIsOlder ? a : b);
    this.pair = aIsOlder ? { a: next, b } : { a, b: next };
    this.next = null;
  }

  private recycle(keyframe: Keyframe | null): void {
    if (keyframe) this.spare.push(keyframe.data.buffer as ArrayBuffer);
  }
}
