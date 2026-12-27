import type {
  AffixSide,
  BaseItem,
  CurrencyKey,
  Item,
  ModDef,
  OmenKey,
  WeightMode,
} from '../../lib/data/types';
import { CURRENCY_MIN_MOD_LEVEL } from '../../lib/engine/currency-rules';
import { computeModPool } from '../../lib/engine/pool';
import { nextFloat, nextInt, type RngState } from '../../lib/engine/rng';
import { buildTierLookup, getItemTagSet, modRawSpawnWeight } from '../../lib/engine/tiers';

export type MonteCarloStrategy = 'chaos' | 'exalt-annul' | 'alt-regal' | 'vaal-gamble';
export type MonteCarloOrbTier = 'base' | 'greater' | 'perfect';
export type MonteCarloRunsCount = 1000 | 5000 | 10000;

export interface MonteCarloGoal {
  familyKey: string;
  family: string;
  side: AffixSide;
  /** Maximum acceptable tier (1 = T1 only, 2 = T1..T2, null = any tier). */
  maxTier: number | null;
}

export interface MonteCarloConfig {
  runs: MonteCarloRunsCount;
  strategy: MonteCarloStrategy;
  orbTier: MonteCarloOrbTier;
  maxStepsPerRun: number;
  goals: MonteCarloGoal[];
  seed?: number;
}

export interface MonteCarloInput {
  item: Item;
  base: BaseItem;
  mods: Record<string, ModDef>;
  corruptedMods?: Record<string, ModDef>;
  activeOmens?: OmenKey[];
  weightMode?: WeightMode;
}

export interface TierDistribution {
  t1: number;
  t2: number;
  t3: number;
  t4Plus: number;
  totalMatches: number;
}

export interface CumulativeMilestone {
  pct: number;
  orbs: number;
}

export interface MonteCarloAccumulator {
  completedRuns: number;
  totalRuns: number;
  successes: number;
  brickCount: number;
  totalOrbsSpent: number;
  totalOrbsOnSuccess: number;
  orbTotals: Partial<Record<CurrencyKey, number>>;
  tierCounts: { t1: number; t2: number; t3: number; t4Plus: number };
  rngState: RngState;
}

export interface MonteCarloResult {
  completedRuns: number;
  totalRuns: number;
  successes: number;
  successRate: number;
  brickCount: number;
  brickRate: number;
  meanAttempts: number | null;
  meanOrbsPerRun: number;
  avgOrbCost: Partial<Record<CurrencyKey, number>>;
  tierDistribution: TierDistribution;
  cumulativeMilestones: CumulativeMilestone[];
}

interface CompiledMod {
  id: string;
  side: AffixSide;
  familyKey: string;
  tier: number;
  reqLevel: number;
  groups: string[];
  weight: number;
}

interface SimMod {
  id: string;
  side: AffixSide;
  familyKey: string;
  tier: number;
  reqLevel: number;
  groups: string[];
  fractured: boolean;
  favorite: boolean;
}

export interface CompiledSimulationContext {
  baseItem: Item;
  prefixPool: CompiledMod[];
  suffixPool: CompiledMod[];
  prefixTotalW: number;
  suffixTotalW: number;
  hasCorruptedImplicits: boolean;
  activeOmens: OmenKey[];
  config: MonteCarloConfig;
  goalMap: Map<string, MonteCarloGoal>;
  tierLookup: Map<string, { tier: number; familyKey: string }>;
  orbKeys: {
    transmute: CurrencyKey;
    augment: CurrencyKey;
    regal: CurrencyKey;
    exalted: CurrencyKey;
    chaos: CurrencyKey;
  };
}

function resolveTieredOrb(
  baseKey: 'transmutation' | 'augmentation' | 'regal' | 'exalted' | 'chaos',
  tier: MonteCarloOrbTier,
): CurrencyKey {
  if (tier === 'greater') return `${baseKey}_greater` as CurrencyKey;
  if (tier === 'perfect') return `${baseKey}_perfect` as CurrencyKey;
  return baseKey;
}

