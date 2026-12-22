/** Stands in for a dependency's file that we never call. See next.config.ts. */
export default function unavailable(): never {
  throw new Error('This module is left out of the build.');
}
