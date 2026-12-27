import type { ModDef, WeightMode } from '../data/types';

/**
 * Transparent community weight heuristic for PoE 2.
 *
 * RePoE exports spawn_weights as 1 (eligible) or 0 (ineligible) because GGG keeps
 * exact spawn weights server-side. If a future RePoE patch includes real weights > 1,
 * this module automatically honors them directly.
 */
const FAMILY_BASE_WEIGHT: Array<{ test: RegExp; weight: number }> = [
  { test: /Spirit|AdditionalArrows|AllSkills|GemLevel|SpellSkills|MeleeSkills/i, weight: 250 },
  { test: /MovementVelocity|AttackSpeed|CastSpeed/i, weight: 500 },
  { test: /Critical|ChaosResistance|Hybrid/i, weight: 600 },
  { test: /Added.*Damage|PhysicalDamagePercent/i, weight: 700 },
  { test: /IncreasedLife|IncreasedMana|ElementalResistance|FireResistance|ColdResistance|LightningResistance/i, weight: 1000 },
  { test: /LocalIncreased|Strength|Dexterity|Intelligence|Accuracy|LifeRegen/i, weight: 900 },
];

export function getCommunityBaseWeight(mod: ModDef): number {
  for (const entry of FAMILY_BASE_WEIGHT) {
    if (entry.test.test(mod.family) || mod.groups.some((g) => entry.test.test(g))) {
      return entry.weight;
    }
  }
  return 800;
}

/**
 * Higher-tier mods (tierNumber = 1 is best) are moderately rarer than mid/low tiers.
 */
export function getTierRarityMultiplier(tierNumber: number, totalTiers: number): number {
  if (totalTiers <= 1) return 1;
  // T1 gets ~0.35x, lowest tier gets 1.0x smoothly.
  const norm = (tierNumber - 1) / (totalTiers - 1); // 0 at T1, 1 at lowest
  return Number((0.35 + norm * 0.65).toFixed(3));
}

export function computeEffectiveWeight(
  mod: ModDef,
  rawWeight: number,
  mode: WeightMode,
  tierNumber: number,
  totalTiers: number,
): number {
  if (rawWeight <= 0) return 0;
  if (mode === 'uniform') return 1;
  // If upstream RePoE ever provides genuine non-binary weights (> 1), respect them directly.
  if (rawWeight > 1) return rawWeight;
  return Math.round(getCommunityBaseWeight(mod) * getTierRarityMultiplier(tierNumber, totalTiers));
}
