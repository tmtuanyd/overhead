import { z } from 'zod';

import type { ElementRow, ElementsPayload } from '@/core/elements';

const catalogueNumber = z.number().int().min(1).max(999_999_999);

const elementRow = z.tuple([
  catalogueNumber.describe('NORAD catalogue number, up to nine digits'),
  z.string().min(1).max(64).describe('Name'),
  z.string().max(16).describe('International designator'),
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?$/)
    .describe('Epoch, UTC, to the microsecond'),
  z.number().positive().max(20).describe('Mean motion, revolutions per day'),
  z.number().min(0).lt(1).describe('Eccentricity'),
  z.number().min(0).max(180).describe('Inclination, degrees'),
  z.number().min(0).max(360).describe('Right ascension of the ascending node, degrees'),
  z.number().min(0).max(360).describe('Argument of perigee, degrees'),
  z.number().min(0).max(360).describe('Mean anomaly, degrees'),
  z.number().describe('BSTAR drag term, inverse Earth radii'),
  z.number().describe('First derivative of mean motion'),
  z.number().describe('Second derivative of mean motion'),
]) satisfies z.ZodType<ElementRow>;

const catalogueNumbers = z.array(catalogueNumber);

export const elementsPayload = z.object({
  version: z.literal(1),
  status: z
    .enum(['fresh', 'stale', 'snapshot'])
    .describe('snapshot: CelesTrak could not be reached, so this is the copy shipped with the app'),
  retrievedAt: z.iso.datetime().describe('When these elements were downloaded from CelesTrak'),
  bright: catalogueNumbers,
  groups: z.object({
    stations: catalogueNumbers,
    navigation: catalogueNumbers,
    weather: catalogueNumbers,
    earth: catalogueNumbers,
    science: catalogueNumbers,
  }),
  satellites: z.array(elementRow),
}) satisfies z.ZodType<ElementsPayload>;

/** The only shape an API error takes. */
export const apiError = z.object({
  error: z.object({
    code: z.enum(['elements_unavailable']),
    message: z.string(),
    requestId: z.string(),
  }),
});
export type ApiError = z.infer<typeof apiError>;

export const elementRowSchema = elementRow;
