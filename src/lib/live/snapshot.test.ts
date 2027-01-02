import { describe, expect, it, vi } from 'vitest';
import { createCache } from './cache';
import {
  boardSnapshot,
  type BoardContext,
  type BoardSources,
} from './snapshot';
import type { SourceContext } from './sources';

const NOW = new Date('2026-10-07T12:00:00Z');
const at = NOW.toISOString();
const ctx: BoardContext = { fetch: vi.fn(), now: () => NOW, timeoutMs: 1000 };

const sources = (overrides: Partial<BoardSources> = {}): BoardSources => ({
  twitch: async () => ({ live: true, title: 'On stream', updatedAt: at }),
  youtube: async () => ({ subscribers: 1300, updatedAt: at }),
  osu: async () => ({ globalRank: 40000, pp: 7000, updatedAt: at }),
  github: async () => ({ lastPushAt: at, updatedAt: at }),
  steam: async () => ({ online: false, updatedAt: at }),
  ...overrides,
});

describe('board snapshot', () => {
  it('leaves out sources without API keys instead of making data up', async () => {
    const snapshot = await boardSnapshot({
      sources: { github: sources().github },
      cache: createCache(),
      ctx,
      live: true,
    });
    expect(snapshot).toEqual({
      mode: 'live',
      generatedAt: at,
      data: { github: { lastPushAt: at, updatedAt: at } },
    });
  });

  it('answers live with every source when served on request', async () => {
    const snapshot = await boardSnapshot({
      sources: sources(),
      cache: createCache(),
      ctx,
      live: true,
    });
    expect(snapshot.mode).toBe('live');
    expect(snapshot.data.twitch).toEqual({
      live: true,
      title: 'On stream',
      updatedAt: at,
    });
    expect(snapshot.data.osu).toEqual({
      globalRank: 40000,
      pp: 7000,
      updatedAt: at,
    });
  });

  it('has no Twitch data in a build-time snapshot that caught the stream on air', async () => {
    const snapshot = await boardSnapshot({
      sources: sources(),
      cache: createCache(),
      ctx,
      live: false,
    });
    expect(snapshot.mode).toBe('snapshot');
    expect(snapshot.data.twitch).toBeNull();
  });

  it('keeps an off-air Twitch row in a build-time snapshot', async () => {
    const twitch = { live: false, lastStreamAt: at, updatedAt: at };
    const snapshot = await boardSnapshot({
      sources: sources({ twitch: async () => twitch }),
      cache: createCache(),
      ctx,
      live: false,
    });
    expect(snapshot.data.twitch).toEqual(twitch);
  });

  it('tells a source without a key apart from one that has never answered', async () => {
    const snapshot = await boardSnapshot({
      sources: sources({
        steam: undefined,
        osu: () => Promise.reject(new Error('401')),
      }),
      cache: createCache(),
      ctx,
      live: true,
    });
    expect(snapshot.data.steam).toBeUndefined();
    expect(snapshot.data.osu).toBeNull();
    expect(snapshot.data.youtube).not.toBeNull();
  });

  it('fetches each source once per time to live', async () => {
    const youtube = vi.fn(async () => ({ subscribers: 1, updatedAt: at }));
    const cache = createCache();
    await boardSnapshot({
      sources: sources({ youtube }),
      cache,
      ctx,
      live: true,
    });
    await boardSnapshot({
      sources: sources({ youtube }),
      cache,
      ctx,
      live: true,
    });
    expect(youtube).toHaveBeenCalledTimes(1);
  });

  it('carries line services and overrides on a live board only', async () => {
    const services = async () => ({
      lines: { cp: 'suspended' as const },
      updatedAt: at,
    });
    const live = await boardSnapshot({
      sources: { services },
      cache: createCache(),
      ctx,
      live: true,
      overrides: { yr: 'paused' },
    });
    expect(live.data).toEqual({
      services: { lines: { cp: 'suspended' }, updatedAt: at },
      overrides: { yr: 'paused' },
    });

    const load = vi.fn(services);
    const built = await boardSnapshot({
      sources: { services: load },
      cache: createCache(),
      ctx,
      live: false,
      overrides: { yr: 'paused' },
    });
    expect(built.data).toEqual({});
    expect(load).not.toHaveBeenCalled();
  });

  it('gives a source one deadline for all of its requests together', async () => {
    const signals: AbortSignal[] = [];
    const steam = async (source: SourceContext) => {
      signals.push(source.signal);
      // A first request that answers in time, then one that hangs until the deadline.
      await new Promise((done) => setTimeout(done, 20));
      return new Promise<never>((_, fail) =>
        source.signal.addEventListener('abort', () =>
          fail(source.signal.reason),
        ),
      );
    };
    const started = performance.now();
    const snapshot = await boardSnapshot({
      sources: sources({ steam }),
      cache: createCache(),
      ctx: { ...ctx, timeoutMs: 40 },
      live: true,
    });
    expect(performance.now() - started).toBeLessThan(500);
    expect(signals[0].aborted).toBe(true);
    expect(snapshot.data.steam).toBeNull();
    expect(snapshot.data.github).toEqual({ lastPushAt: at, updatedAt: at });
  });
});
