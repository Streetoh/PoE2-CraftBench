#!/usr/bin/env node
/**
 * Fetches live Path of Exile 2 community economy prices from poe.ninja (PoE 2 Exchange API),
 * normalizes values in Exalted Orbs and Divine Orbs, maps them to PoE2 Craft Bench internal IDs
 * using local RePoE manifest/phase2 metadata, and writes public/data/prices.json.
 *
 * Fault-tolerant by design: if the remote API fails, times out (> 15s), or returns empty data,
 * any existing valid public/data/prices.json is preserved untouched and the script exits 0
 * with a clean warning so CI/GitHub Pages deploys never break.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const OUTPUT_PATH = path.join(ROOT, 'public', 'data', 'prices.json');
const DATA_DIR = path.join(ROOT, 'public', 'data');
const TIMEOUT_MS = 15_000;

const INDEX_STATE_URL = 'https://poe.ninja/poe2/api/data/index-state';
const OVERVIEW_BASE_URL = 'https://poe.ninja/poe2/api/economy/exchange/current/overview';
const SOURCE_NAME = 'poe.ninja';
const SOURCE_URL = 'https://poe.ninja/poe2/economy';

const EXCHANGE_CATEGORIES = [
  'Currency',
  'Ritual',
  'Essences',
  'Abyss',
  'Forgemarks',
  'Breach',
  'Runes',
  'SoulCores',
];

const USER_AGENT = 'PoE2CraftBench/1.0 (+https://github.com/)';

function normalizeName(raw) {
  return String(raw ?? '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function roundPrice(val) {
  if (!Number.isFinite(val) || val <= 0) return 0;
  if (val >= 100) return Math.round(val * 10) / 10;
  if (val >= 1) return Math.round(val * 100) / 100;
  if (val >= 0.01) return Math.round(val * 1000) / 1000;
  return Math.round(val * 100000) / 100000;
}

async function fetchJsonWithTimeout(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function findLatestPatchDir() {
  if (!fs.existsSync(DATA_DIR)) return null;
  const entries = fs
    .readdirSync(DATA_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(DATA_DIR, d.name, 'manifest.json')))
    .map((d) => d.name)
    .sort();
  return entries.length > 0 ? path.join(DATA_DIR, entries[entries.length - 1]) : null;
}

/**
 * Builds a normalized English name -> internal Bench ID lookup from local RePoE data:
 * orb:<key>, omen:<key>, essence:<key>, quality:<key>, league:<key>, augment:<id>
 */
function buildNameToInternalIdMap() {
  const map = new Map();
  const patchDir = findLatestPatchDir();
  if (!patchDir) {
    throw new Error('Could not find local RePoE patch directory under public/data/');
  }

  const manifest = JSON.parse(fs.readFileSync(path.join(patchDir, 'manifest.json'), 'utf8'));
  const phase2Path = path.join(patchDir, 'phase2.json');
  const phase2 = fs.existsSync(phase2Path) ? JSON.parse(fs.readFileSync(phase2Path, 'utf8')) : null;

  const register = (nameEn, internalId) => {
    const norm = normalizeName(nameEn);
    if (norm && !map.has(norm)) {
      map.set(norm, internalId);
    }
  };

  for (const c of manifest.currencies ?? []) {
    register(c.name?.en, `orb:${c.key}`);
  }
  for (const o of phase2?.omens ?? []) {
    register(o.name?.en, `omen:${o.key}`);
  }
  for (const e of phase2?.essences ?? []) {
    register(e.name?.en, `essence:${e.key}`);
  }
  for (const q of phase2?.qualityCurrencies ?? []) {
    register(q.name?.en, `quality:${q.key}`);
  }
  for (const l of phase2?.leagueItems ?? []) {
    register(l.name?.en, `league:${l.key}`);
  }
  for (const a of phase2?.augments ?? []) {
    register(a.name?.en, `augment:${a.id}`);
  }

  return map;
}

