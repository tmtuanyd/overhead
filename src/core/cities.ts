export interface City {
  readonly name: string;
  readonly country: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly searchText: string;
}

type CityRow = readonly [name: string, ascii: string, country: string, latitude: number, longitude: number];

const fold = (text: string): string =>
  text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export const decodeCities = (rows: readonly CityRow[]): City[] =>
  rows.map(([name, ascii, country, latitude, longitude]) => ({
    name,
    country,
    latitude,
    longitude,
    searchText: fold(`${ascii || name}, ${country}`),
  }));

/** Cities are stored largest first, so among equal matches the one people mean comes first. */
export function searchCities(cities: readonly City[], text: string, limit: number): City[] {
  const query = fold(text).trim();
  if (query === '') return [];
  const starts = cities.filter((city) => city.searchText.startsWith(query));
  if (starts.length >= limit) return starts.slice(0, limit);
  const inside = cities.filter(
    (city) => !city.searchText.startsWith(query) && city.searchText.includes(query),
  );
  return [...starts, ...inside].slice(0, limit);
}

let cities: Promise<City[]> | undefined;

/** Downloaded the first time the search box is used. A failure may be retried. */
export function loadCities(): Promise<City[]> {
  cities ??= fetch('/data/cities.json')
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json() as Promise<CityRow[]>;
    })
    .then(decodeCities)
    .catch((error: unknown) => {
      cities = undefined;
      throw error;
    });
  return cities;
}
