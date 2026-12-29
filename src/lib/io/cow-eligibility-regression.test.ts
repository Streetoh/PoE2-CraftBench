import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type {
  BaseItem,
  ClassData,
  CorruptedData,
  Manifest,
  ModDef,
  Phase2Data,
} from '../data/types';
import { analyzeNextSteps } from '../craft-advisor';
import { cloneItem, type CraftContext } from '../engine/currency';
import {
  canApplyCurrencyTool,
  isEssenceUsableOnItem,
  isLeagueItemUsableOnItem,
  isOmenUsableOnItem,
  isOrbUsableOnItem,
  isQualityUsableOnItem,
} from '../preview/usable-filter';
import { parseItemTextWithData } from './item-parser';

vi.mock('../../store/useUI', () => ({
  useUI: (
    selector: (s: {
      modHighlights: Record<string, 'new' | 'changed'>;
      altHeld: boolean;
      setArchitectSlot: () => void;
      setHoveredModUid: () => void;
      dismissModHighlight: () => void;
    }) => unknown,
  ) =>
    selector({
      modHighlights: {},
      altHeld: false,
      setArchitectSlot: () => {},
      setHoveredModUid: () => {},
      dismissModHighlight: () => {},
    }),
}));

import { ItemCard } from '../../ui/ItemCard';

const DATA_DIR = path.resolve(process.cwd(), 'public/data/1.0.1.2.2');

function loadJson<T>(rel: string): T {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, rel), 'utf8')) as T;
}

const manifest = loadJson<Manifest>('manifest.json');
const corruptedData = loadJson<CorruptedData>('corrupted.json');
const phase2 = loadJson<Phase2Data>('phase2.json');
const helmMeta = manifest.classes.find((c) => c.slug === 'helmet')!;
const helmBases = loadJson<{ bases: BaseItem[]; implicitMods: Record<string, ModDef> }>(
  'bases/helmet.json',
);
const helmMods = loadJson<{ mods: Record<string, ModDef> }>('mods/helmet.json');
const helmClass: ClassData = {
  classMeta: helmMeta,
  bases: helmBases.bases,
  implicitMods: helmBases.implicitMods,
  mods: helmMods.mods,
  statsEn: loadJson<ClassData['statsEn']>('i18n/stats.helmet.en.json'),
  statsEs: loadJson<ClassData['statsEs']>('i18n/stats.helmet.es.json'),
};

const warmongerBase = helmClass.bases.find((b) => b.name.en === 'Warmonger Greathelm')!;

const ONSLAUGHT_GUARDIAN_PASTE = `Item Class: Helmets
Rarity: Rare
Onslaught Guardian
Warmonger Greathelm
--------
Quality: +20% (augmented)
Armour: 801 (augmented)
--------
Requires: Level 65, 91 Str
--------
Sockets: S 
--------
Item Level: 78
--------
{ Fractured Prefix Modifier "Enveloped" (Tier: 1) — Armour }
+218(191-221) to Armour
{ Prefix Modifier "Athlete's" (Tier: 2) — Life }
+151(140-159) to maximum Life
{ Desecrated Prefix Modifier "Urchin's" (Tier: 4) — Life, Armour }
23(21-26)% increased Armour
+21(20-25) to maximum Life
{ Fractured Suffix Modifier "of the Walrus" (Tier: 4) — Elemental, Cold, Resistance }
+26(26-30)% to Cold Resistance
{ Suffix Modifier "of Magma" (Tier: 2) — Elemental, Fire, Resistance }
+38(36-40)% to Fire Resistance
{ Suffix Modifier "of the Lightning" (Tier: 2) — Elemental, Lightning, Resistance }
+36(36-40)% to Lightning Resistance
--------
Fractured Item`;

