import { elementsService } from '@/server/elements';

export const dynamic = 'force-dynamic';

/**
 * For an uptime monitor. `degraded` means the app works but is not on current data. Safe to
 * poll: it goes through the same slots as the data route, so it cannot add downloads.
 */
export async function GET(): Promise<Response> {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    const { status, retrievedAt, satellites } = await elementsService.current();
    return Response.json(
      { status: status === 'fresh' ? 'ok' : 'degraded', elements: status, retrievedAt, satellites: satellites.length },
      { headers },
    );
  } catch {
    return Response.json({ status: 'down' }, { status: 503, headers });
  }
}
