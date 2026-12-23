import { z } from 'zod';

import { apiError, elementsPayload } from './contract';

const json = (schema: z.ZodType) => ({
  'application/json': { schema: z.toJSONSchema(schema, { target: 'draft-2020-12' }) },
});

/** The API described from the same schemas that validate it. Written to docs/openapi.json. */
export const openApiDocument = {
  openapi: '3.1.0',
  info: { title: 'Overhead', version: '1.0.0' },
  paths: {
    '/api/elements': {
      get: {
        summary: 'Current orbital elements for every active satellite and the brightest others',
        responses: {
          200: {
            description: 'Elements, with their age and origin. Cached; supports If-None-Match.',
            content: json(elementsPayload),
          },
          304: { description: 'Not changed since the given ETag' },
          503: { description: 'No data, not even the snapshot. Retry-After is set.', content: json(apiError) },
        },
      },
    },
    '/api/health': {
      get: {
        summary: 'For an uptime monitor. `degraded` means working, but not on current data.',
        responses: {
          200: {
            description: 'Working',
            content: json(
              z.object({
                status: z.enum(['ok', 'degraded']),
                elements: elementsPayload.shape.status,
                retrievedAt: elementsPayload.shape.retrievedAt,
                satellites: z.number().int(),
              }),
            ),
          },
          503: { description: 'Down', content: json(z.object({ status: z.literal('down') })) },
        },
      },
    },
  },
};
