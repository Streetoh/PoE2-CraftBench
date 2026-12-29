import type { AffixSide, CurrencyKey, EssenceMeta, Item, ModDef, ModRoll, OmenKey } from '../data/types';

export interface RemovalTarget {
  roll: ModRoll;
  side: AffixSide;
  index: number;
}

export interface RemovalResolution {
  targets: RemovalTarget[];
  allExplicit: RemovalTarget[];
  removeCount: number;
  isWhittling: boolean;
  isUniqueGuaranteed: boolean;
  restrictedSide: AffixSide | null;
  minReqLevel?: number;
  appliedOmens: OmenKey[];
}

/**
 * Mutually exclusive Omen groups (activating one automatically turns off its counterpart).
 */
export const OMEN_MUTUAL_EXCLUSION_GROUPS: ReadonlyArray<readonly OmenKey[]> = [
  ['sinistral_exaltation', 'dextral_exaltation'],
  ['sinistral_erasure', 'dextral_erasure'],
  ['sinistral_annulment', 'dextral_annulment'],
  ['sinistral_coronation', 'dextral_coronation'],
  ['sinistral_alchemy', 'dextral_alchemy'],
  ['sinistral_crystallisation', 'dextral_crystallisation'],
  ['sinistral_necromancy', 'dextral_necromancy'],
  ['sovereign', 'liege', 'blackblooded'],
];

export function toggleOmenSelection(active: OmenKey[], key: OmenKey): OmenKey[] {
  if (active.includes(key)) {
    return active.filter((k) => k !== key);
  }
  const exclusions = new Set<OmenKey>();
  for (const grp of OMEN_MUTUAL_EXCLUSION_GROUPS) {
    if (grp.includes(key)) {
      for (const other of grp) {
        if (other !== key) exclusions.add(other);
      }
    }
  }
  return [...active.filter((k) => !exclusions.has(k)), key];
}

export function getRestrictedSideFromOmens(
  activeOmens: OmenKey[],
  sinistralKey: OmenKey,
  dextralKey: OmenKey,
): AffixSide | null {
  if (activeOmens.includes(sinistralKey)) return 'prefix';
  if (activeOmens.includes(dextralKey)) return 'suffix';
  return null;
}

function getAllExplicit(item: Item): RemovalTarget[] {
  const out: RemovalTarget[] = [];
  item.prefixes.forEach((roll, index) => out.push({ roll, side: 'prefix', index }));
  item.suffixes.forEach((roll, index) => out.push({ roll, side: 'suffix', index }));
  return out;
}

/**
 * Resolves which explicit non-fractured modifier(s) can be removed by Chaos Orb,
 * respecting Sinistral/Dextral Erasure and Omen of Whittling (lowest mod ilvl,
 * splitting evenly on ties and ALWAYS skipping fractured mods).
 */
export function resolveChaosRemovalTargets(
  item: Item,
  mods: Record<string, ModDef>,
  activeOmens: OmenKey[] = [],
): RemovalResolution {
  const allExplicit = getAllExplicit(item);
  const appliedOmens: OmenKey[] = [];
  let restrictedSide: AffixSide | null = null;

  if (activeOmens.includes('sinistral_erasure')) {
    restrictedSide = 'prefix';
    appliedOmens.push('sinistral_erasure');
  } else if (activeOmens.includes('dextral_erasure')) {
    restrictedSide = 'suffix';
    appliedOmens.push('dextral_erasure');
  }

  let pool = allExplicit.filter((t) => !t.roll.fractured && !t.roll.forgemark);
  if (restrictedSide) {
    pool = pool.filter((t) => t.side === restrictedSide);
  }

  let isWhittling = false;
  let minReqLevel: number | undefined;
  if (activeOmens.includes('whittling') && pool.length > 0) {
    isWhittling = true;
    appliedOmens.push('whittling');
    minReqLevel = Math.min(...pool.map((t) => mods[t.roll.modId]?.reqLevel ?? 0));
    pool = pool.filter((t) => (mods[t.roll.modId]?.reqLevel ?? 0) === minReqLevel);
  }

  return {
    targets: pool,
    allExplicit,
    removeCount: 1,
    isWhittling,
    isUniqueGuaranteed: isWhittling && pool.length === 1,
    restrictedSide,
    minReqLevel,
    appliedOmens,
  };
}

/**
 * Resolves which explicit non-fractured modifier(s) can be removed by Orb of Annulment,
 * respecting Sinistral/Dextral Annulment, Omen of Light (desecrated only), and
 * Greater Annulment (removes 2 mods).
 */