describe('Regression: Real PoE 2 Onslaught Guardian (Warmonger Greathelm) CoW vs Fractured & Usable only', () => {
  it('parses and renders both CoW/Forgemark mods as CoW (NOT Fractured) alongside 1 Desecrated and 3 normal mods', () => {
    const parsed = parseItemTextWithData(
      ONSLAUGHT_GUARDIAN_PASTE,
      warmongerBase,
      helmClass,
      corruptedData,
      phase2,
    );
    expect(parsed.ok).toBe(true);
    expect(parsed.unresolvedLines).toEqual([]);
    const item = parsed.item!;
    expect(item.name).toBe('Onslaught Guardian');
    expect(item.ilvl).toBe(78);
    expect(item.quality).toBe(20);
    expect(item.sockets).toBe(1);
    expect(item.prefixes).toHaveLength(3);
    expect(item.suffixes).toHaveLength(3);

    const armourPrefix = item.prefixes[0];
    const lifePrefix = item.prefixes[1];
    const desPrefix = item.prefixes[2];
    const coldSuffix = item.suffixes[0];

    // Both +218 Armour and +26% Cold Res are CoW/Forgemark locked, NOT standard Fractured
    expect(armourPrefix.conqueror).toBe(true);
    expect(armourPrefix.forgemark).toBe(true);
    expect(armourPrefix.fractured).toBe(false);

    expect(coldSuffix.conqueror).toBe(true);
    expect(coldSuffix.forgemark).toBe(true);
    expect(coldSuffix.fractured).toBe(false);

    expect(lifePrefix.fractured).toBe(false);
    expect(lifePrefix.conqueror).toBeUndefined();
    expect(desPrefix.desecrated).toBe(true);

    // ItemCard renders crimson CoW badges and ZERO amber Fractured chips
    const html = renderToStaticMarkup(
      createElement(ItemCard, {
        item,
        base: warmongerBase,
        classData: helmClass,
        corruptedData,
        phase2Data: phase2,
        preview: null,
        isOverAltar: false,
        reduced: true,
        viewModeOverride: 'advanced',
        onCardClick: () => {},
        onPointerEnterAltar: () => {},
        onPointerLeaveAltar: () => {},
        flashNonce: 0,
      }),
    );

    expect(html).toContain('data-cow-locked="true"');
    expect(html).toContain('data-mod-origin="conqueror"');
    expect(html).toContain('data-mod-origin="desecrated"');
    expect(html).toContain('CoW · Forgemark');
    expect(html).not.toContain('>Fractured<');
  });

  it('enforces exact real-game Usable only eligibility on Onslaught Guardian and restores usability on pre-CoW/pre-Desecrated helmet', () => {
    const parsed = parseItemTextWithData(
      ONSLAUGHT_GUARDIAN_PASTE,
      warmongerBase,
      helmClass,
      corruptedData,
      phase2,
    );
    const item = parsed.item!;
    const ctx: CraftContext = {
      base: warmongerBase,
      mods: helmClass.mods,
      implicitMods: helmClass.implicitMods,
      corruptedMods: corruptedData.mods,
      phase2,
      allMods: {
        ...helmClass.mods,
        ...phase2.desecratedMods,
        ...phase2.conquerorsMods,
        ...phase2.essenceSpecialMods,
      },
      activeOmens: [],
      weightMode: 'estimated',
    };

    // 1. Well of Souls bones -> BLOCKED (item already has a Desecrated mod)
    for (const boneKey of ['gnawed_rib', 'preserved_rib', 'ancient_rib']) {
      const li = phase2.leagueItems.find((l) => l.key === boneKey)!;
      expect(isLeagueItemUsableOnItem(item, li, ctx)).toBe(false);
      expect(canApplyCurrencyTool(item, { kind: 'league', key: boneKey }, ctx)).toEqual({
        ok: false,
        reason: 'reason.alreadyDesecrated',
      });
    }

    // 2. Conquerors Forgemark Hides, Sanguar Thread & Bloodvial of Eldra -> BLOCKED
    for (const key of ['scarlet_hide', 'incurable_hide', 'undying_hide', 'sanguar_thread']) {
      const li = phase2.leagueItems.find((l) => l.key === key)!;
      expect(isLeagueItemUsableOnItem(item, li, ctx)).toBe(false);
      expect(canApplyCurrencyTool(item, { kind: 'league', key }, ctx)).toEqual({
        ok: false,
        reason: 'reason.alreadyForgemarked',
      });
    }
    const eld = phase2.leagueItems.find((l) => l.key === 'bloodvial_eldra')!;
    expect(isLeagueItemUsableOnItem(item, eld, ctx)).toBe(false);
    expect(canApplyCurrencyTool(item, { kind: 'league', key: 'bloodvial_eldra' }, ctx)).toEqual({
      ok: false,
      reason: 'reason.alreadyConquerorSuffix',
    });

    // 3. Quality & Sockets -> BLOCKED (Quality 20%, 1/1 socket)
    const scrap = phase2.qualityCurrencies.find((q) => q.key === 'armourers_scrap')!;
    const artificer = phase2.qualityCurrencies.find((q) => q.key === 'artificers_orb')!;
    expect(isQualityUsableOnItem(item, scrap, warmongerBase)).toBe(false);
    expect(isQualityUsableOnItem(item, artificer, warmongerBase)).toBe(false);

    // 4. Rarity / Affix-add / Fracturing orbs -> BLOCKED on 6/6 Rare with CoW locks
    for (const orbKey of [
      'exalted',
      'exalted_greater',
      'exalted_perfect',
      'regal',
      'transmutation',
      'augmentation',
      'alchemy',
      'fracturing',
    ] as const) {
      const orb = manifest.currencies.find((c) => c.key === orbKey)!;
      expect(isOrbUsableOnItem(item, orb, ctx), `${orbKey} must be blocked`).toBe(false);
    }

    // 5. Chaos, Greater Chaos, Divine, Annulment, Vaal -> ENABLED (4 non-locked mods exist!)
    for (const orbKey of ['chaos', 'chaos_greater', 'divine', 'annulment', 'vaal'] as const) {
      const orb = manifest.currencies.find((c) => c.key === orbKey)!;
      expect(isOrbUsableOnItem(item, orb, ctx), `${orbKey} must be enabled`).toBe(true);
    }

    // 6. Essences -> Perfect Essence of the Body (Life already present) blocked; Perfect Essence of the Mind (Mana absent) enabled
    const perfBody = phase2.essences.find((e) => e.tier === 'perfect' && e.name.en.includes('Body'))!;
    const perfMind = phase2.essences.find((e) => e.tier === 'perfect' && e.name.en.includes('Mind'))!;
    expect(isEssenceUsableOnItem(item, perfBody, ctx)).toBe(false);
    expect(isEssenceUsableOnItem(item, perfMind, ctx)).toBe(true);

    // 7. Abyssal Omens blocked (already Desecrated), Omen of Light ENABLED (has Desecrated mod!)
    const abEchoes = phase2.omens.find((o) => o.key === 'abyssal_echoes')!;
    const lightOmen = phase2.omens.find((o) => o.key === 'omen_of_light')!;
    expect(isOmenUsableOnItem(item, abEchoes, ctx)).toBe(false);
    expect(isOmenUsableOnItem(item, lightOmen, ctx)).toBe(true);

    // 8. Craft Advisor never recommends Well of Souls or Bloodvial/Forgemark on this item
    const nextPlan = analyzeNextSteps(
      item,
      warmongerBase,
      {
        manifest,
        classData: helmClass,
        corruptedData,
        phase2,
        weightMode: 'estimated',
      },
      { keepUids: [], replaceUids: item.suffixes.map((s) => s.uid), lang: 'en' },
    );
    expect(nextPlan.steps.some((s) => s.kind === 'well-of-souls')).toBe(false);
    expect(nextPlan.steps.some((s) => s.kind === 'cow')).toBe(false);

    // 9. Pre-CoW / pre-Desecrated 6-mod version (Quality 0%, 0 sockets, 6 normal mods):
    // Gnawed Rib, Hides, Bloodvial of Eldra, Sanguar Thread, Armourer's Scrap & Artificer's Orb ARE usable!
    const cleanHelmet = cloneItem(item);
    cleanHelmet.quality = 0;
    cleanHelmet.sockets = 0;
    cleanHelmet.socketedAugments = [];
    for (const r of [...cleanHelmet.prefixes, ...cleanHelmet.suffixes]) {
      r.conqueror = undefined;
      r.forgemark = undefined;
      r.desecrated = undefined;
      r.fractured = false;
    }

    for (const key of [
      'gnawed_rib',
      'preserved_rib',
      'scarlet_hide',
      'incurable_hide',
      'undying_hide',
      'bloodvial_eldra',
      'sanguar_thread',
    ]) {
      const li = phase2.leagueItems.find((l) => l.key === key)!;
      expect(isLeagueItemUsableOnItem(cleanHelmet, li, ctx), `${key} must be usable on clean 6-mod helm`).toBe(true);
    }
    expect(isQualityUsableOnItem(cleanHelmet, scrap, warmongerBase)).toBe(true);
    expect(isQualityUsableOnItem(cleanHelmet, artificer, warmongerBase)).toBe(true);
  });
});
