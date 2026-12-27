import type { AffixSide, BaseItem, ModDef } from '../data/types';

export interface TierEntry {
  mod: ModDef;
  tier: number; // T1 = highest reqLevel
  totalTiers: number;
}

export interface ModFamily {
  key: string; // `${side}:${family}`
  side: AffixSide;
  family: string;
  groups: string[];
  tags: string[];
  tiers: TierEntry[]; // sorted T1 -> lowest
}

export function getItemTagSet(base: BaseItem, addedTags: string[] = []): Set<string> {
  const tags = new Set<string>(base.tags);
  for (const t of addedTags) tags.add(t);
  return tags;
}

/**
 * PoE spawn weight semantics: FIRST matching tag in spawn_weights wins.
 * NEVER sum weights across tags.
 */
export function modRawSpawnWeight(mod: ModDef, itemTags: Set<string>): number {
  for (const sw of mod.weights) {
    if (sw.tag === 'default' || itemTags.has(sw.tag)) {
      return sw.w;
    }
  }
  return 0;
}

export function buildTierLookup(mods: Record<string, ModDef>): Map<string, { tier: number; totalTiers: number }> {
  const grouped = new Map<string, ModDef[]>();
  for (const mod of Object.values(mods)) {
    if (mod.side !== 'prefix' && mod.side !== 'suffix') continue;
    const key = `${mod.side}:${mod.family}`;
    const list = grouped.get(key) ?? [];
    list.push(mod);
    grouped.set(key, list);
  }
  const lookup = new Map<string, { tier: number; totalTiers: number }>();
  for (const list of grouped.values()) {
    list.sort((a, b) => b.reqLevel - a.reqLevel || b.id.localeCompare(a.id));
    const total = list.length;
    list.forEach((m, idx) => {
      lookup.set(m.id, { tier: idx + 1, totalTiers: total });
    });
  }
  return lookup;
}

export function buildFamiliesForBase(mods: Record<string, ModDef>, base: BaseItem): ModFamily[] {
  const baseTags = getItemTagSet(base);
  const grouped = new Map<string, ModDef[]>();

  for (const mod of Object.values(mods)) {
    if (mod.side !== 'prefix' && mod.side !== 'suffix') continue;
    if (modRawSpawnWeight(mod, baseTags) <= 0) continue;
    const key = `${mod.side}:${mod.family}`;
    const list = grouped.get(key) ?? [];
    list.push(mod);
    grouped.set(key, list);
  }

  const families: ModFamily[] = [];
  for (const [key, list] of grouped.entries()) {
    list.sort((a, b) => b.reqLevel - a.reqLevel || b.id.localeCompare(a.id));
    const first = list[0];
    const tagSet = new Set<string>();
    const groupSet = new Set<string>();
    for (const m of list) {
      for (const t of m.modTags) tagSet.add(t);
      for (const g of m.groups) groupSet.add(g);
    }
    families.push({
      key,
      side: first.side as AffixSide,
      family: first.family,
      groups: [...groupSet],
      tags: [...tagSet],
      tiers: list.map((mod, idx) => ({
        mod,
        tier: idx + 1,
        totalTiers: list.length,
      })),
    });
  }

  families.sort((a, b) => a.family.localeCompare(b.family));
  return families;
}
