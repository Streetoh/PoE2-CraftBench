import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type {
  BaseItem,
  ClassData,
  CorruptedData,
  Manifest,
  ModDef,
  Phase2Data,
} from '../data/types';
import { createItemFromBase, type CraftContext } from '../engine/currency';
import { previewCurrency } from './risk';
import { buildVaalSplitModel } from './vaal-preview';

const DATA_DIR = path.resolve(process.cwd(), 'public/data/1.0.1.2.2');

function loadJson<T>(rel: string): T {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, rel), 'utf8')) as T;
}

const manifest = loadJson<Manifest>('manifest.json');
const corruptedData = loadJson<CorruptedData>('corrupted.json');
const phase2 = loadJson<Phase2Data>('phase2.json');

function loadClass(slug: string): ClassData {
  const classMeta = manifest.classes.find((c) => c.slug === slug)!;
  const basesJson = loadJson<{ bases: BaseItem[]; implicitMods: Record<string, ModDef> }>(
    `bases/${slug}.json`,
  );
  const modsJson = loadJson<{ mods: Record<string, ModDef> }>(`mods/${slug}.json`);
  return {
    classMeta,
    bases: basesJson.bases,
    implicitMods: basesJson.implicitMods,
    mods: modsJson.mods,
    statsEn: loadJson<ClassData['statsEn']>(`i18n/stats.${slug}.en.json`),
    statsEs: loadJson<ClassData['statsEs']>(`i18n/stats.${slug}.es.json`),
  };
}

const helmClass = loadClass('helmet');
const bodyClass = loadClass('body-armour');
const wandClass = loadClass('wand');
const ringClass = loadClass('ring');

const warmonger = helmClass.bases.find((b) => b.name.en === 'Warmonger Greathelm')!;
const bodyBase = bodyClass.bases[0];
const wandBase = wandClass.bases[0];
const ringBase = ringClass.bases[0];

describe('buildVaalSplitModel (4 dynamic Vaal outcome cards & Omen of Corruption)', () => {
  it('computes dynamic counts for a 6-mod Helmet with 2 CoW locked mods, 1 socket (1 -> 2), and Omen of Corruption', () => {
    const prefixes = Object.values(helmClass.mods).filter((m) => m.side === 'prefix').slice(0, 3);
    const suffixes = Object.values(helmClass.mods).filter((m) => m.side === 'suffix').slice(0, 3);
    const item = createItemFromBase(warmonger, 78, manifest.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'rare';
    item.sockets = 1;
    item.prefixes = [
      { uid: 'p1', modId: prefixes[0].id, values: [10], fractured: false, forgemark: true, conqueror: true, favorite: false },
      { uid: 'p2', modId: prefixes[1].id, values: [10], fractured: false, favorite: false },
      { uid: 'p3', modId: prefixes[2].id, values: [10], fractured: false, favorite: false },
    ];
    item.suffixes = [
      { uid: 's1', modId: suffixes[0].id, values: [10], fractured: false, forgemark: true, conqueror: true, favorite: false },
      { uid: 's2', modId: suffixes[1].id, values: [10], fractured: false, favorite: false },
      { uid: 's3', modId: suffixes[2].id, values: [10], fractured: false, favorite: false },
    ];

    const ctx: CraftContext = {
      base: warmonger,
      mods: helmClass.mods,
      implicitMods: helmClass.implicitMods,
      corruptedMods: corruptedData.mods,
      phase2,
      activeOmens: [],
    };
    const prev = previewCurrency(item, 'vaal', ctx);
    const model = buildVaalSplitModel(item, warmonger, prev);

    expect(model.noNothing).toBe(false);
    expect(model.cards).toHaveLength(4);
    expect(model.cards[0]).toMatchObject({ id: 'nothing', disabledByOmen: false, applicable: true });
    expect(model.cards[1].id).toBe('implicit');
    expect(model.cards[1].enchantEligibleCount).toBeGreaterThan(0);
    expect(model.cards[2]).toMatchObject({
      id: 'reroll',
      atRiskModCount: 4,
      protectedModCount: 2,
      applicable: true,
    });
    expect(model.cards[3]).toMatchObject({
      id: 'exceed',
      exceedMode: 'socket',
      currentSockets: 1,
      nextSockets: 2,
      maxCorruptedSockets: 2,
      applicable: true,
    });

    // With Omen of Corruption active, Card 1 ('nothing') is disabledByOmen = true
    const omenPrev = previewCurrency(item, 'vaal', { ...ctx, activeOmens: ['corruption'] });
    const omenModel = buildVaalSplitModel(item, warmonger, omenPrev);
    expect(omenModel.noNothing).toBe(true);
    expect(omenModel.cards[0]).toMatchObject({ id: 'nothing', disabledByOmen: true, applicable: false });
  });

  it('computes correct exceed caps for Body Armour (2 -> 3 sockets), Wand (+23% quality), and Ring (none)', () => {
    const bodyItem = createItemFromBase(bodyBase, 82, manifest.patch, { prefix: 3, suffix: 3 });
    bodyItem.rarity = 'rare';
    bodyItem.sockets = 2;
    const bodyPrev = previewCurrency(bodyItem, 'vaal', {
      base: bodyBase,
      mods: bodyClass.mods,
      corruptedMods: corruptedData.mods,
    });
    const bodyModel = buildVaalSplitModel(bodyItem, bodyBase, bodyPrev);
    expect(bodyModel.cards[3]).toMatchObject({
      exceedMode: 'socket',
      currentSockets: 2,
      nextSockets: 3,
      maxCorruptedSockets: 3,
    });

    const wandItem = createItemFromBase(wandBase, 82, manifest.patch, { prefix: 3, suffix: 3 });
    wandItem.rarity = 'rare';
    wandItem.quality = 20;
    const wandPrev = previewCurrency(wandItem, 'vaal', {
      base: wandBase,
      mods: wandClass.mods,
      corruptedMods: corruptedData.mods,
    });
    const wandModel = buildVaalSplitModel(wandItem, wandBase, wandPrev);
    expect(wandModel.cards[3]).toMatchObject({
      exceedMode: 'quality',
      currentQuality: 20,
      maxCorruptedQuality: 23,
      applicable: true,
    });

    const ringItem = createItemFromBase(ringBase, 82, manifest.patch, { prefix: 3, suffix: 3 });
    ringItem.rarity = 'rare';
    const ringPrev = previewCurrency(ringItem, 'vaal', {
      base: ringBase,
      mods: ringClass.mods,
      corruptedMods: corruptedData.mods,
    });
    const ringModel = buildVaalSplitModel(ringItem, ringBase, ringPrev);
    expect(ringModel.cards[3]).toMatchObject({
      exceedMode: 'none',
      applicable: false,
    });
  });
});
