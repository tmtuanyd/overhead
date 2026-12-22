import type { OrbitType } from '@/core/classify';

/** Shared by the shader and the legend, so a dot and its key can never disagree. */
export const ORBIT_COLORS: Readonly<Record<OrbitType, string>> = {
  LEO: '#dfe9f5',
  MEO: '#f2bb4e',
  GEO: '#ef7c5d',
  HEO: '#6fd0b4',
};

export const SUNLIGHT = '#ffd08a';
