import { useMemo } from 'react';

import { GROUP_LABELS, ORBIT_LABELS, orbitShape, type Satellite } from '@/core/classify';
import { jumpTo, LIVE } from '@/core/clock';
import { epochMs } from '@/core/elements';
import {
  describeHeight,
  formatCoordinates,
  formatDay,
  formatDegrees,
  formatDuration,
  formatKm,
  formatPeriod,
  formatSpeed,
  formatTime,
} from '@/core/format';
import { createObserver, lookAngle, stateAt, toGeodetic } from '@/core/frames';
import { reliability } from '@/core/reliability';
import { familiarName, isRocketBody } from '@/core/search';
import { isSunlit } from '@/core/sun';
import { ORBIT_COLORS } from '@/features/globe/palette';
import { satrecOf } from '@/features/globe/satrecs';
import { showPass, showSatellite } from '@/features/globe/view';
import { usePasses, type PassQuery } from '@/features/overhead/use-passes';
import { useSimTime } from '@/features/time/use-sim-time';
import { useStore, type Place } from '@/state/store';
import { IconButton, QuietButton } from '@/ui/button';

const HOUR = 3_600_000;
const NEXT_PASSES = 4;
const SEARCH_HOURS = 72;

/** Mean elements describe an average orbit, so the last digit would be false precision. */
const roundTo10 = (km: number): number => Math.round(km / 10) * 10;

