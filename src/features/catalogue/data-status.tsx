import { formatDate, formatDuration } from '@/core/format';
import { useSimTime } from '@/features/time/use-sim-time';
import { useCatalogue } from './catalogue-provider';

/** Always on screen: how old the data is, and whether it is the copy shipped with the app. */
export function DataStatus() {
  const catalogue = useCatalogue();
  useSimTime(30_000); // re-render now and then so that the age keeps up
  if (!catalogue) return null;
  // eslint-disable-next-line react-hooks/purity -- the age is measured from now by definition
  const age = formatDuration(Date.now() - catalogue.retrievedAt);
  return (
    <p className="text-sm text-dim">
      {catalogue.status === 'snapshot' ? (
        <span className="text-warn">
          Saved data from {formatDate(catalogue.retrievedAt, 'UTC')}, {age} old. Live data from{' '}
        </span>
      ) : (
        <>Orbits downloaded {age} ago from </>
      )}
      <a className="text-link" href="https://celestrak.org/" rel="noreferrer" target="_blank">
        CelesTrak
      </a>
      {catalogue.status === 'snapshot' ? (
        <span className="text-warn"> is not available right now.</span>
      ) : (
        catalogue.status === 'stale' && <span className="text-warn">, which is late updating.</span>
      )}
    </p>
  );
}
