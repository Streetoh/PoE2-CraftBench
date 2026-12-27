import type { BaseItem, ClassMeta } from './types';

export type BaseFilterCategory =
  | 'all'
  | 'armour'
  | 'weapons1h'
  | 'weapons2h'
  | 'rangedCaster'
  | 'offhand'
  | 'jewellery'
  | 'jewels';

export type ArmourDefenceFilter =
  | 'all'
  | 'armour'
  | 'evasion'
  | 'es'
  | 'hybrid'
  | 'runeforged';

export interface BaseSummaryEntry {
  base: BaseItem;
  implicitTextEn: string;
  implicitTextEs: string;
}

export interface BaseFilterOptions {
  query: string;
  category: BaseFilterCategory;
  classSlug: string;
  defence: ArmourDefenceFilter;
  maxIlvl: number | null;
  lang: 'en' | 'es';
  classLabels?: Map<string, { en: string; es: string }>;
}

const RANGED_CASTER_SLUGS = new Set(['bow', 'crossbow', 'staff', 'wand', 'sceptre']);

/**
 * Maps a class slug + RePoE base category into the user-facing BaseSelector category chip.
 */
export function resolveFilterCategory(classMeta: Pick<ClassMeta, 'slug' | 'category'>): BaseFilterCategory {
  if (RANGED_CASTER_SLUGS.has(classMeta.slug)) return 'rangedCaster';
  switch (classMeta.category) {
    case 'armour':
      return 'armour';
    case 'weapons1h':
      return 'weapons1h';
    case 'weapons2h':
      return 'weapons2h';
    case 'offhand':
      return 'offhand';
    case 'jewellery':
      return 'jewellery';
    case 'jewels':
      return 'jewels';
  }
}

export function resolveBaseFilterCategoryFromSlug(
  classSlug: string,
  classCategoryMap?: Map<string, BaseFilterCategory>,
): BaseFilterCategory {
  if (classCategoryMap?.has(classSlug)) return classCategoryMap.get(classSlug)!;
  if (RANGED_CASTER_SLUGS.has(classSlug)) return 'rangedCaster';
  if (classSlug === 'body-armour' || classSlug === 'helmet' || classSlug === 'gloves' || classSlug === 'boots') {
    return 'armour';
  }
  if (
    classSlug === 'tower-shield' ||
    classSlug === 'targe' ||
    classSlug === 'crest-shield' ||
    classSlug === 'buckler' ||
    classSlug === 'focus'
  ) {
    return 'offhand';
  }
  if (classSlug === 'ring' || classSlug === 'amulet' || classSlug === 'belt' || classSlug === 'quiver') {
    return 'jewellery';
  }
  if (classSlug === 'jewel') return 'jewels';
  if (
    classSlug === 'two-hand-sword' ||
    classSlug === 'two-hand-axe' ||
    classSlug === 'two-hand-mace' ||
    classSlug === 'warstaff' ||
    classSlug === 'talisman'
  ) {
    return 'weapons2h';
  }
  return 'weapons1h';
}

export function isRuneforgedBase(base: BaseItem): boolean {
  if (base.props.ward && base.props.ward.max > 0) return true;
  if (base.tags.some((t) => /rune|ward/i.test(t))) return true;
  return /\bruned\b|\bruneforged\b|r[uú]nic/i.test(`${base.name.en} ${base.name.es}`);
}

export function matchesArmourDefence(base: BaseItem, defence: ArmourDefenceFilter): boolean {
  if (defence === 'all') return true;
  if (defence === 'runeforged') return isRuneforgedBase(base);

  const tags = new Set(base.tags);
  const hasAr = Boolean(base.props.armour?.max) || tags.has('str_armour');
  const hasEv = Boolean(base.props.evasion?.max) || tags.has('dex_armour');
  const hasEs = Boolean(base.props.energy_shield?.max) || tags.has('int_armour');
  const isHybridTag =
    tags.has('str_dex_armour') ||
    tags.has('str_int_armour') ||
    tags.has('dex_int_armour') ||
    tags.has('str_dex_int_armour');
  const activeDefCount = (hasAr ? 1 : 0) + (hasEv ? 1 : 0) + (hasEs ? 1 : 0);
  const isHybrid = isHybridTag || activeDefCount >= 2;

  switch (defence) {
    case 'hybrid':
      return isHybrid;
    case 'armour':
      return hasAr && !isHybrid;
    case 'evasion':
      return hasEv && !isHybrid;
    case 'es':
      return hasEs && !isHybrid;
  }
}

export function filterBaseEntries(
  entries: BaseSummaryEntry[],
  opts: BaseFilterOptions,
  classCategoryMap?: Map<string, BaseFilterCategory>,
): BaseSummaryEntry[] {
  const q = opts.query.trim().toLowerCase();

  return entries.filter((entry) => {
    const { base } = entry;
    if (opts.classSlug !== 'all' && base.classSlug !== opts.classSlug) return false;

    const cat = resolveBaseFilterCategoryFromSlug(base.classSlug, classCategoryMap);
    if (opts.category !== 'all' && cat !== opts.category) return false;

    if (opts.defence !== 'all' && !matchesArmourDefence(base, opts.defence)) {
      return false;
    }

    if (opts.maxIlvl !== null) {
      const reqLvl = Math.max(base.dropLevel || 0, base.reqs.level || 0);
      if (reqLvl > opts.maxIlvl) return false;
    }

    if (!q) return true;

    const classLabel = opts.classLabels?.get(base.classSlug);
    const activeName = base.name[opts.lang].toLowerCase();
    const otherName = base.name[opts.lang === 'es' ? 'en' : 'es'].toLowerCase();
    const activeImp = (opts.lang === 'es' ? entry.implicitTextEs : entry.implicitTextEn).toLowerCase();
    const otherImp = (opts.lang === 'es' ? entry.implicitTextEn : entry.implicitTextEs).toLowerCase();
    const activeClassLabel = classLabel?.[opts.lang].toLowerCase() ?? '';
    const otherClassLabel = classLabel?.[opts.lang === 'es' ? 'en' : 'es'].toLowerCase() ?? '';

    return (
      activeName.includes(q) ||
      otherName.includes(q) ||
      base.itemClass.toLowerCase().includes(q) ||
      base.classSlug.toLowerCase().includes(q) ||
      activeClassLabel.includes(q) ||
      otherClassLabel.includes(q) ||
      activeImp.includes(q) ||
      otherImp.includes(q)
    );
  });
}
