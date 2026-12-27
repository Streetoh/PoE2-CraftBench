import { describe, expect, it } from 'vitest';
import manifestRaw from '../../../public/data/1.0.1.2.2/manifest.json';
import baBasesRaw from '../../../public/data/1.0.1.2.2/bases/body-armour.json';
import bowBasesRaw from '../../../public/data/1.0.1.2.2/bases/bow.json';
import focusBasesRaw from '../../../public/data/1.0.1.2.2/bases/focus.json';
import ringBasesRaw from '../../../public/data/1.0.1.2.2/bases/ring.json';
import sword1hBasesRaw from '../../../public/data/1.0.1.2.2/bases/one-hand-sword.json';
import type { BaseItem, Manifest } from './types';
import {
  filterBaseEntries,
  resolveFilterCategory,
  type BaseFilterCategory,
  type BaseSummaryEntry,
} from './base-filter';

const manifest = manifestRaw as unknown as Manifest;

const classCatMap = new Map<string, BaseFilterCategory>();
const classLabels = new Map<string, { en: string; es: string }>();
for (const c of manifest.classes) {
  classCatMap.set(c.slug, resolveFilterCategory(c));
  classLabels.set(c.slug, c.label);
}

const sampleEntries: BaseSummaryEntry[] = [
  ...(baBasesRaw.bases as BaseItem[]),
  ...(bowBasesRaw.bases as BaseItem[]),
  ...(focusBasesRaw.bases as BaseItem[]),
  ...(ringBasesRaw.bases as BaseItem[]),
  ...(sword1hBasesRaw.bases as BaseItem[]),
].map((base) => ({
  base,
  implicitTextEn: '',
  implicitTextEs: '',
}));

describe('BaseSelector pure filter engine (base-filter.ts)', () => {
  it('filters by text in active language (EN and ES) and by item class', () => {
    const enMatch = filterBaseEntries(
      sampleEntries,
      {
        query: 'dastard',
        category: 'all',
        classSlug: 'all',
        defence: 'all',
        maxIlvl: null,
        lang: 'en',
        classLabels,
      },
      classCatMap,
    );
    expect(enMatch.some((e) => e.base.name.en === 'Dastard Armour')).toBe(true);

    const esMatch = filterBaseEntries(
      sampleEntries,
      {
        query: 'cobarde',
        category: 'all',
        classSlug: 'all',
        defence: 'all',
        maxIlvl: null,
        lang: 'es',
        classLabels,
      },
      classCatMap,
    );
    expect(esMatch.some((e) => e.base.name.en === 'Dastard Armour')).toBe(true);
  });

  it('filters cleanly by category chips including Bows/Staves/Wands vs 1H Weapons vs Armour', () => {
    const ranged = filterBaseEntries(
      sampleEntries,
      {
        query: '',
        category: 'rangedCaster',
        classSlug: 'all',
        defence: 'all',
        maxIlvl: null,
        lang: 'en',
        classLabels,
      },
      classCatMap,
    );
    expect(ranged.length).toBeGreaterThan(0);
    expect(ranged.every((e) => e.base.classSlug === 'bow')).toBe(true);

    const weapons1h = filterBaseEntries(
      sampleEntries,
      {
        query: '',
        category: 'weapons1h',
        classSlug: 'all',
        defence: 'all',
        maxIlvl: null,
        lang: 'en',
        classLabels,
      },
      classCatMap,
    );
    expect(weapons1h.length).toBeGreaterThan(0);
    expect(weapons1h.every((e) => e.base.classSlug === 'one-hand-sword')).toBe(true);
  });

  it('filters armour by pure Armour, Evasion, Energy Shield, Hybrid, and Runeforged defence types', () => {
    const pureArmour = filterBaseEntries(
      sampleEntries,
      {
        query: '',
        category: 'armour',
        classSlug: 'all',
        defence: 'armour',
        maxIlvl: null,
        lang: 'en',
      },
      classCatMap,
    );
    expect(pureArmour.length).toBeGreaterThan(0);
    expect(pureArmour.every((e) => e.base.props.armour?.max && !e.base.props.evasion?.max && !e.base.props.energy_shield?.max)).toBe(true);

    const pureEvasion = filterBaseEntries(
      sampleEntries,
      {
        query: '',
        category: 'armour',
        classSlug: 'all',
        defence: 'evasion',
        maxIlvl: null,
        lang: 'en',
      },
      classCatMap,
    );
    expect(pureEvasion.length).toBeGreaterThan(0);
    expect(pureEvasion.every((e) => e.base.props.evasion?.max && !e.base.props.armour?.max)).toBe(true);

    const pureEs = filterBaseEntries(
      sampleEntries,
      {
        query: '',
        category: 'armour',
        classSlug: 'all',
        defence: 'es',
        maxIlvl: null,
        lang: 'en',
      },
      classCatMap,
    );
    expect(pureEs.length).toBeGreaterThan(0);
    expect(pureEs.every((e) => e.base.props.energy_shield?.max && !e.base.props.armour?.max)).toBe(true);

    const hybrid = filterBaseEntries(
      sampleEntries,
      {
        query: '',
        category: 'armour',
        classSlug: 'all',
        defence: 'hybrid',
        maxIlvl: null,
        lang: 'en',
      },
      classCatMap,
    );
    expect(hybrid.some((e) => e.base.name.en === 'Dastard Armour')).toBe(true);
    expect(hybrid.every((e) => e.base.tags.some((t) => /str_dex|str_int|dex_int/.test(t)))).toBe(true);

    const runeforged = filterBaseEntries(
      sampleEntries,
      {
        query: '',
        category: 'offhand',
        classSlug: 'all',
        defence: 'runeforged',
        maxIlvl: null,
        lang: 'en',
      },
      classCatMap,
    );
    expect(runeforged.some((e) => e.base.name.en === 'Runed Focus')).toBe(true);
  });

  it('supports optional maxIlvl filtering (Req <= current iLvl)', () => {
    const lowIlvl = filterBaseEntries(
      sampleEntries,
      {
        query: '',
        category: 'armour',
        classSlug: 'all',
        defence: 'all',
        maxIlvl: 20,
        lang: 'en',
      },
      classCatMap,
    );
    expect(lowIlvl.length).toBeGreaterThan(0);
    expect(lowIlvl.every((e) => Math.max(e.base.dropLevel, e.base.reqs.level) <= 20)).toBe(true);
    expect(lowIlvl.some((e) => e.base.name.en === 'Dastard Armour')).toBe(false);
  });
});
