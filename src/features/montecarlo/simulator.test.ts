import { describe, expect, it } from 'vitest';
import fixture from '../../lib/__fixtures__/body-armour-fixture.json';
import type { BaseItem, ModDef } from '../../lib/data/types';
import { createItemFromBase } from '../../lib/engine/currency';
import { buildFamiliesForBase } from '../../lib/engine/tiers';
import {
  compileSimulationContext,
  createAccumulator,
  runMonteCarloBatch,
  runMonteCarloSync,
  type MonteCarloConfig,
} from './simulator';

describe('Monte Carlo simulator engine', () => {
  const base = fixture.base as BaseItem;
  const mods = fixture.mods as Record<string, ModDef>;
  const corruptedMods = fixture.corruptedMods as Record<string, ModDef>;
  const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
  const families = buildFamiliesForBase(mods, base);
  const lifeFamily = families.find((f) => f.side === 'prefix')!;
  const resFamily = families.find((f) => f.side === 'suffix')!;

  it('produces deterministic results for identical seeds and tracks success rate, orb costs, and tier distribution', () => {
    const config: MonteCarloConfig = {
      runs: 1000,
      strategy: 'chaos',
      orbTier: 'base',
      maxStepsPerRun: 35,
      goals: [
        {
          familyKey: lifeFamily.key,
          family: lifeFamily.family,
          side: lifeFamily.side,
          maxTier: 1,
        },
      ],
      seed: 424242,
    };

    const a = runMonteCarloSync({ item, base, mods, corruptedMods, weightMode: 'estimated' }, config);
    const b = runMonteCarloSync({ item, base, mods, corruptedMods, weightMode: 'estimated' }, config);

    expect(a).toEqual(b);
    expect(a.completedRuns).toBe(1000);
    expect(a.totalRuns).toBe(1000);
    expect(a.successRate).toBeGreaterThan(0);
    expect(a.successRate).toBeLessThanOrEqual(1);
    expect(a.meanAttempts).not.toBeNull();
    expect(a.avgOrbCost.alchemy).toBeGreaterThan(0);
    expect(a.tierDistribution.totalMatches).toBeGreaterThan(0);
    expect(a.tierDistribution.t1).toBeGreaterThanOrEqual(a.successes);
    expect(a.cumulativeMilestones).toHaveLength(3);
  });

  it('supports multi-target goals, batched chunk execution, and matches sync result exactly', () => {
    const config: MonteCarloConfig = {
      runs: 1000,
      strategy: 'exalt-annul',
      orbTier: 'greater',
      maxStepsPerRun: 30,
      goals: [
        { familyKey: lifeFamily.key, family: lifeFamily.family, side: lifeFamily.side, maxTier: 2 },
        { familyKey: resFamily.key, family: resFamily.family, side: resFamily.side, maxTier: null },
      ],
      seed: 98765,
    };

    const syncRes = runMonteCarloSync({ item, base, mods, corruptedMods, weightMode: 'estimated' }, config);

    const compiled = compileSimulationContext({ item, base, mods, corruptedMods, weightMode: 'estimated' }, config);
    const acc = createAccumulator(config);
    let batchedRes = syncRes;
    while (acc.completedRuns < acc.totalRuns) {
      batchedRes = runMonteCarloBatch(compiled, mods, acc, 250);
    }

    expect(batchedRes).toEqual(syncRes);
    expect(batchedRes.avgOrbCost.exalted_greater ?? 0).toBeGreaterThanOrEqual(0);
  });

  it('measures non-zero brick risk on Vaal corruption gamble strategy', () => {
    const config: MonteCarloConfig = {
      runs: 1000,
      strategy: 'vaal-gamble',
      orbTier: 'base',
      maxStepsPerRun: 25,
      goals: [
        { familyKey: lifeFamily.key, family: lifeFamily.family, side: lifeFamily.side, maxTier: 1 },
      ],
      seed: 1337,
    };

    const res = runMonteCarloSync({ item, base, mods, corruptedMods, weightMode: 'estimated' }, config);
    expect(res.avgOrbCost.vaal).toBeGreaterThan(0);
    expect(res.brickRate).toBeGreaterThan(0);
    expect(res.brickRate).toBeLessThanOrEqual(1);
  });

  it('supports alt-regal strategy and handles 10,000 runs rapidly', () => {
    const config: MonteCarloConfig = {
      runs: 10000,
      strategy: 'alt-regal',
      orbTier: 'base',
      maxStepsPerRun: 20,
      goals: [
        { familyKey: lifeFamily.key, family: lifeFamily.family, side: lifeFamily.side, maxTier: null },
      ],
      seed: 777,
    };
    const t0 = Date.now();
    const res = runMonteCarloSync({ item, base, mods, corruptedMods, weightMode: 'estimated' }, config);
    const elapsedMs = Date.now() - t0;

    expect(res.completedRuns).toBe(10000);
    expect(res.avgOrbCost.transmutation).toBeGreaterThan(0);
    expect(elapsedMs).toBeLessThan(3000);
  });
});
