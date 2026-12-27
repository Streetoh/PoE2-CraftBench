import type { AdvisorPriceConfig, AdvisorPriceUnit } from './craft-advisor';

export interface CommunityPriceEntry {
  exalt: number;
  divine: number;
}

export interface CommunityLeaguePrices {
  divineToExalt: number;
  items: Record<string, CommunityPriceEntry>;
}

export interface CommunityPricesSnapshot {
  updatedAt: string;
  source: string;
  sourceUrl: string;
  defaultLeague: string;
  leagues: Record<string, CommunityLeaguePrices>;
}

export const COMMUNITY_PRICES_CACHE_KEY = 'poe2bench:community_prices_v1';
export const ADVISOR_LEAGUE_STORAGE_KEY = 'poe2bench:advisor_league_v1';
export const COMMUNITY_PRICES_MAX_AGE_MS = 6 * 60 * 60 * 1000; // 6 hours

export function normalizeCommunityPricesSnapshot(raw: unknown): CommunityPricesSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const updatedAt = typeof obj.updatedAt === 'string' && obj.updatedAt.trim() ? obj.updatedAt : null;
  const source = typeof obj.source === 'string' && obj.source.trim() ? obj.source.trim() : 'community';
  const sourceUrl = typeof obj.sourceUrl === 'string' ? obj.sourceUrl.trim() : '';
  const rawLeagues = obj.leagues;
  if (!updatedAt || !rawLeagues || typeof rawLeagues !== 'object') return null;

  const leagues: Record<string, CommunityLeaguePrices> = {};
  for (const [leagueName, leagueVal] of Object.entries(rawLeagues as Record<string, unknown>)) {
    if (!leagueVal || typeof leagueVal !== 'object') continue;
    const lv = leagueVal as Record<string, unknown>;
    const divineToExalt =
      typeof lv.divineToExalt === 'number' && Number.isFinite(lv.divineToExalt) && lv.divineToExalt > 0
        ? lv.divineToExalt
        : 0;
    const rawItems = lv.items;
    if (!rawItems || typeof rawItems !== 'object') continue;

    const items: Record<string, CommunityPriceEntry> = {};
    for (const [itemId, entryVal] of Object.entries(rawItems as Record<string, unknown>)) {
      if (!entryVal || typeof entryVal !== 'object') continue;
      const ev = entryVal as Record<string, unknown>;
      const exalt =
        typeof ev.exalt === 'number' && Number.isFinite(ev.exalt) && ev.exalt >= 0 ? ev.exalt : 0;
      const divine =
        typeof ev.divine === 'number' && Number.isFinite(ev.divine) && ev.divine >= 0 ? ev.divine : 0;
      if (exalt > 0 || divine > 0) {
        items[itemId] = { exalt, divine };
      }
    }

    if (Object.keys(items).length > 0) {
      leagues[leagueName] = { divineToExalt, items };
    }
  }

  const leagueNames = Object.keys(leagues);
  if (leagueNames.length === 0) return null;

  const defaultLeague =
    typeof obj.defaultLeague === 'string' && leagues[obj.defaultLeague]
      ? obj.defaultLeague
      : leagueNames[0];

  return {
    updatedAt,
    source,
    sourceUrl,
    defaultLeague,
    leagues,
  };
}

