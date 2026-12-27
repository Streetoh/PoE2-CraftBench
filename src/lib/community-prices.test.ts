import { describe, expect, it, vi } from 'vitest';
import {
  COMMUNITY_PRICES_CACHE_KEY,
  fetchCommunityPrices,
  formatCommunityPriceAge,
  isSnapshotStale,
  loadCachedCommunityPrices,
  mergeCommunityAndManualPrices,
  normalizeCommunityPricesSnapshot,
  saveCachedCommunityPrices,
  type CommunityPricesSnapshot,
} from './community-prices';

const rawSamplePayload = {
  updatedAt: '2026-12-27T16:00:00.000Z',
  source: 'poe.ninja',
  sourceUrl: 'https://poe.ninja/poe2/economy',
  defaultLeague: 'Conquerors of Wraeclast',
  leagues: {
    'Conquerors of Wraeclast': {
      divineToExalt: 360,
      items: {
        'orb:divine': { exalt: 360, divine: 1 },
        'orb:exalted': { exalt: 1, divine: 0.0028 },
        'orb:chaos': { exalt: 15, divine: 0.042 },
        'omen:whittling': { exalt: 1800, divine: 5 },
        'bad:zero': { exalt: 0, divine: 0 },
      },
    },
    Standard: {
      divineToExalt: 25,
      items: {
        'orb:divine': { exalt: 25, divine: 1 },
        'orb:chaos': { exalt: 2, divine: 0.08 },
      },
    },
  },
};

describe('Community prices normalization, fetch, cache & manual override priority', () => {
  it('normalizes valid prices.json snapshots and drops invalid/zero entries', () => {
    const snap = normalizeCommunityPricesSnapshot(rawSamplePayload);
    expect(snap).not.toBeNull();
    expect(snap?.source).toBe('poe.ninja');
    expect(snap?.defaultLeague).toBe('Conquerors of Wraeclast');
    expect(snap?.leagues['Conquerors of Wraeclast'].divineToExalt).toBe(360);
    expect(snap?.leagues['Conquerors of Wraeclast'].items['omen:whittling']).toEqual({
      exalt: 1800,
      divine: 5,
    });
    expect(snap?.leagues['Conquerors of Wraeclast'].items['bad:zero']).toBeUndefined();
    expect(normalizeCommunityPricesSnapshot({ leagues: {} })).toBeNull();
  });

  it('fetches prices.json with cache no-store and preserves last valid cache on network failure', async () => {
    const storeMap = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => storeMap.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storeMap.set(k, v);
      },
    };

    const okFetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      expect(String(url)).toMatch(/^\/poe2-bench\/data\/prices\.json\?t=\d+$/);
      expect(init?.cache).toBe('no-store');
      return {
        ok: true,
        status: 200,
        json: async () => rawSamplePayload,
      } as unknown as Response;
    });

    const res = await fetchCommunityPrices('/poe2-bench/', okFetch as unknown as typeof fetch, 1700000000000);
    expect(res.ok).toBe(true);
    if (res.ok) {
      saveCachedCommunityPrices(res.snapshot, fakeStorage);
    }
    expect(storeMap.has(COMMUNITY_PRICES_CACHE_KEY)).toBe(true);

    // Simulate network failure -> returns ok: false without touching cached snapshot
    const failFetch = vi.fn(async () => {
      throw new Error('Network offline');
    });
    const failRes = await fetchCommunityPrices('/poe2-bench/', failFetch as unknown as typeof fetch);
    expect(failRes.ok).toBe(false);

    const stillCached = loadCachedCommunityPrices(fakeStorage);
    expect(stillCached?.defaultLeague).toBe('Conquerors of Wraeclast');
    expect(stillCached?.leagues['Conquerors of Wraeclast'].items['omen:whittling'].divine).toBe(5);
  });

  it('merges community prices with manual overrides, preserves manual edits across refreshes, and resets cleanly', () => {
    const initialSnap = normalizeCommunityPricesSnapshot(rawSamplePayload)!;

    // 1. Pure community prices in Div
    const autoDiv = mergeCommunityAndManualPrices(
      initialSnap,
      'Conquerors of Wraeclast',
      'div',
      {},
      2,
    );
    expect(autoDiv.config.currencyPrices['omen:whittling']).toBe(5);
    expect(autoDiv.config.currencyPrices['orb:chaos']).toBe(0.042);
    expect(autoDiv.config.basePrice).toBe(2);
    expect(autoDiv.manualOverrideKeys.size).toBe(0);

    // 2. Switching to Ex switches community values to Exalt automatically
    const autoEx = mergeCommunityAndManualPrices(
      initialSnap,
      'Conquerors of Wraeclast',
      'ex',
      {},
    );
    expect(autoEx.config.currencyPrices['omen:whittling']).toBe(1800);
    expect(autoEx.config.currencyPrices['orb:chaos']).toBe(15);

    // 3. User manually overrides omen:whittling to 7.5 Div -> refreshed snapshot must NOT overwrite it
    const refreshedSnap: CommunityPricesSnapshot = {
      ...initialSnap,
      updatedAt: '2026-12-27T22:00:00.000Z',
      leagues: {
        ...initialSnap.leagues,
        'Conquerors of Wraeclast': {
          divineToExalt: 380,
          items: {
            ...initialSnap.leagues['Conquerors of Wraeclast'].items,
            'omen:whittling': { exalt: 2280, divine: 6 },
            'orb:chaos': { exalt: 19, divine: 0.05 },
          },
        },
      },
    };
    const manualOverrides = { 'omen:whittling': 7.5 };
    const afterRefresh = mergeCommunityAndManualPrices(
      refreshedSnap,
      'Conquerors of Wraeclast',
      'div',
      manualOverrides,
    );
    expect(afterRefresh.config.currencyPrices['omen:whittling']).toBe(7.5); // manual preserved!
    expect(afterRefresh.config.currencyPrices['orb:chaos']).toBe(0.05); // non-edited updated!
    expect(afterRefresh.manualOverrideKeys.has('omen:whittling')).toBe(true);
    expect(afterRefresh.manualOverrideKeys.has('orb:chaos')).toBe(false);

    // 4. Resetting manual overrides restores downloaded community prices immediately
    const afterReset = mergeCommunityAndManualPrices(
      refreshedSnap,
      'Conquerors of Wraeclast',
      'div',
      {},
    );
    expect(afterReset.config.currencyPrices['omen:whittling']).toBe(6);
    expect(afterReset.manualOverrideKeys.size).toBe(0);
  });

  it('detects stale (>6h) snapshots and formats EN/ES relative ages cleanly', () => {
    const snap = normalizeCommunityPricesSnapshot(rawSamplePayload)!;
    const baseTs = Date.parse(snap.updatedAt);

    expect(isSnapshotStale(snap, baseTs + 2 * 3600_000)).toBe(false);
    expect(isSnapshotStale(snap, baseTs + 7 * 3600_000)).toBe(true);
    expect(isSnapshotStale(null, baseTs)).toBe(true);

    expect(formatCommunityPriceAge(snap.updatedAt, 'en', baseTs + 2 * 3600_000)).toBe('2h ago');
    expect(formatCommunityPriceAge(snap.updatedAt, 'es', baseTs + 2 * 3600_000)).toBe('hace 2 h');
    expect(formatCommunityPriceAge(snap.updatedAt, 'en', baseTs + 15 * 60_000)).toBe('15m ago');
    expect(formatCommunityPriceAge(snap.updatedAt, 'es', baseTs + 15 * 60_000)).toBe('hace 15 min');
  });
});
