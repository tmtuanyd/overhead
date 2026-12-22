import { Fragment, useState } from 'react';

import { formatDay, zoneName } from '@/core/format';
import type { Pass } from '@/core/passes';
import { useCatalogue } from '@/features/catalogue/catalogue-provider';
import { useStore, type Place } from '@/state/store';
import { PassRow } from './pass-row';
import { PlacePicker } from './place-picker';
import { useTonight } from './tonight';

const PAGE = 20;
const passKey = (pass: Pass): string => `${pass.satelliteId}-${Math.round(pass.peak.time / 60_000)}`;

function Intro() {
  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <h2 className="text-xl font-semibold">What passes over you tonight?</h2>
        <p className="text-dim">
          Choose where you are, and see when to look up for the brightest satellites.
        </p>
      </div>
      <PlacePicker />
    </div>
  );
}

type Scope = 'best' | 'visible' | 'all';

const startOf = (pass: Pass): number =>
  pass.visibility.kind === 'visible' ? pass.visibility.from : (pass.rise ?? pass.peak).time;

function summary(best: number, visible: number): string {
  if (visible === 0) {
    return 'Nothing bright will be visible in the next 24 hours. A satellite needs sunlight on it while your sky is dark, and here the two do not overlap.';
  }
  if (best === 0) return 'No high passes in the next 24 hours, but some lower ones are worth a try.';
  return `The best ${best === 1 ? 'pass' : `${best} passes`} of the next 24 hours, if your sky is clear.`;
}

function PassList({ place }: { readonly place: Place }) {
  const catalogue = useCatalogue();
  const { passes, highlights, searching } = useTonight();
  const [scope, setScope] = useState<Scope>('best');
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);

  if (passes.length === 0 && searching) {
    return (
      <p role="status" className="text-dim">
        Working out the next 24 hours.
      </p>
    );
  }
  const visible = passes.filter((pass) => pass.visibility.kind === 'visible');
  const lists: Readonly<Record<Scope, readonly Pass[]>> = { best: highlights, visible, all: passes };
  const wanted = [...lists[scope]].sort((a, b) => startOf(a) - startOf(b));
  const rows = wanted.slice(0, limit);

  return (
    <div className="space-y-3">
      <p className="text-dim">{summary(highlights.length, visible.length)}</p>
      <label className="flex items-center gap-3">
        <span className="text-sm text-dim">Show</span>
        <select
          value={scope}
          onChange={(event) => {
            setScope(event.target.value as Scope);
            setLimit(PAGE);
          }}
          className="select h-11 flex-1 rounded-field bg-field pr-9 pl-3 transition-colors hover:bg-raise"
        >
          <option value="best">Best passes ({highlights.length})</option>
          <option value="visible">Everything visible ({visible.length})</option>
          <option value="all">All, even if you can&rsquo;t see it ({passes.length})</option>
        </select>
      </label>
      <ul className="-mx-3">
        {rows.map((pass, i) => {
          const index = catalogue?.indexOf.get(pass.satelliteId);
          const satellite = index === undefined ? undefined : catalogue?.satellites[index];
          if (!satellite) return null;
          const key = passKey(pass);
          const day = formatDay(startOf(pass), place.zone);
          const newDay = i === 0 || day !== formatDay(startOf(rows[i - 1]), place.zone);
          return (
            <Fragment key={key}>
              {newDay && <li className="px-3 pt-3 pb-1 text-sm text-dim">{day}</li>}
              <PassRow
                pass={pass}
                satellite={satellite}
                place={place}
                open={open === key}
                onToggle={() => setOpen(open === key ? null : key)}
              />
            </Fragment>
          );
        })}
      </ul>
      {wanted.length > rows.length && (
        <button type="button" className="text-link" onClick={() => setLimit(limit + PAGE)}>
          Show {Math.min(PAGE, wanted.length - rows.length)} more
        </button>
      )}
    </div>
  );
}

export function OverheadPanel() {
  const place = useStore((state) => state.place);
  const [changing, setChanging] = useState(false);
  if (!place) return <Intro />;
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold">Tonight over {place.name}</h2>
        <p className="text-sm text-dim">
          {/* eslint-disable-next-line react-hooks/purity -- only the summer or winter name depends on it */}
          Local time, {zoneName(Date.now(), place.zone)}.{' '}
          <button type="button" className="text-link" onClick={() => setChanging(!changing)} aria-expanded={changing}>
            {changing ? 'Keep this place' : 'Change place'}
          </button>
          {', '}
          <button type="button" className="text-link" onClick={() => useStore.getState().setPlace(null)}>
            forget it
          </button>
        </p>
      </div>
      {changing && <PlacePicker onChosen={() => setChanging(false)} />}
      <PassList key={`${place.latitude},${place.longitude}`} place={place} />
    </div>
  );
}
