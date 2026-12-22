/** Conversions between instants and the wall clock of an IANA time zone. */

const formatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(zone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(zone, formatter);
  }
  return formatter;
}

/** Milliseconds to add to UTC to get the zone's wall clock at that instant. */
export function zoneOffset(time: number, zone: string): number {
  const parts: Record<string, string> = {};
  for (const part of partsFormatter(zone).formatToParts(time)) parts[part.type] = part.value;
  const wall = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  return wall - Math.floor(time / 1000) * 1000;
}

/** `2026-12-22T21:30`, the format of a datetime-local input. */
export function toLocalInput(time: number, zone: string): string {
  return new Date(time + zoneOffset(time, zone)).toISOString().slice(0, 16);
}

/** The instant at which the zone's clocks show the given datetime-local value. */
export function fromLocalInput(value: string, zone: string): number | null {
  const wall = Date.parse(`${value}Z`);
  if (Number.isNaN(wall)) return null;
  // The offset depends on the answer, so guess once and correct once. In the hour that
  // clocks skip in spring this lands on the moment just after the change.
  const guess = wall - zoneOffset(wall, zone);
  return wall - zoneOffset(guess, zone);
}
