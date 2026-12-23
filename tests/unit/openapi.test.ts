import { expect, it } from 'vitest';

import { openApiDocument } from '@/server/openapi';

/** After changing a schema, run `npm test -- -u` to rewrite the document. */
it('docs/openapi.json matches the schemas', async () => {
  await expect(`${JSON.stringify(openApiDocument, null, 2)}\n`).toMatchFileSnapshot('../../docs/openapi.json');
});
