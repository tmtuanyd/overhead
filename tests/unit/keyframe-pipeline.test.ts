import { describe, expect, it } from 'vitest';

import { KeyframePipeline, type KeyframeRequest } from '@/features/globe/keyframe-pipeline';

const STEP = 30_000;

function setup() {
  const requests: KeyframeRequest[] = [];
  const pipeline = new KeyframePipeline((request) => requests.push(request));
  let buffers = 0;
  const answer = (request: KeyframeRequest): void => {
    if (!request.recycled) buffers++;
    const data = new Float32Array(request.recycled ?? new ArrayBuffer(24));
    pipeline.receive(request.ticket, { time: request.time, data });
  };
  const answerAll = (): void => requests.splice(0).forEach(answer);
  const times = () => [pipeline.pair?.a.time, pipeline.pair?.b.time].sort();
  return { requests, pipeline, answer, answerAll, times, buffers: () => buffers };
}

describe('keyframe pipeline', () => {
  it('starts with a pair around the current time', () => {
    const { pipeline, answerAll, times } = setup();
    pipeline.update(1000, 1);
    expect(pipeline.pair).toBeNull();
    answerAll();
    expect(times()).toEqual([1000, 1000 + STEP]);
  });

  it('plays forward by replacing one keyframe at a time, reusing buffers', () => {
    const { pipeline, answerAll, buffers } = setup();
    let uploads = 0;
    let previous = pipeline.pair;
    for (let time = 0; time < 20 * STEP; time += 1000) {
      pipeline.update(time, 1);
      answerAll();
      const { pair } = pipeline;
      if (pair !== previous) {
        uploads += Number(pair?.a !== previous?.a) + Number(pair?.b !== previous?.b);
        previous = pair;
      }
      expect(pipeline.drawableTime(time)).toBe(time);
    }
    expect(uploads).toBeLessThanOrEqual(2 + 20);
    expect(buffers()).toBeLessThanOrEqual(4);
  });

  it('drops an answer that arrives after a jump', () => {
    const { pipeline, requests, answer, answerAll, times } = setup();
    pipeline.update(0, 1);
    answerAll();
    pipeline.update(STEP / 2, 1);
    const late = requests.splice(0);
    pipeline.update(9_000_000, 1);
    late.forEach(answer);
    expect(times()).toEqual([0, STEP]);
    answerAll();
    expect(times()).toEqual([9_000_000, 9_000_000 + STEP]);
  });

  it('never queues more than one jump, and ends where the slider stopped', () => {
    const { pipeline, requests, answerAll, times } = setup();
    pipeline.update(0, 0);
    answerAll();
    for (let i = 1; i <= 100; i++) pipeline.update(i * 1_000_000, 0);
    expect(requests).toHaveLength(2);
    answerAll();
    pipeline.update(100_000_000, 0);
    answerAll();
    expect(times()[0]).toBe(100_000_000);
  });

  it('asks for nothing while paused', () => {
    const { pipeline, requests, answerAll } = setup();
    pipeline.update(0, 0);
    answerAll();
    for (let i = 0; i < 10; i++) pipeline.update(STEP * 0.9, 0);
    expect(requests).toHaveLength(0);
  });
});
