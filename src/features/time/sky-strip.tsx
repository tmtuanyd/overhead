import { useMemo } from 'react';

import { jumpTo } from '@/core/clock';
import { formatDay, formatTime } from '@/core/format';
import { createObserver } from '@/core/frames';
import { skyLight, sunElevation } from '@/core/sun';
import { zoneOffset } from '@/core/zoned-time';
import { useTonight } from '@/features/overhead/tonight';
import { useStore, type Place } from '@/state/store';
import { SKY_COLORS } from './sky-colors';

const HOUR = 3_600_000;
const SPAN = 24 * HOUR;
const LEAD = 2 * HOUR;
const SAMPLES = 96;

/** The day on the strip: from two hours before now, or that window moved by whole days. */
export function stripStart(time: number, now: number): number {
  const base = Math.floor(now / HOUR) * HOUR - LEAD;
  return base + Math.floor((time - base) / SPAN) * SPAN;
}

function skyGradient(place: Place, start: number): string {
  const observer = createObserver(place.latitude, place.longitude);
  const stops = Array.from({ length: SAMPLES + 1 }, (_, i) => {
    const color = SKY_COLORS[skyLight(sunElevation(observer, start + (SPAN * i) / SAMPLES))];
    return `${color} ${((100 * i) / SAMPLES).toFixed(1)}%`;
  });
  return `linear-gradient(90deg, ${stops.join(',')})`;
}

/** Labels at round hours of the local clock, which need not be round hours of UTC. */
function hourMarks(start: number, zone: string): number[] {
  const local = start + zoneOffset(start, zone);
  const first = Math.ceil(local / (3 * HOUR)) * 3 * HOUR - local + start;
  return Array.from({ length: 8 }, (_, i) => first + i * 3 * HOUR).filter(
    // Labels are centred on their hour, so one at either end would stick out of the strip.
    (t) => t > start + SPAN * 0.03 && t < start + SPAN * 0.97,
  );
}

/**
 * A day as a strip coloured like the sky over the chosen place, with a tick for every pass
 * worth looking up for. Underneath the colours is an ordinary range input, so it works with a
 * keyboard, a finger and a screen reader.
 */
export function SkyStrip({ time, now, zone }: { readonly time: number; readonly now: number; readonly zone: string }) {
  const place = useStore((state) => state.place);
  const selected = useStore((state) => state.selected);
  const { passes, highlights } = useTonight();
  const start = stripStart(time, now);
  const background = useMemo(() => (place ? skyGradient(place, start) : undefined), [place, start]);
  const marks = useMemo(() => hourMarks(start, zone), [start, zone]);
  const ticks = [
    ...highlights.filter((pass) => pass.satelliteId !== selected),
    ...passes.filter((pass) => pass.satelliteId === selected),
  ];
  const percent = (t: number): string => `${(100 * (t - start)) / SPAN}%`;

  return (
    <div>
      <div className="relative h-7">
        <div className="absolute inset-0 overflow-hidden rounded-full bg-field" style={{ background }}>
          {ticks.map((pass) => {
            if (pass.visibility.kind !== 'visible') return null;
            const { from, best } = pass.visibility;
            if (from < start || from > start + SPAN) return null;
            const chosen = pass.satelliteId === selected;
            return (
              <span
                key={`${pass.satelliteId}-${from}`}
                className={`absolute bottom-0 w-px ${chosen ? 'bg-sun' : 'bg-white/70'}`}
                style={{ left: percent(from), height: `${20 + best.elevation * 0.8}%`, width: chosen ? 2 : 1 }}
              />
            );
          })}
          {now > start && now < start + SPAN && Math.abs(now - time) > 60_000 && (
            <span className="absolute inset-y-0 w-0.5 bg-white/70" style={{ left: percent(now) }} />
          )}
        </div>
        <input
          type="range"
          className="strip-input"
          aria-label="Time of day"
          aria-valuetext={`${formatDay(time, zone)}, ${formatTime(time, zone)}`}
          min={start}
          max={start + SPAN - 60_000}
          step={60_000}
          value={time}
          onChange={(event) => {
            const chosen = Number(event.target.value);
            useStore.getState().setClock((clock, wall) => jumpTo(clock, chosen, wall));
          }}
        />
      </div>
      <div className="relative mt-1 h-4 text-xs text-dim" aria-hidden="true">
        {marks.map((mark, i) => (
          <span
            key={mark}
            className={`absolute -translate-x-1/2 ${i % 2 === 1 ? 'max-sm:hidden' : ''}`}
            style={{ left: percent(mark) }}
          >
            {formatTime(mark, zone)}
          </span>
        ))}
      </div>
    </div>
  );
}