export function resolveAnnulRemovalTargets(
  item: Item,
  activeOmens: OmenKey[] = [],
): RemovalResolution {
  const allExplicit = getAllExplicit(item);
  const appliedOmens: OmenKey[] = [];
  let restrictedSide: AffixSide | null = null;

  if (activeOmens.includes('sinistral_annulment')) {
    restrictedSide = 'prefix';
    appliedOmens.push('sinistral_annulment');
  } else if (activeOmens.includes('dextral_annulment')) {
    restrictedSide = 'suffix';
    appliedOmens.push('dextral_annulment');
  }

  let pool = allExplicit.filter((t) => !t.roll.fractured && !t.roll.forgemark);
  if (restrictedSide) {
    pool = pool.filter((t) => t.side === restrictedSide);
  }
  if (activeOmens.includes('omen_of_light')) {
    appliedOmens.push('omen_of_light');
    pool = pool.filter((t) => Boolean(t.roll.desecrated));
  }

  let removeCount = 1;
  if (activeOmens.includes('greater_annulment')) {
    appliedOmens.push('greater_annulment');
    removeCount = 2;
  }

  return {
    targets: pool,
    allExplicit,
    removeCount: Math.min(removeCount, pool.length),
    isWhittling: false,
    isUniqueGuaranteed: pool.length === 1 && removeCount >= 1,
    restrictedSide,
    appliedOmens,
  };
}

/**
 * Resolves which explicit non-fractured modifier(s) can be removed by Perfect/Corrupted Essences,
 * respecting Sinistral/Dextral Crystallisation.
 */
export function resolveEssenceRemovalTargets(
  item: Item,
  activeOmens: OmenKey[] = [],
): RemovalResolution {
  const allExplicit = getAllExplicit(item);
  const appliedOmens: OmenKey[] = [];
  let restrictedSide: AffixSide | null = null;

  if (activeOmens.includes('sinistral_crystallisation')) {
    restrictedSide = 'prefix';
    appliedOmens.push('sinistral_crystallisation');
  } else if (activeOmens.includes('dextral_crystallisation')) {
    restrictedSide = 'suffix';
    appliedOmens.push('dextral_crystallisation');
  }

  let pool = allExplicit.filter((t) => !t.roll.fractured && !t.roll.forgemark);
  if (restrictedSide) {
    pool = pool.filter((t) => t.side === restrictedSide);
  }

  return {
    targets: pool,
    allExplicit,
    removeCount: 1,
    isWhittling: false,
    isUniqueGuaranteed: pool.length === 1,
    restrictedSide,
    appliedOmens,
  };
}

/**
 * Collects all implicit/mod tags from explicit modifiers currently on the item
 * (used by Homogenising Exaltation / Coronation).
 */
export function collectItemExplicitModTags(
  item: Item,
  mods: Record<string, ModDef>,
): Set<string> {
  const tags = new Set<string>();
  for (const roll of [...item.prefixes, ...item.suffixes]) {
    const def = mods[roll.modId];
    if (!def) continue;
    for (const tg of def.modTags ?? []) {
      tags.add(tg);
    }
  }
  return tags;
}

export function getRelevantOmensForCurrency(
  activeOmens: OmenKey[],
  currencyKey: CurrencyKey,
): OmenKey[] {
  if (activeOmens.length === 0) return [];
  const allowed = new Set<OmenKey>();
  if (currencyKey.startsWith('exalted')) {
    allowed.add('sinistral_exaltation');
    allowed.add('dextral_exaltation');
    allowed.add('greater_exaltation');
    allowed.add('homogenising_exaltation');
    allowed.add('catalysing_exaltation');
  } else if (currencyKey.startsWith('chaos')) {
    allowed.add('whittling');
    allowed.add('sinistral_erasure');
    allowed.add('dextral_erasure');
  } else if (currencyKey === 'annulment') {
    allowed.add('sinistral_annulment');
    allowed.add('dextral_annulment');
    allowed.add('greater_annulment');
    allowed.add('omen_of_light');
  } else if (currencyKey.startsWith('regal')) {
    allowed.add('sinistral_coronation');
    allowed.add('dextral_coronation');
    allowed.add('homogenising_coronation');
  } else if (currencyKey === 'alchemy') {
    allowed.add('sinistral_alchemy');
    allowed.add('dextral_alchemy');
  } else if (currencyKey === 'divine') {
    allowed.add('blessed');
  } else if (currencyKey === 'vaal') {
    allowed.add('corruption');
  }
  return activeOmens.filter((o) => allowed.has(o));
}

export function getRelevantOmensForEssence(
  activeOmens: OmenKey[],
  essence: EssenceMeta,
): OmenKey[] {
  if (essence.mode !== 'reroll_rare') return [];
  return activeOmens.filter(
    (o) => o === 'sinistral_crystallisation' || o === 'dextral_crystallisation',
  );
}

export function getRelevantOmensForBone(activeOmens: OmenKey[]): OmenKey[] {
  return activeOmens.filter(
    (o) =>
      o === 'sinistral_necromancy' ||
      o === 'dextral_necromancy' ||
      o === 'abyssal_echoes' ||
      o === 'sovereign' ||
      o === 'liege' ||
      o === 'blackblooded',
  );
}

export function getOmenLichTag(activeOmens: OmenKey[]): string | null {
  if (activeOmens.includes('sovereign')) return 'ulaman_mod';
  if (activeOmens.includes('liege')) return 'amanamu_mod';
  if (activeOmens.includes('blackblooded')) return 'kurgal_mod';
  return null;
}