/**
 * Compiles eligible pools once using the official `computeModPool` and `buildTierLookup`
 * from `src/lib/engine/*` (read-only) so 10,000 Monte Carlo runs finish in <250 ms.
 */
export function compileSimulationContext(
  input: MonteCarloInput,
  config: MonteCarloConfig,
): CompiledSimulationContext {
  const { item, base, mods, corruptedMods, activeOmens = [], weightMode = 'estimated' } = input;
  const orbKeys = {
    transmute: resolveTieredOrb('transmutation', config.orbTier),
    augment: resolveTieredOrb('augmentation', config.orbTier),
    regal: resolveTieredOrb('regal', config.orbTier),
    exalted: resolveTieredOrb('exalted', config.orbTier),
    chaos: resolveTieredOrb('chaos', config.orbTier),
  };

  const minModLevel = CURRENCY_MIN_MOD_LEVEL[orbKeys.chaos] ?? 0;

  // Compute full eligible pool on an empty normal template of this exact base & ilvl
  const blankTemplate: Item = {
    ...item,
    rarity: 'rare',
    corrupted: false,
    mirrored: false,
    prefixes: [],
    suffixes: [],
  };

  const pool = computeModPool(blankTemplate, base, mods, {
    minModLevel,
    weightMode,
    capMode: 'rare',
  });

  const rawTierLookup = buildTierLookup(mods);
  const tierLookup = new Map<string, { tier: number; familyKey: string }>();
  for (const [id, info] of rawTierLookup) {
    const def = mods[id];
    const fk = def ? `${def.side}:${def.family}` : `prefix:${id}`;
    tierLookup.set(id, { tier: info.tier, familyKey: fk });
  }

  const prefixPool: CompiledMod[] = [];
  const suffixPool: CompiledMod[] = [];
  let prefixTotalW = 0;
  let suffixTotalW = 0;

  for (const c of pool.candidates) {
    const compiled: CompiledMod = {
      id: c.mod.id,
      side: c.side,
      familyKey: `${c.side}:${c.mod.family}`,
      tier: c.tier,
      reqLevel: c.mod.reqLevel,
      groups: c.mod.groups,
      weight: c.weight,
    };
    if (c.side === 'prefix') {
      prefixPool.push(compiled);
      prefixTotalW += c.weight;
    } else {
      suffixPool.push(compiled);
      suffixTotalW += c.weight;
    }
  }

  const baseTags = getItemTagSet(base);
  const hasCorruptedImplicits = Object.values(corruptedMods ?? {}).some(
    (m) => modRawSpawnWeight(m, baseTags) > 0,
  );

  const goalMap = new Map<string, MonteCarloGoal>();
  for (const g of config.goals) {
    goalMap.set(g.familyKey, g);
  }

  return {
    baseItem: item,
    prefixPool,
    suffixPool,
    prefixTotalW,
    suffixTotalW,
    hasCorruptedImplicits,
    activeOmens,
    config,
    goalMap,
    tierLookup,
    orbKeys,
  };
}

export function createAccumulator(config: MonteCarloConfig): MonteCarloAccumulator {
  return {
    completedRuns: 0,
    totalRuns: config.runs,
    successes: 0,
    brickCount: 0,
    totalOrbsSpent: 0,
    totalOrbsOnSuccess: 0,
    orbTotals: {},
    tierCounts: { t1: 0, t2: 0, t3: 0, t4Plus: 0 },
    rngState: (config.seed ?? 0x9e3779b9) >>> 0,
  };
}

function addSpent(map: Partial<Record<CurrencyKey, number>>, key: CurrencyKey, n = 1) {
  map[key] = (map[key] ?? 0) + n;
}

