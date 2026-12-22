import { useState } from 'react';

import * as clocks from '@/core/clock';
import { formatDay, formatDuration, formatTimeWithSeconds, zoneName } from '@/core/format';
import { reliability } from '@/core/reliability';
import { fromLocalInput, toLocalInput } from '@/core/zoned-time';
import { useCatalogue } from '@/features/catalogue/catalogue-provider';
import { useStore } from '@/state/store';
import { IconButton, PrimaryButton } from '@/ui/button';
import { SkyStrip } from './sky-strip';
import { useSimTime, useZone } from './use-sim-time';

const speedLabel = (rate: number): string => (rate === 1 ? 'Real speed' : `${rate}× speed`);

function JumpForm({ time, zone, onDone }: { time: number; zone: string; onDone: () => void }) {
  const [value, setValue] = useState(() => toLocalInput(time, zone));
  const target = fromLocalInput(value, zone);
  return (
    <form
      className="absolute bottom-full left-0 z-20 mb-3 w-72 space-y-3 rounded-field bg-raise p-4 shadow-2xl"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        onDone();
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (target === null) return;
        useStore.getState().setClock((clock, wall) => clocks.jumpTo(clock, target, wall));
        onDone();
      }}
    >
      <label className="block space-y-1.5">
        <span className="text-sm text-dim">Go to a time, {zoneName(time, zone)}</span>
        <input
          type="datetime-local"
          autoFocus
          required
          min="1990-01-01T00:00"
          max="2056-12-31T23:59"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          className="h-11 w-full rounded-md bg-press px-3 [color-scheme:dark]"
        />
      </label>
      <PrimaryButton type="submit" className="w-full" disabled={target === null}>
        Go
      </PrimaryButton>
    </form>
  );
}

/** Says so when the chosen time is too far from the data for the dots to be trusted. */
function ReliabilityNote({ time }: { readonly time: number }) {
  const catalogue = useCatalogue();
  if (!catalogue) return null;
  const level = reliability(time, catalogue.medianEpoch);
  if (level === 'good') return null;
  const gap = formatDuration(time - catalogue.medianEpoch);
  return (
    <p role="status" className="text-sm text-warn">
      {level === 'rough'
        ? `${gap} from the orbital data. Positions may be tens of kilometres out, and pass times off by seconds to minutes.`
        : `${gap} from the orbital data. Too far for reliable positions: treat this as an illustration.`}
    </p>
  );
}

export function TimeBar() {
  const clock = useStore((state) => state.clock);
  const setClock = useStore((state) => state.setClock);
  const time = useSimTime(250);
  const zone = useZone();
  const [jumping, setJumping] = useState(false);
  // eslint-disable-next-line react-hooks/purity -- compared with the wall clock by definition
  const now = Date.now();
  const live = clock.mode === 'live';
  const paused = clocks.isPaused(clock);
  const rate = clocks.rateOf(clock);
  const gap = time - now;

  return (
    <section aria-label="Time" className="space-y-2.5">
      <ReliabilityNote time={time} />
      <div className="relative flex flex-wrap items-center gap-x-4 gap-y-1">
        {jumping && <JumpForm time={time} zone={zone} onDone={() => setJumping(false)} />}
        <button
          type="button"
          onClick={() => setJumping(!jumping)}
          aria-expanded={jumping}
          title="Go to a time"
          className="flex min-h-11 items-center gap-2.5 rounded-md text-left hover:text-sun"
        >
          <span className="text-2xl leading-none font-semibold">{formatTimeWithSeconds(time, zone)}</span>
          <span className="text-sm leading-tight text-dim">
            {formatDay(time, zone)}
            <br />
            {zoneName(time, zone)}
          </span>
        </button>
        <div className="flex items-center sm:order-3">
          <IconButton
            icon="slower"
            label="Slower"
            disabled={rate === clocks.RATES[0]}
            onClick={() => setClock((c, wall) => clocks.changeRate(c, -1, wall))}
          />
          <IconButton
            icon={paused ? 'play' : 'pause'}
            label={paused ? 'Play' : 'Pause'}
            onClick={() => setClock(paused ? clocks.resume : clocks.pause)}
          />
          <IconButton
            icon="faster"
            label="Faster"
            disabled={rate === clocks.RATES[clocks.RATES.length - 1]}
            onClick={() => setClock((c, wall) => clocks.changeRate(c, 1, wall))}
          />
          <span className="ml-1 min-w-19 text-sm text-dim">{paused ? 'Paused' : speedLabel(rate)}</span>
        </div>
        <div className="flex items-center gap-3 sm:order-2 sm:mr-auto" role="status">
          {live ? (
            <span className="flex items-center gap-2 font-semibold">
              <span className="size-2 rounded-full bg-live" />
              Live
            </span>
          ) : (
            <>
              <span className="text-sm text-sun">
                Not live{Math.abs(gap) >= 60_000 && `: ${formatDuration(gap)} ${gap > 0 ? 'ahead' : 'ago'}`}
              </span>
              <button type="button" className="text-link text-sm" onClick={() => setClock(() => clocks.LIVE)}>
                Back to live
              </button>
            </>
          )}
        </div>
      </div>
      <SkyStrip time={time} now={now} zone={zone} />
    </section>
  );
}
