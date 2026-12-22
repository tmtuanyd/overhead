import { log } from '@/server/log';
import type { ApiError } from '@/server/contract';
import { elementsService } from '@/server/elements';

/**
 * Current orbital elements for the whole catalogue. The request carries no parameters that
 * reach CelesTrak, so no amount of traffic here can cause extra traffic there.
 */
export async function GET(request: Request): Promise<Response> {
  const requestId = request.headers.get('x-vercel-id') ?? crypto.randomUUID();
  const started = performance.now();
  try {
    const payload = await elementsService.current();
    const etag = `"${payload.version}-${payload.status}-${payload.retrievedAt}"`;
    const headers = {
      'Cache-Control': 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600',
      ETag: etag,
      'X-Request-Id': requestId,
    };
    // A proxy that compresses the body turns our tag into a weak one.
    const known = request.headers.get('if-none-match')?.replace(/^W\//, '') === etag;
    log.info('elements.served', {
      requestId,
      status: payload.status,
      ageMinutes: Math.round((Date.now() - Date.parse(payload.retrievedAt)) / 60_000),
      satellites: payload.satellites.length,
      notModified: known,
      ms: Math.round(performance.now() - started),
    });
    return known ? new Response(null, { status: 304, headers }) : Response.json(payload, { headers });
  } catch (error) {
    log.error('elements.failed', {
      requestId,
      reason: error instanceof Error ? error.message : String(error),
    });
    const body: ApiError = {
      error: {
        code: 'elements_unavailable',
        message: 'Orbital data could not be loaded. Try again in a minute.',
        requestId,
      },
    };
    return Response.json(body, {
      status: 503,
      headers: { 'Cache-Control': 'no-store', 'Retry-After': '60', 'X-Request-Id': requestId },
    });
  }
}