function extractInitialMods(
  item: Item,
  mods: Record<string, ModDef>,
  tierLookup: Map<string, { tier: number; familyKey: string }>,
): { prefixes: SimMod[]; suffixes: SimMod[] } {
  const mapRoll = (r: Item['prefixes'][number], side: AffixSide): SimMod => {
    const def = mods[r.modId];
    const tInfo = tierLookup.get(r.modId);
    return {
      id: r.modId,
      side,
      familyKey: tInfo?.familyKey ?? `${side}:${r.modId}`,
      tier: tInfo?.tier ?? 99,
      reqLevel: def?.reqLevel ?? 1,
      groups: def?.groups ?? [],
      fractured: Boolean(r.fractured),
      favorite: Boolean(r.favorite),
    };
  };
  return {
    prefixes: item.prefixes.map((r) => mapRoll(r, 'prefix')),
    suffixes: item.suffixes.map((r) => mapRoll(r, 'suffix')),
  };
}

function matchesGoal(mod: SimMod, goal: MonteCarloGoal): boolean {
  if (mod.familyKey !== goal.familyKey) return false;
  if (goal.maxTier === null) return true;
  return mod.tier <= goal.maxTier;
}

function matchesAllGoals(
  prefixes: SimMod[],
  suffixes: SimMod[],
  goals: MonteCarloGoal[],
): boolean {
  if (goals.length === 0) return false;
  for (const g of goals) {
    const list = g.side === 'prefix' ? prefixes : suffixes;
    if (!list.some((m) => matchesGoal(m, g))) return false;
  }
  return true;
}

function recordTierSample(
  mod: CompiledMod,
  goalMap: Map<string, MonteCarloGoal>,
  tierCounts: MonteCarloAccumulator['tierCounts'],
) {
  if (!goalMap.has(mod.familyKey)) return;
  if (mod.tier === 1) tierCounts.t1 += 1;
  else if (mod.tier === 2) tierCounts.t2 += 1;
  else if (mod.tier === 3) tierCounts.t3 += 1;
  else tierCounts.t4Plus += 1;
}

function pickEligibleMod(
  rng: RngState,
  prefixes: SimMod[],
  suffixes: SimMod[],
  pLimit: number,
  sLimit: number,
  compiled: CompiledSimulationContext,
  forcedSide?: AffixSide,
): { mod: CompiledMod | null; rng: RngState } {
  const canP = (!forcedSide || forcedSide === 'prefix') && prefixes.length < pLimit && compiled.prefixPool.length > 0;
  const canS = (!forcedSide || forcedSide === 'suffix') && suffixes.length < sLimit && compiled.suffixPool.length > 0;
  if (!canP && !canS) return { mod: null, rng };

  const blocked = new Set<string>();
  for (const m of prefixes) for (const g of m.groups) blocked.add(g);
  for (const m of suffixes) for (const g of m.groups) blocked.add(g);

  // Fast rejection sampling first (succeeds in 1-2 tries >95% of the time)
  let cur = rng;
  const totalW = (canP ? compiled.prefixTotalW : 0) + (canS ? compiled.suffixTotalW : 0);
  if (totalW <= 0) return { mod: null, rng };

  for (let attempt = 0; attempt < 8; attempt++) {
    const f = nextFloat(cur);
    cur = f.state;
    let target = f.value * totalW;
    let picked: CompiledMod | null = null;

    if (canP && target < compiled.prefixTotalW) {
      for (let i = 0; i < compiled.prefixPool.length; i++) {
        target -= compiled.prefixPool[i].weight;
        if (target <= 0) {
          picked = compiled.prefixPool[i];
          break;
        }
      }
      if (!picked) picked = compiled.prefixPool[compiled.prefixPool.length - 1];
    } else if (canS) {
      if (canP) target -= compiled.prefixTotalW;
      for (let i = 0; i < compiled.suffixPool.length; i++) {
        target -= compiled.suffixPool[i].weight;
        if (target <= 0) {
          picked = compiled.suffixPool[i];
          break;
        }
      }
      if (!picked) picked = compiled.suffixPool[compiled.suffixPool.length - 1];
    }

    if (picked && !picked.groups.some((g) => blocked.has(g))) {
      return { mod: picked, rng: cur };
    }
  }

  // Exact filtered fallback if rejection hit blocked groups
  const eligible: CompiledMod[] = [];
  let sumW = 0;
  if (canP) {
    for (const m of compiled.prefixPool) {
      if (!m.groups.some((g) => blocked.has(g))) {
        eligible.push(m);
        sumW += m.weight;
      }
    }
  }
  if (canS) {
    for (const m of compiled.suffixPool) {
      if (!m.groups.some((g) => blocked.has(g))) {
        eligible.push(m);
        sumW += m.weight;
      }
    }
  }
  if (eligible.length === 0 || sumW <= 0) return { mod: null, rng: cur };
  const f = nextFloat(cur);
  cur = f.state;
  let rem = f.value * sumW;
  for (const m of eligible) {
    rem -= m.weight;
    if (rem <= 0) return { mod: m, rng: cur };
  }
  return { mod: eligible[eligible.length - 1], rng: cur };
}