function Fact({ name, children }: { readonly name: string; readonly children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5">
      <dt className="text-dim">{name}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

function NextPasses({ satellite, place, time }: { satellite: Satellite; place: Place; time: number }) {
  const hour = Math.floor(time / HOUR) * HOUR;
  const query = useMemo<PassQuery>(
    () => ({ rows: [satellite.row], place, from: hour, hours: SEARCH_HOURS }),
    [satellite, place, hour],
  );
  const { passes, searching } = usePasses(query);
  const coming = passes.filter((pass) => (pass.set?.time ?? Infinity) > time).slice(0, NEXT_PASSES);
  const state = stateAt(satrecOf(satellite), time);
  const observer = createObserver(place.latitude, place.longitude);
  const now = state && lookAngle(observer, state.position);
  const alwaysUp = coming.length > 0 && coming.every((pass) => !pass.rise && !pass.set);

  return (
    <section>
      <h3 className="font-semibold">Over {place.name}</h3>
      {now && (
        <p className="text-sm text-dim">
          {now.elevation > 0
            ? `Above the horizon now. ${describeHeight(now.elevation, now.azimuth)}.`
            : 'Below the horizon now.'}
        </p>
      )}
      {searching && passes.length === 0 ? (
        <p className="mt-1 text-sm text-dim">Looking for passes.</p>
      ) : alwaysUp ? (
        <p className="mt-1 text-sm text-dim">It never sets from here.</p>
      ) : coming.length === 0 ? (
        <p className="mt-1 text-sm text-dim">
          {now && now.elevation > 0
            ? 'It stays in view for the next three days.'
            : 'It does not climb above 10° in the next three days.'}
        </p>
      ) : (
        <ul className="-mx-2 mt-1.5">
          {coming.map((pass) => {
            const start = (pass.rise ?? pass.peak).time;
            const visible = pass.visibility.kind === 'visible';
            return (
              <li key={pass.peak.time}>
                <button
                  type="button"
                  className="flex w-full items-baseline justify-between gap-3 rounded-md px-2 py-2 text-left hover:bg-raise"
                  onClick={() => {
                    useStore.getState().setClock((_, wall) => ({ ...jumpTo(LIVE, start, wall), rate: 10 }));
                    showPass(place, satellite);
                  }}
                >
                  <span>
                    {formatDay(start, place.zone)}, {formatTime(start, place.zone)}
                  </span>
                  <span className={`text-sm ${visible ? 'text-sun' : 'text-dim'}`}>
                    {visible
                      ? satellite.groups.has('bright')
                        ? 'visible'
                        : 'sunlit, faint'
                      : pass.visibility.kind === 'shadow'
                        ? 'in shadow'
                        : 'daylight'}
                    , {formatDegrees(pass.peak.elevation)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function SatellitePanel({ satellite }: { readonly satellite: Satellite }) {
  const time = useSimTime(500);
  const place = useStore((state) => state.place);
  const select = useStore((state) => state.select);
  const state = stateAt(satrecOf(satellite), time);
  const ground = state && toGeodetic(state.position);
  const [, , , , meanMotion, eccentricity, inclination] = satellite.row;
  const shape = orbitShape(meanMotion, eccentricity);
  const epoch = epochMs(satellite.row);
  const trust = reliability(time, epoch);
  const familiar = familiarName(satellite.id);
  const launched = /^(\d{4})-/.exec(satellite.designator)?.[1];
  const groups = [...satellite.groups].map((group) => GROUP_LABELS[group]);

  return (
    <article aria-label={satellite.name} className="space-y-6">
      <header className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl leading-8 font-semibold break-words">{familiar ?? satellite.name}</h2>
          <p className="text-sm text-dim">
            {familiar && `${satellite.name}, `}no. {satellite.id}
            {launched && `, launched ${launched}`}
          </p>
          {isRocketBody(satellite.name) && <p className="text-sm text-dim">Spent rocket stage</p>}
          {groups.length > 0 && <p className="text-sm text-dim">{groups.join(', ')}</p>}
        </div>
        <IconButton icon="close" label="Close details" className="-mt-1.5 -mr-2" onClick={() => select(null)} />
      </header>

      {state && ground ? (
        <section className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <p>
              <span className="block text-sm text-dim">Altitude</span>
              <span className="text-xl font-semibold">{formatKm(ground.altitudeKm)}</span>
            </p>
            <p>
              <span className="block text-sm text-dim">Speed</span>
              <span className="text-xl font-semibold">{formatSpeed(state.inertialSpeed)}</span>
            </p>
          </div>
          <p className="text-sm text-dim">
            Above {formatCoordinates(ground.latitude, ground.longitude)},{' '}
            {isSunlit(state.position, time) ? 'in sunlight' : 'in the Earth’s shadow'}.
          </p>
        </section>
      ) : (
        <p role="status" className="text-warn">
          Its position can&rsquo;t be calculated for this time. The orbit may have decayed, or the time is too
          far from the data.
        </p>
      )}

      <dl className="divide-y divide-line">
        <Fact name="Orbit">
          <span className="mr-2 inline-block size-2.5 rounded-full" style={{ background: ORBIT_COLORS[satellite.orbit] }} />
          {ORBIT_LABELS[satellite.orbit].name}
        </Fact>
        <Fact name="Circles the Earth in">{formatPeriod(shape.periodMinutes)}</Fact>
        <Fact name="Lowest point">About {formatKm(roundTo10(shape.perigeeKm))}</Fact>
        <Fact name="Highest point">About {formatKm(roundTo10(shape.apogeeKm))}</Fact>
        <Fact name="Tilt to the equator">{inclination.toFixed(1)}°</Fact>
        <Fact name="Orbit measured">
          <span className={trust === 'good' ? '' : 'text-warn'}>
            {formatDuration(time - epoch)} {time >= epoch ? 'earlier' : 'later'}
          </span>
        </Fact>
      </dl>
      {trust !== 'good' && (
        <p className="text-sm text-warn">
          {trust === 'rough'
            ? 'The orbit was measured days away from this time, so expect errors of tens of kilometres.'
            : 'The orbit was measured too far from this time for the position to be reliable.'}
        </p>
      )}

      {place && <NextPasses satellite={satellite} place={place} time={time} />}
      <QuietButton className="w-full" onClick={() => showSatellite(satellite)}>
        Centre the globe on it
      </QuietButton>
    </article>
  );
}

/** Phones: just enough to follow the satellite while the globe and time controls stay in view. */
export function SatelliteCard({ satellite }: { readonly satellite: Satellite }) {
  const time = useSimTime(500);
  const { select, setSheet } = useStore.getState();
  const state = stateAt(satrecOf(satellite), time);
  return (
    <article aria-label={satellite.name} className="flex items-center gap-1 rounded-field bg-field py-1.5 pr-1 pl-4">
      <div className="min-w-0 flex-1">
        <h2 className="truncate font-semibold">{familiarName(satellite.id) ?? satellite.name}</h2>
        <p className="truncate text-sm text-dim">
          {state
            ? `${formatKm(toGeodetic(state.position).altitudeKm)} up, ${formatSpeed(state.inertialSpeed)}`
            : 'No position for this time'}
        </p>
      </div>
      <button
        type="button"
        className="min-h-11 rounded-md px-3 font-medium text-sun hover:bg-raise"
        onClick={() => setSheet('details')}
      >
        Details
      </button>
      <IconButton icon="close" label="Close details" onClick={() => select(null)} />
    </article>
  );
}
