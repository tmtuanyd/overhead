import type { Satellite } from '@/core/classify';
import { jumpTo, LIVE } from '@/core/clock';
import { compassShort, describeHeight, formatDegrees, formatTime, formatTimeWithSeconds } from '@/core/format';
import type { Pass, PassPoint } from '@/core/passes';
import { familiarName, isRocketBody } from '@/core/search';
import { showPass } from '@/features/globe/view';
import { useStore, type Place } from '@/state/store';
import { QuietButton } from '@/ui/button';
import { SkyChart } from './sky-chart';

const LEAD_IN = 15_000;

/** Puts the globe at the start of the pass, seen from above the observer. */
function watch(satellite: Satellite, pass: Pass, place: Place): void {
  const { setClock, select, setSheetOpen } = useStore.getState();
  const start = pass.visibility.kind === 'visible' ? pass.visibility.from : (pass.rise ?? pass.peak).time;
  setClock((_, wall) => ({ ...jumpTo(LIVE, start - LEAD_IN, wall), rate: 10 }));
  select(satellite.id);
  setSheetOpen(false);
  showPass(place, satellite);
}

const REASONS = {
  daylight: 'The sky will be too bright to see it.',
  shadow: 'It stays in the Earth’s shadow, so it will be dark.',
} as const;

function Moment({ name, point, zone }: { name: string; point: PassPoint | null; zone: string }) {
  return (
    <div>
      <dt className="text-sm text-dim">{name}</dt>
      <dd>{point ? formatTimeWithSeconds(point.time, zone) : 'Always up'}</dd>
      <dd className="text-sm text-dim">
        {point && `${compassShort(point.azimuth)}, ${formatDegrees(Math.max(0, point.elevation))}`}
      </dd>
    </div>
  );
}

interface Props {
  readonly pass: Pass;
  readonly satellite: Satellite;
  readonly place: Place;
  readonly open: boolean;
  readonly onToggle: () => void;
}

export function PassRow({ pass, satellite, place, open, onToggle }: Props) {
  const { peak, rise, set, visibility } = pass;
  const visible = visibility.kind === 'visible';
  const shownFrom = visible ? visibility.from : (rise ?? peak).time;
  const best = visible ? visibility.best : peak;
  return (
    <li className={open ? 'rounded-field bg-field' : ''}>
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="grid w-full grid-cols-[3.25rem_1fr_auto] items-baseline gap-x-3 rounded-field px-3 py-2.5 text-left transition-colors hover:bg-raise"
      >
        <span className={`text-lg leading-6 ${visible ? 'font-semibold' : 'text-dim'}`}>
          {formatTime(shownFrom, place.zone)}
        </span>
        <span className="min-w-0">
          <span className={`block truncate leading-6 ${visible ? 'font-semibold' : ''}`}>
            {familiarName(satellite.id) ?? satellite.name}
          </span>
          <span className="block text-sm text-dim">{describeHeight(best.elevation, best.azimuth)}
            {isRocketBody(satellite.name) && ', spent rocket stage'}</span>
        </span>
        <span className="text-dim" title="Highest point above the horizon while you can see it">
          {formatDegrees(best.elevation)}
        </span>
      </button>
      {open && (
        <div className="space-y-4 px-3 pt-1 pb-4">
          <p className="text-sm">
            {visibility.kind === 'visible' ? (
              <>
                Look out from{' '}
                <strong className="text-sun">
                  {formatTimeWithSeconds(visibility.from, place.zone)} to{' '}
                  {formatTimeWithSeconds(visibility.to, place.zone)}
                </strong>
                , if the sky is clear. It looks like a steady moving star.
              </>
            ) : (
              REASONS[visibility.kind]
            )}
          </p>
          <SkyChart pass={pass} place={place} />
          <dl className="grid grid-cols-3 gap-2">
            <Moment name="Rises" point={rise} zone={place.zone} />
            <Moment name="Peaks" point={peak} zone={place.zone} />
            <Moment name="Sets" point={set} zone={place.zone} />
          </dl>
          <QuietButton className="w-full bg-raise hover:bg-press" onClick={() => watch(satellite, pass, place)}>
            Watch this pass on the globe
          </QuietButton>
        </div>
      )}
    </li>
  );
}
