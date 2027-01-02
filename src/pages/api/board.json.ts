// Departure board data: every source fetched in parallel with a short deadline and cached
// per source, always answering with the last good values and an updatedAt per source.
// Runs on request on Cloudflare; the board polls it every minute.
import type { APIRoute } from 'astro';
import { getBoardSnapshot } from '../../lib/live';

export const prerender = false;

export const GET: APIRoute = async ({ isPrerendered }) => {
  const snapshot = await getBoardSnapshot(!isPrerendered);
  return Response.json(snapshot, {
    headers: isPrerendered
      ? { 'Cache-Control': 'public, max-age=300' }
      : {
          'Cache-Control': 'public, max-age=30',
          // For Workers Cache only: a board up to a minute past its time is answered at once
          // and refreshed in the background, so nobody waits for the sources. Browsers don't
          // get this, or every poll would show the previous poll's board. No s-maxage: it
          // turns stale-while-revalidate off.
          'Cloudflare-CDN-Cache-Control':
            'public, max-age=30, stale-while-revalidate=60, stale-if-error=60',
        },
  });
};
