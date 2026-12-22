import { useState } from 'react';

import { loadCities, searchCities, type City } from '@/core/cities';
import { parseCoordinates, type Coordinates } from '@/core/coordinates';
import { formatCoordinates } from '@/core/format';
import { showPlace } from '@/features/globe/view';
import { useStore, type Place } from '@/state/store';
import { PrimaryButton } from '@/ui/button';
import { Combobox, type Option } from '@/ui/combobox';
import { Icon } from '@/ui/icons';

type Choice = Coordinates & { readonly name: string };

const EXAMPLES: readonly Choice[] = [
  { name: 'London', latitude: 51.507, longitude: -0.128 },
  { name: 'New York', latitude: 40.752, longitude: -73.982 },
  { name: 'Sydney', latitude: -33.868, longitude: 151.209 },
  { name: 'Hanoi', latitude: 21.033, longitude: 105.85 },
];

const cityOption = (city: City): Option<Choice> => ({
  key: `${city.latitude},${city.longitude}`,
  value: city,
  title: city.name,
  detail: city.country,
});

function placeOptions(cities: readonly City[], text: string): Option<Choice>[] {
  const typed = parseCoordinates(text);
  if (!typed) return searchCities(cities, text, 7).map(cityOption);
  const name = formatCoordinates(typed.latitude, typed.longitude);
  return [{ key: 'typed', value: { name, ...typed }, title: name, detail: 'Use these coordinates' }];
}

const GEOLOCATION_ERRORS: Readonly<Record<number, string>> = {
  1: 'Location access was refused. Search for a city instead, or allow it in your browser settings.',
  2: 'Your device could not work out where it is. Search for a city instead.',
  3: 'Finding your location took too long. Try again, or search for a city.',
};

async function toPlace({ name, latitude, longitude }: Choice): Promise<Place> {
  const { default: findZone } = await import('@photostructure/tz-lookup');
  return { name, latitude, longitude, zone: findZone(latitude, longitude) };
}

export function PlacePicker({ onChosen }: { readonly onChosen?: () => void }) {
  const [text, setText] = useState('');
  const [cities, setCities] = useState<readonly City[]>([]);
  const [status, setStatus] = useState<'idle' | 'locating'>('idle');
  const [problem, setProblem] = useState<string | null>(null);

  const options = placeOptions(cities, text);

  const choose = async (choice: Choice): Promise<void> => {
    setProblem(null);
    try {
      const place = await toPlace(choice);
      useStore.getState().setPlace(place);
      showPlace(place);
      onChosen?.();
    } catch (error) {
      console.error('Could not load time zones', error);
      setProblem('That place could not be loaded. Check your connection and try again.');
    }
  };

  const locate = (): void => {
    if (!('geolocation' in navigator)) {
      setProblem('This browser cannot share a location. Search for a city instead.');
      return;
    }
    setStatus('locating');
    setProblem(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setStatus('idle');
        // About a kilometre is plenty for satellites, and more than that is nobody's business.
        const round = (n: number): number => Math.round(n * 100) / 100;
        void choose({
          name: 'your location',
          latitude: round(coords.latitude),
          longitude: round(coords.longitude),
        });
      },
      (error) => {
        setStatus('idle');
        setProblem(GEOLOCATION_ERRORS[error.code] ?? GEOLOCATION_ERRORS[2]);
      },
      { timeout: 12_000, maximumAge: 600_000 },
    );
  };

  return (
    <div className="space-y-3">
      <PrimaryButton className="w-full" onClick={locate} disabled={status === 'locating'}>
        <Icon name="locate" />
        {status === 'locating' ? 'Finding you' : 'Use my location'}
      </PrimaryButton>
      <Combobox
        label="Choose a place"
        placeholder="City, or 21.03, 105.85"
        text={text}
        onText={setText}
        options={options}
        onFocus={() => {
          loadCities().then(setCities, () =>
            setProblem('The city list could not be loaded. Coordinates still work.'),
          );
        }}
        empty="No large city by that name. Try a bigger one nearby, or type coordinates."
        onChoose={(choice) => {
          setText('');
          void choose(choice);
        }}
      />
      {problem && (
        <p role="alert" className="text-sm text-warn">
          {problem}
        </p>
      )}
      <p className="text-sm text-dim">
        Or try{' '}
        {EXAMPLES.map((example, i) => (
          <span key={example.name}>
            {i > 0 && (i === EXAMPLES.length - 1 ? ' or ' : ', ')}
            <button type="button" className="text-link" onClick={() => void choose(example)}>
              {example.name}
            </button>
          </span>
        ))}
        . Your location stays in this browser.
      </p>
    </div>
  );
}