async function fetchLeaguePrices(leagueName, nameMap) {
  let divineToExalt = 0;
  let primaryUnit = 'divine';
  const items = {};

  for (const category of EXCHANGE_CATEGORIES) {
    const url = `${OVERVIEW_BASE_URL}?league=${encodeURIComponent(leagueName)}&type=${encodeURIComponent(category)}`;
    let payload;
    try {
      payload = await fetchJsonWithTimeout(url);
    } catch (err) {
      console.warn(`[fetch-prices] Skipping ${leagueName}/${category}: ${err.message}`);
      continue;
    }

    if (!payload || !Array.isArray(payload.lines) || !Array.isArray(payload.items)) {
      continue;
    }

    const core = payload.core ?? {};
    if (core.primary === 'exalted' || core.primary === 'divine') {
      primaryUnit = core.primary;
    }
    if (core.primary === 'divine' && typeof core.rates?.exalted === 'number' && core.rates.exalted > 0) {
      divineToExalt = roundPrice(core.rates.exalted);
    } else if (core.primary === 'exalted' && typeof core.rates?.divine === 'number' && core.rates.divine > 0) {
      divineToExalt = roundPrice(1 / core.rates.divine);
    }

    const metaById = new Map();
    for (const it of payload.items) {
      if (it?.id && it?.name) metaById.set(it.id, it.name);
    }
    for (const it of core.items ?? []) {
      if (it?.id && it?.name && !metaById.has(it.id)) metaById.set(it.id, it.name);
    }

    // Fallback divineToExalt calculation from exalted/divine line if rates omitted
    if (divineToExalt <= 0) {
      const exLine = payload.lines.find((l) => l.id === 'exalted');
      const divLine = payload.lines.find((l) => l.id === 'divine');
      if (primaryUnit === 'divine' && exLine?.primaryValue > 0) {
        divineToExalt = roundPrice(1 / exLine.primaryValue);
      } else if (primaryUnit === 'exalted' && divLine?.primaryValue > 0) {
        divineToExalt = roundPrice(divLine.primaryValue);
      }
    }

    for (const line of payload.lines) {
      const name = metaById.get(line.id);
      if (!name) continue;
      const internalId = nameMap.get(normalizeName(name));
      if (!internalId) continue;

      const pv = typeof line.primaryValue === 'number' ? line.primaryValue : 0;
      if (pv <= 0) continue;

      let divine = 0;
      let exalt = 0;
      if (primaryUnit === 'divine') {
        divine = internalId === 'orb:divine' ? 1 : roundPrice(pv);
        exalt =
          internalId === 'orb:exalted'
            ? 1
            : divineToExalt > 0
            ? roundPrice(pv * divineToExalt)
            : 0;
      } else {
        exalt = internalId === 'orb:exalted' ? 1 : roundPrice(pv);
        divine =
          internalId === 'orb:divine'
            ? 1
            : divineToExalt > 0
            ? roundPrice(pv / divineToExalt)
            : 0;
      }

      if (exalt > 0 || divine > 0) {
        items[internalId] = { exalt, divine };
      }
    }
  }

  // Ensure canonical anchor orbs exist when divineToExalt is known
  if (divineToExalt > 0) {
    if (!items['orb:divine']) items['orb:divine'] = { exalt: divineToExalt, divine: 1 };
    if (!items['orb:exalted']) items['orb:exalted'] = { exalt: 1, divine: roundPrice(1 / divineToExalt) };
  }

  return { divineToExalt, items };
}

function hasValidExistingSnapshot() {
  try {
    if (!fs.existsSync(OUTPUT_PATH)) return false;
    const raw = JSON.parse(fs.readFileSync(OUTPUT_PATH, 'utf8'));
    return Boolean(raw && raw.leagues && Object.keys(raw.leagues).length > 0);
  } catch {
    return false;
  }
}

async function main() {
  try {
    const nameMap = buildNameToInternalIdMap();
    const indexState = await fetchJsonWithTimeout(INDEX_STATE_URL);
    const rawLeagues = Array.isArray(indexState?.economyLeagues) ? indexState.economyLeagues : [];

    // Prefer active trade leagues (skip private leagues and legacy Early Access duplicates if empty)
    const candidateLeagues = rawLeagues
      .filter((l) => l && !l.isPrivate && typeof l.name === 'string' && l.name.trim().length > 0)
      .slice(0, 4);

    if (candidateLeagues.length === 0) {
      throw new Error('No active economy leagues returned by poe.ninja index-state');
    }

    const leagues = {};
    let defaultLeague = '';

    for (const lg of candidateLeagues) {
      const data = await fetchLeaguePrices(lg.name, nameMap);
      const count = Object.keys(data.items).length;
      if (count >= 10 && data.divineToExalt > 0) {
        leagues[lg.name] = data;
        if (!defaultLeague || (lg.indexed && !lg.hardcore)) {
          defaultLeague = lg.name;
        }
        console.log(
          `[fetch-prices] ${lg.name}: ${count} mapped items (1 Div = ${data.divineToExalt} Ex)`,
        );
      } else {
        console.warn(`[fetch-prices] Skipping league "${lg.name}" (insufficient price data: ${count} items)`);
      }
    }

    const leagueNames = Object.keys(leagues);
    if (leagueNames.length === 0) {
      throw new Error('Fetched 0 valid leagues from community API');
    }
    if (!defaultLeague || !leagues[defaultLeague]) {
      defaultLeague = leagueNames[0];
    }

    const payload = {
      updatedAt: new Date().toISOString(),
      source: SOURCE_NAME,
      sourceUrl: SOURCE_URL,
      defaultLeague,
      leagues,
    };

    fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
    const tmpPath = `${OUTPUT_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
    fs.renameSync(tmpPath, OUTPUT_PATH);

    console.log(
      `[fetch-prices] Wrote ${OUTPUT_PATH} (${leagueNames.length} leagues, default="${defaultLeague}")`,
    );
  } catch (err) {
    const kept = hasValidExistingSnapshot();
    console.warn(
      `[fetch-prices] Warning: failed to refresh community prices (${err instanceof Error ? err.message : String(err)}). ` +
        (kept ? 'Preserving existing public/data/prices.json.' : 'No previous snapshot available.'),
    );
    // Exit 0 so scheduled GitHub Pages builds never break on transient API errors
    process.exitCode = 0;
  }
}

await main();
