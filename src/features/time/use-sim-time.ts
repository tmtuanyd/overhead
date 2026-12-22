import { useEffect, useState } from 'react';

import { timeOf } from '@/core/clock';
import { useStore } from '@/state/store';

/** The simulated time for text on screen, refreshed a few times a second at most. */
export function useSimTime(refreshMs: number): number {
  const clock = useStore((state) => state.clock);
  const [wall, setWall] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setWall(Date.now()), refreshMs);
    return () => clearInterval(timer);
  }, [refreshMs]);
  // Right after a change the last tick is older than the clock's anchor.
  return timeOf(clock, clock.mode === 'manual' ? Math.max(wall, clock.wallAnchor) : wall);
}

const browserZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

/** Times are shown on the clocks of the chosen place, or of this device without one. */
export function useZone(): string {
  return useStore((state) => state.place?.zone) ?? browserZone();
}
