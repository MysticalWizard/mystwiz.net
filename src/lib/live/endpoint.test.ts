import type { APIContext } from 'astro';
import { expect, it, vi } from 'vitest';

vi.mock('./index', () => ({ getBoardSnapshot: async () => ({}) }));

const answer = async (isPrerendered: boolean) => {
  const { GET } = await import('../../pages/api/board.json');
  return (await GET({ isPrerendered } as APIContext)) as Response;
};

it('lets the edge answer with a stale board while it refreshes, but not the browser', async () => {
  const { headers } = await answer(false);
  expect(headers.get('Cache-Control')).toBe('public, max-age=30');
  const edge = headers.get('Cloudflare-CDN-Cache-Control');
  expect(edge).toContain('max-age=30, stale-while-revalidate=60');
  // s-maxage would turn stale-while-revalidate off at the edge.
  expect(edge).not.toContain('s-maxage');
});
