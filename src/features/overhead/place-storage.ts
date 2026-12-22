import type { Place } from '@/state/store';

const KEY = 'overhead.place';

function isPlace(value: unknown): value is Place {
  if (typeof value !== 'object' || value === null) return false;
  const place = value as Partial<Record<keyof Place, unknown>>;
  return (
    typeof place.name === 'string' &&
    typeof place.zone === 'string' &&
    typeof place.latitude === 'number' &&
    Math.abs(place.latitude) <= 90 &&
    typeof place.longitude === 'number' &&
    Math.abs(place.longitude) <= 180
  );
}

/** Storage can be blocked or full; the app then simply forgets the place between visits. */
export function readPlace(): Place | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return isPlace(value) ? value : null;
  } catch {
    return null;
  }
}

export function writePlace(place: Place | null): void {
  try {
    if (place) localStorage.setItem(KEY, JSON.stringify(place));
    else localStorage.removeItem(KEY);
  } catch {
    // Nothing to do: see above.
  }
}