export function loadCachedCommunityPrices(
  storage?: Pick<Storage, 'getItem'> | null,
): CommunityPricesSnapshot | null {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    const raw = store?.getItem(COMMUNITY_PRICES_CACHE_KEY);
    if (!raw) return null;
    return normalizeCommunityPricesSnapshot(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveCachedCommunityPrices(
  snapshot: CommunityPricesSnapshot,
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    store?.setItem(COMMUNITY_PRICES_CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota errors
  }
}

export function loadSelectedLeague(
  storage?: Pick<Storage, 'getItem'> | null,
): string | null {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    const val = store?.getItem(ADVISOR_LEAGUE_STORAGE_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export function saveSelectedLeague(
  league: string,
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    store?.setItem(ADVISOR_LEAGUE_STORAGE_KEY, league);
  } catch {
    // ignore storage errors
  }
}

export function isSnapshotStale(
  snapshot: CommunityPricesSnapshot | null,
  nowMs: number = Date.now(),
  maxAgeMs: number = COMMUNITY_PRICES_MAX_AGE_MS,
): boolean {
  if (!snapshot) return true;
  const ts = Date.parse(snapshot.updatedAt);
  if (!Number.isFinite(ts)) return true;
  return nowMs - ts > maxAgeMs;
}

export function resolveActiveLeagueName(
  snapshot: CommunityPricesSnapshot | null,
  preferredLeague: string | null,
): string | null {
  if (!snapshot) return null;
  if (preferredLeague && snapshot.leagues[preferredLeague]) {
    return preferredLeague;
  }
  return snapshot.defaultLeague;
}

/**
 * Fetches `${baseUrl}data/prices.json?t=<timestamp>` with `cache: 'no-store'` (same-origin, zero CORS).
 * On network/parse errors, returns `{ ok: false }` cleanly without throwing or overwriting caller cache.
 */
export async function fetchCommunityPrices(
  baseUrl: string = '/',
  fetchImpl: typeof fetch = fetch,
  nowMs: number = Date.now(),
): Promise<{ ok: true; snapshot: CommunityPricesSnapshot } | { ok: false; error: string }> {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const url = `${normalizedBase}data/prices.json?t=${nowMs}`;
  try {
    const res = await fetchImpl(url, { cache: 'no-store' });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }
    const json = await res.json();
    const snapshot = normalizeCommunityPricesSnapshot(json);
    if (!snapshot) {
      return { ok: false, error: 'Invalid prices.json payload' };
    }
    return { ok: true, snapshot };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export interface MergedAdvisorPricesResult {
  config: AdvisorPriceConfig;
  communityValues: Record<string, number>;
  manualOverrideKeys: Set<string>;
}

/**
 * Merges community league prices (in the selected `unit`: 'div' or 'ex') with user manual edits.
 * Any entry present in `manualOverrides` strictly overrides the community value and is never
 * overwritten when refreshing community prices.
 */
export function mergeCommunityAndManualPrices(
  snapshot: CommunityPricesSnapshot | null,
  leagueName: string | null,
  unit: AdvisorPriceUnit,
  manualOverrides: Record<string, number>,
  basePrice?: number,
): MergedAdvisorPricesResult {
  const communityValues: Record<string, number> = {};
  const resolvedLeague = resolveActiveLeagueName(snapshot, leagueName);
  const leagueData = resolvedLeague && snapshot ? snapshot.leagues[resolvedLeague] : null;

  if (leagueData) {
    for (const [id, entry] of Object.entries(leagueData.items)) {
      const val = unit === 'div' ? entry.divine : entry.exalt;
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
        communityValues[id] = val;
      }
    }
  }

  const merged: Record<string, number> = { ...communityValues };
  const manualOverrideKeys = new Set<string>();

  for (const [id, val] of Object.entries(manualOverrides)) {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      merged[id] = val;
      manualOverrideKeys.add(id);
    }
  }

  return {
    config: {
      unit,
      currencyPrices: merged,
      basePrice:
        typeof basePrice === 'number' && Number.isFinite(basePrice) && basePrice > 0
          ? basePrice
          : undefined,
    },
    communityValues,
    manualOverrideKeys,
  };
}

/**
 * Formats relative snapshot age in EN or ES for the Craft Advisor prices status line.
 */
export function formatCommunityPriceAge(
  updatedAtIso: string,
  lang: 'en' | 'es',
  nowMs: number = Date.now(),
): string {
  const ts = Date.parse(updatedAtIso);
  if (!Number.isFinite(ts)) {
    return lang === 'es' ? 'hace un momento' : 'just now';
  }
  const diffMin = Math.max(0, Math.floor((nowMs - ts) / 60_000));
  if (diffMin < 1) {
    return lang === 'es' ? 'hace un momento' : 'just now';
  }
  if (diffMin < 60) {
    return lang === 'es' ? `hace ${diffMin} min` : `${diffMin}m ago`;
  }
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 48) {
    return lang === 'es' ? `hace ${diffH} h` : `${diffH}h ago`;
  }
  const diffD = Math.floor(diffH / 24);
  return lang === 'es' ? `hace ${diffD} d` : `${diffD}d ago`;
}