function removeOneMod(
  rng: RngState,
  prefixes: SimMod[],
  suffixes: SimMod[],
  omens: OmenKey[],
  mode: 'chaos' | 'annul',
): { removed: SimMod | null; rng: RngState } {
  const candidates: Array<{ mod: SimMod; side: AffixSide; index: number }> = [];
  const onlyPrefix =
    (mode === 'chaos' && omens.includes('sinistral_erasure')) ||
    (mode === 'annul' && omens.includes('sinistral_annulment'));
  const onlySuffix =
    (mode === 'chaos' && omens.includes('dextral_erasure')) ||
    (mode === 'annul' && omens.includes('dextral_annulment'));

  if (!onlySuffix) {
    prefixes.forEach((m, i) => {
      if (!m.fractured) candidates.push({ mod: m, side: 'prefix', index: i });
    });
  }
  if (!onlyPrefix) {
    suffixes.forEach((m, i) => {
      if (!m.fractured) candidates.push({ mod: m, side: 'suffix', index: i });
    });
  }
  if (candidates.length === 0) return { removed: null, rng };

  let pool = candidates;
  if (mode === 'chaos' && omens.includes('whittling')) {
    const minLvl = Math.min(...candidates.map((c) => c.mod.reqLevel));
    pool = candidates.filter((c) => c.mod.reqLevel === minLvl);
  }

  const pick = nextInt(rng, 0, pool.length - 1);
  const chosen = pool[pick.value];
  if (chosen.side === 'prefix') prefixes.splice(chosen.index, 1);
  else suffixes.splice(chosen.index, 1);
  return { removed: chosen.mod, rng: pick.state };
}

/**
 * Executes a batch of Monte Carlo runs, mutating the accumulator cleanly so callers
 * (Web Worker or rAF loop) can stream progress without freezing the main thread.
 */
