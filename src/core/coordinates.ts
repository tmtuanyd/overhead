export interface Coordinates {
  readonly latitude: number;
  readonly longitude: number;
}

const NUMBER = String.raw`([+-]?\d{1,3}(?:\.\d+)?)\s*°?\s*`;
const PATTERN = new RegExp(`^${NUMBER}([ns])?[\\s,;]+${NUMBER}([ew])?$`, 'i');

/** Reads "21.03, 105.85" or "33.9 S 151.2 E". Null when it is not a place on Earth. */
export function parseCoordinates(text: string): Coordinates | null {
  const match = PATTERN.exec(text.trim());
  if (!match) return null;
  const latitude = Number(match[1]) * (match[2]?.toLowerCase() === 's' ? -1 : 1);
  const longitude = Number(match[3]) * (match[4]?.toLowerCase() === 'w' ? -1 : 1);
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}
