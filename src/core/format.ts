/** Text for people. Everything here is pure, so the interface never formats by hand. */

const whole = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const formatCount = (n: number): string => whole.format(n);
export const formatKm = (km: number): string => `${whole.format(km)} km`;
export const formatSpeed = (kmPerSecond: number): string => `${oneDecimal.format(kmPerSecond)} km/s`;
export const formatDegrees = (degrees: number): string => `${whole.format(degrees)}°`;

export function formatPeriod(minutes: number): string {
  if (minutes < 180) return `${whole.format(minutes)} min`;
  return `${oneDecimal.format(minutes / 60)} hours`;
}

export function formatCoordinates(latitude: number, longitude: number): string {
  const ns = `${Math.abs(latitude).toFixed(1)}° ${latitude < 0 ? 'S' : 'N'}`;
  return `${ns}, ${Math.abs(longitude).toFixed(1)}° ${longitude < 0 ? 'W' : 'E'}`;
}

/** "2 h 14 min", "3 days": the two largest units that matter. */
export function formatDuration(ms: number): string {
  const minutes = Math.round(Math.abs(ms) / 60_000);
  if (minutes < 1) return 'less than a minute';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return minutes % 60 === 0 ? `${hours} h` : `${hours} h ${minutes % 60} min`;
  return `${Math.round(hours / 24)} days`;
}

const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
export const compassName = (azimuth: number): string => COMPASS[Math.round(azimuth / 45) % 8];

const SHORT = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const compassShort = (azimuth: number): string => SHORT[Math.round(azimuth / 45) % 8];

/** How far to tilt your head back, in words. */
export function describeHeight(elevation: number, azimuth: number): string {
  if (elevation >= 75) return 'Almost straight up';
  const height = elevation >= 45 ? 'High' : elevation >= 25 ? 'Halfway up' : 'Low';
  return `${height} in the ${compassName(azimuth)}`;
}

const cache = new Map<string, Intl.DateTimeFormat>();
function format(time: number, zone: string, options: Intl.DateTimeFormatOptions): string {
  const key = zone + JSON.stringify(options);
  let formatter = cache.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', { timeZone: zone, ...options });
    cache.set(key, formatter);
  }
  return formatter.format(time);
}

export const formatTime = (time: number, zone: string): string =>
  format(time, zone, { hour: '2-digit', minute: '2-digit' });
export const formatTimeWithSeconds = (time: number, zone: string): string =>
  format(time, zone, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
export const formatDay = (time: number, zone: string): string =>
  format(time, zone, { weekday: 'short', day: 'numeric', month: 'short' });
export const formatDate = (time: number, zone: string): string =>
  format(time, zone, { day: 'numeric', month: 'short', year: 'numeric' });

/** "GMT+7", or a familiar abbreviation where the browser knows one. */
export function zoneName(time: number, zone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, timeZoneName: 'short' }).formatToParts(time);
  return parts.find((part) => part.type === 'timeZoneName')?.value ?? zone;
}
