import type { SkyLight } from '@/core/sun';

/** What the sky looks like at each stage of twilight. Used by the time strip and sky charts. */
export const SKY_COLORS: Readonly<Record<SkyLight, string>> = {
  day: '#8fbfe8',
  civil: '#e39a6c',
  nautical: '#4d5796',
  astronomical: '#222a5c',
  night: '#0f1533',
};
