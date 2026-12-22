import { useMemo, useState } from 'react';

import { ORBIT_LABELS, type Satellite } from '@/core/classify';
import { familiarName, searchSatellites } from '@/core/search';
import { showSatellite } from '@/features/globe/view';
import { useStore } from '@/state/store';
import { Combobox, type Option } from '@/ui/combobox';
import { useCatalogue } from './catalogue-provider';

const SUGGESTIONS = 8;

const toOption = (satellite: Satellite): Option<Satellite> => ({
  key: String(satellite.id),
  value: satellite,
  title: familiarName(satellite.id) ?? satellite.name,
  detail: `${satellite.id}, ${ORBIT_LABELS[satellite.orbit].name.toLowerCase()}`,
});

export function SatelliteSearch() {
  const catalogue = useCatalogue();
  const [text, setText] = useState('');
  const select = useStore((state) => state.select);
  const options = useMemo(
    () => searchSatellites(catalogue?.satellites ?? [], text, SUGGESTIONS).map(toOption),
    [catalogue, text],
  );
  return (
    <Combobox
      label="Find a satellite"
      placeholder="Name or catalogue number"
      text={text}
      onText={setText}
      options={options}
      empty={
        catalogue
          ? 'No active satellite matches. Try part of the name, such as "starlink 30", or a number.'
          : 'Satellites are still loading.'
      }
      onChoose={(satellite) => {
        setText('');
        select(satellite.id);
        showSatellite(satellite);
      }}
    />
  );
}