export function runMonteCarloBatch(
  compiled: CompiledSimulationContext,
  mods: Record<string, ModDef>,
  acc: MonteCarloAccumulator,
  batchSize: number,
): MonteCarloResult {
  const { config, baseItem, activeOmens, goalMap, orbKeys } = compiled;
  const pLimit = baseItem.affixLimits.prefix;
  const sLimit = baseItem.affixLimits.suffix;
  const maxSteps = Math.max(1, Math.min(200, config.maxStepsPerRun));
  const initialTemplate = extractInitialMods(baseItem, mods, compiled.tierLookup);

  const targetRuns = Math.min(acc.totalRuns, acc.completedRuns + batchSize);
  let rng = acc.rngState;

  const pushCompiled = (prefixes: SimMod[], suffixes: SimMod[], m: CompiledMod) => {
    const sim: SimMod = {
      id: m.id,
      side: m.side,
      familyKey: m.familyKey,
      tier: m.tier,
      reqLevel: m.reqLevel,
      groups: m.groups,
      fractured: false,
      favorite: false,
    };
    if (m.side === 'prefix') prefixes.push(sim);
    else suffixes.push(sim);
    recordTierSample(m, goalMap, acc.tierCounts);
  };

  for (let runIdx = acc.completedRuns; runIdx < targetRuns; runIdx++) {
    const prefixes: SimMod[] = initialTemplate.prefixes.map((m) => ({ ...m }));
    const suffixes: SimMod[] = initialTemplate.suffixes.map((m) => ({ ...m }));
    let rarity = baseItem.rarity;
    let orbsThisRun = 0;
    let hit = false;
    let bricked = false;

    const addOrb = (key: CurrencyKey) => {
      orbsThisRun += 1;
      acc.totalOrbsSpent += 1;
      addSpent(acc.orbTotals, key, 1);
    };

    if (config.strategy === 'alt-regal') {
      // Reset to clean base preserving fractured mod if any
      const fracP = prefixes.filter((m) => m.fractured);
      const fracS = suffixes.filter((m) => m.fractured);
      prefixes.length = 0;
      suffixes.length = 0;
      prefixes.push(...fracP);
      suffixes.push(...fracS);
      rarity = fracP.length + fracS.length > 0 ? 'rare' : 'normal';

      while (orbsThisRun < maxSteps) {
        if (rarity === 'normal') {
          rarity = 'magic';
          addOrb(orbKeys.transmute);
          const pick = pickEligibleMod(rng, prefixes, suffixes, 1, 1, compiled);
          rng = pick.rng;
          if (pick.mod) pushCompiled(prefixes, suffixes, pick.mod);
        } else if (rarity === 'magic' && prefixes.length + suffixes.length < 2) {
          addOrb(orbKeys.augment);
          const pick = pickEligibleMod(rng, prefixes, suffixes, 1, 1, compiled);
          rng = pick.rng;
          if (pick.mod) pushCompiled(prefixes, suffixes, pick.mod);
        } else if (rarity === 'magic') {
          rarity = 'rare';
          addOrb(orbKeys.regal);
          const pick = pickEligibleMod(rng, prefixes, suffixes, pLimit, sLimit, compiled);
          rng = pick.rng;
          if (pick.mod) pushCompiled(prefixes, suffixes, pick.mod);
        } else if (prefixes.length + suffixes.length < pLimit + sLimit) {
          addOrb(orbKeys.exalted);
          const side = activeOmens.includes('sinistral_exaltation')
            ? 'prefix'
            : activeOmens.includes('dextral_exaltation')
            ? 'suffix'
            : undefined;
          const pick = pickEligibleMod(rng, prefixes, suffixes, pLimit, sLimit, compiled, side);
          rng = pick.rng;
          if (pick.mod) pushCompiled(prefixes, suffixes, pick.mod);
          else break;
        } else {
          // Full rare didn't hit: Chaos cycle
          addOrb(orbKeys.chaos);
          const rem = removeOneMod(rng, prefixes, suffixes, activeOmens, 'chaos');
          rng = rem.rng;
          if (!rem.removed) break;
          if (rem.removed.favorite || (goalMap.has(rem.removed.familyKey) && matchesGoal(rem.removed, goalMap.get(rem.removed.familyKey)!))) {
            bricked = true;
          }
          const pick = pickEligibleMod(rng, prefixes, suffixes, pLimit, sLimit, compiled);
          rng = pick.rng;
          if (pick.mod) pushCompiled(prefixes, suffixes, pick.mod);
        }

        if (matchesAllGoals(prefixes, suffixes, config.goals)) {
          hit = true;
          break;
        }
      }
    } else if (config.strategy === 'exalt-annul') {
      if (rarity !== 'rare') {
        rarity = 'rare';
        prefixes.splice(0, prefixes.length, ...prefixes.filter((m) => m.fractured));
        suffixes.splice(0, suffixes.length, ...suffixes.filter((m) => m.fractured));
        addOrb('alchemy');
        for (let i = 0; i < 4; i++) {
          const pick = pickEligibleMod(rng, prefixes, suffixes, pLimit, sLimit, compiled);
          rng = pick.rng;
          if (pick.mod) pushCompiled(prefixes, suffixes, pick.mod);
        }
        if (matchesAllGoals(prefixes, suffixes, config.goals)) hit = true;
      }

      while (!hit && orbsThisRun < maxSteps) {
        const openSlots = pLimit - prefixes.length + (sLimit - suffixes.length);
        if (openSlots > 0) {
          addOrb(orbKeys.exalted);
          const side = activeOmens.includes('sinistral_exaltation')
            ? 'prefix'
            : activeOmens.includes('dextral_exaltation')
            ? 'suffix'
            : undefined;
          const count = activeOmens.includes('greater_exaltation') ? 2 : 1;
          let addedAny = false;
          for (let k = 0; k < count; k++) {
            const pick = pickEligibleMod(rng, prefixes, suffixes, pLimit, sLimit, compiled, side);
            rng = pick.rng;
            if (pick.mod) {
              pushCompiled(prefixes, suffixes, pick.mod);
              addedAny = true;
            }
          }
          if (!addedAny) {
            // Forced side is full: annul to make room
            addOrb('annulment');
            const rem = removeOneMod(rng, prefixes, suffixes, activeOmens, 'annul');
            rng = rem.rng;
            if (!rem.removed) break;
            if (rem.removed.favorite || (goalMap.has(rem.removed.familyKey) && matchesGoal(rem.removed, goalMap.get(rem.removed.familyKey)!))) {
              bricked = true;
            }
          }
        } else {
          addOrb('annulment');
          const rem = removeOneMod(rng, prefixes, suffixes, activeOmens, 'annul');
          rng = rem.rng;
          if (!rem.removed) break;
          if (rem.removed.favorite || (goalMap.has(rem.removed.familyKey) && matchesGoal(rem.removed, goalMap.get(rem.removed.familyKey)!))) {
            bricked = true;
          }
        }

        if (matchesAllGoals(prefixes, suffixes, config.goals)) {
          hit = true;
          break;
        }
      }
    } else {
      // 'chaos' or 'vaal-gamble'
      if (rarity !== 'rare' || prefixes.length + suffixes.length === 0) {
        rarity = 'rare';
        prefixes.splice(0, prefixes.length, ...prefixes.filter((m) => m.fractured));
        suffixes.splice(0, suffixes.length, ...suffixes.filter((m) => m.fractured));
        addOrb('alchemy');
        for (let i = 0; i < 4; i++) {
          const pick = pickEligibleMod(rng, prefixes, suffixes, pLimit, sLimit, compiled);
          rng = pick.rng;
          if (pick.mod) pushCompiled(prefixes, suffixes, pick.mod);
        }
        if (matchesAllGoals(prefixes, suffixes, config.goals)) hit = true;
      }

      const loopLimit = config.strategy === 'vaal-gamble' ? Math.max(1, maxSteps - 1) : maxSteps;
      while (!hit && orbsThisRun < loopLimit) {
        addOrb(orbKeys.chaos);
        const rem = removeOneMod(rng, prefixes, suffixes, activeOmens, 'chaos');
        rng = rem.rng;
        if (!rem.removed) break;
        if (rem.removed.favorite || (goalMap.has(rem.removed.familyKey) && matchesGoal(rem.removed, goalMap.get(rem.removed.familyKey)!))) {
          bricked = true;
        }
        const pick = pickEligibleMod(rng, prefixes, suffixes, pLimit, sLimit, compiled);
        rng = pick.rng;
        if (pick.mod) pushCompiled(prefixes, suffixes, pick.mod);

        if (matchesAllGoals(prefixes, suffixes, config.goals)) {
          hit = true;
          break;
        }
      }

      if (config.strategy === 'vaal-gamble') {
        // Terminal Vaal Orb finish
        addOrb('vaal');
        const outcomes: Array<'nothing' | 'implicit' | 'reroll'> = [];
        if (!activeOmens.includes('corruption')) outcomes.push('nothing');
        if (compiled.hasCorruptedImplicits) outcomes.push('implicit');
        const removableCount =
          prefixes.filter((m) => !m.fractured).length + suffixes.filter((m) => !m.fractured).length;
        if (removableCount > 0) outcomes.push('reroll');
        if (outcomes.length === 0) outcomes.push('nothing');

        const oPick = nextInt(rng, 0, outcomes.length - 1);
        rng = oPick.state;
        if (outcomes[oPick.value] === 'reroll') {
          const swaps = nextInt(rng, 1, Math.min(3, removableCount));
          rng = swaps.state;
          for (let s = 0; s < swaps.value; s++) {
            const rem = removeOneMod(rng, prefixes, suffixes, [], 'chaos');
            rng = rem.rng;
            if (!rem.removed) break;
            const pick = pickEligibleMod(rng, prefixes, suffixes, pLimit, sLimit, compiled);
            rng = pick.rng;
            if (pick.mod) pushCompiled(prefixes, suffixes, pick.mod);
          }
          const stillHits = matchesAllGoals(prefixes, suffixes, config.goals);
          if (hit && !stillHits) {
            bricked = true;
            hit = false;
          } else if (stillHits) {
            hit = true;
          }
        }
      }
    }

    if (hit) {
      acc.successes += 1;
      acc.totalOrbsOnSuccess += orbsThisRun;
    } else if (bricked || config.strategy === 'vaal-gamble') {
      acc.brickCount += 1;
    }
  }

  acc.completedRuns = targetRuns;
  acc.rngState = rng;
  return summarizeAccumulator(acc);
}

export function summarizeAccumulator(acc: MonteCarloAccumulator): MonteCarloResult {
  const denom = Math.max(1, acc.completedRuns);
  const successRate = acc.successes / denom;
  const brickRate = acc.brickCount / denom;
  const meanOrbsPerRun = acc.totalOrbsSpent / denom;
  const meanAttempts =
    acc.successes > 0 ? Number((acc.totalOrbsSpent / acc.successes).toFixed(1)) : null;

  const avgOrbCost: Partial<Record<CurrencyKey, number>> = {};
  const costDivisor = acc.successes > 0 ? acc.successes : denom;
  for (const [k, v] of Object.entries(acc.orbTotals)) {
    if (v && v > 0) {
      avgOrbCost[k as CurrencyKey] = Number((v / costDivisor).toFixed(2));
    }
  }

  const totalMatches =
    acc.tierCounts.t1 + acc.tierCounts.t2 + acc.tierCounts.t3 + acc.tierCounts.t4Plus;

  const cumulativeMilestones: CumulativeMilestone[] = [];
  if (acc.successes > 0 && acc.totalOrbsSpent > 0) {
    const pPerOrb = Math.min(0.9999, acc.successes / acc.totalOrbsSpent);
    for (const pct of [50, 75, 90]) {
      const orbs = Math.max(1, Math.ceil(Math.log(1 - pct / 100) / Math.log(1 - pPerOrb)));
      cumulativeMilestones.push({ pct, orbs });
    }
  }

  return {
    completedRuns: acc.completedRuns,
    totalRuns: acc.totalRuns,
    successes: acc.successes,
    successRate,
    brickCount: acc.brickCount,
    brickRate,
    meanAttempts,
    meanOrbsPerRun: Number(meanOrbsPerRun.toFixed(1)),
    avgOrbCost,
    tierDistribution: {
      ...acc.tierCounts,
      totalMatches,
    },
    cumulativeMilestones,
  };
}

/**
 * Synchronous helper for unit tests and small deterministic runs.
 */
export function runMonteCarloSync(
  input: MonteCarloInput,
  config: MonteCarloConfig,
): MonteCarloResult {
  const compiled = compileSimulationContext(input, config);
  const acc = createAccumulator(config);
  return runMonteCarloBatch(compiled, input.mods, acc, config.runs);
}
