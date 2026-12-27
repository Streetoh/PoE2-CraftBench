import { describe, expect, it } from 'vitest';
import baBasesRaw from '../../../public/data/1.0.1.2.2/bases/body-armour.json';
import baModsRaw from '../../../public/data/1.0.1.2.2/mods/body-armour.json';
import thsBasesRaw from '../../../public/data/1.0.1.2.2/bases/two-hand-sword.json';
import thsModsRaw from '../../../public/data/1.0.1.2.2/mods/two-hand-sword.json';
import phase2Raw from '../../../public/data/1.0.1.2.2/phase2.json';
import type { BaseItem, ModDef, Phase2Data } from '../data/types';
import { createItemFromBase, type CraftContext } from '../engine/currency';
import {
  isAugmentUsableOnItem,
  isEssenceUsableOnItem,
  isLeagueItemUsableOnItem,
  isOmenUsableOnItem,
  isQualityUsableOnItem,
} from './usable-filter';

const baBases = baBasesRaw.bases as BaseItem[];
const baMods = baModsRaw.mods as Record<string, ModDef>;
const thsBases = thsBasesRaw.bases as BaseItem[];
const thsMods = thsModsRaw.mods as Record<string, ModDef>;
const phase2 = phase2Raw as unknown as Phase2Data;

describe('CurrencyTray "Usable only" pure filter helpers', () => {
  it('hides all Lesser/Magic-only Essences on Rare Dastard Armour while keeping compatible Perfect Essences', () => {
    const dastard = baBases.find((b) => b.name.en === 'Dastard Armour')!;
    const item = createItemFromBase(dastard, 67, '1.0.1.2.2', { prefix: 3, suffix: 3 });
    item.rarity = 'rare';
    const lifeMod = Object.values(baMods).find((m) => m.family === 'IncreasedLife')!;
    item.prefixes = [{ uid: 'p1', modId: lifeMod.id, values: [80], fractured: false, favorite: false }];

    const ctx: CraftContext = { base: dastard, mods: baMods, phase2 };
    const lesser = phase2.essences.filter((e) => e.tier === 'lesser');
    const usableLesser = lesser.filter((e) => isEssenceUsableOnItem(item, e, ctx));
    expect(usableLesser).toHaveLength(0);

    const usableRareEss = phase2.essences.filter((e) => isEssenceUsableOnItem(item, e, ctx));
    expect(usableRareEss.length).toBeGreaterThan(0);
    expect(usableRareEss.every((e) => e.mode === 'reroll_rare')).toBe(true);
  });

  it('filters Quality currencies, Runes, Omens, and League items accurately by class, quality cap, and rarity', () => {
    const dastard = baBases.find((b) => b.name.en === 'Dastard Armour')!;
    const sword = thsBases.find((b) => b.name.en === 'Arming Longsword')!;
    const scrap = phase2.qualityCurrencies.find((q) => q.key === 'armourers_scrap')!;
    const whetstone = phase2.qualityCurrencies.find((q) => q.key === 'blacksmiths_whetstone')!;

    const armourItem = createItemFromBase(dastard, 67, '1.0.1.2.2', { prefix: 3, suffix: 3 });
    armourItem.rarity = 'rare';
    armourItem.quality = 0;

    expect(isQualityUsableOnItem(armourItem, scrap, dastard)).toBe(true);
    expect(isQualityUsableOnItem(armourItem, whetstone, dastard)).toBe(false);

    // At max quality (20%), Armourer's Scrap becomes unusable
    armourItem.quality = 20;
    expect(isQualityUsableOnItem(armourItem, scrap, dastard)).toBe(false);

    // On Two Hand Sword, Armourer's Scrap is unusable and Blacksmith's Whetstone is usable
    const swordItem = createItemFromBase(sword, 55, '1.0.1.2.2', { prefix: 3, suffix: 3 });
    swordItem.rarity = 'rare';
    expect(isQualityUsableOnItem(swordItem, scrap, sword)).toBe(false);
    expect(isQualityUsableOnItem(swordItem, whetstone, sword)).toBe(true);

    // Omens: alchemy/regal omens hidden on Rare; Omen of Light hidden without a desecrated mod
    const armourCtx: CraftContext = { base: dastard, mods: baMods, phase2 };
    const alchOmen = phase2.omens.find((o) => o.group === 'alchemy')!;
    const lightOmen = phase2.omens.find((o) => o.key === 'omen_of_light')!;
    const exaltOmen = phase2.omens.find((o) => o.key === 'sinistral_exaltation')!;
    expect(isOmenUsableOnItem(armourItem, alchOmen, armourCtx)).toBe(false);
    expect(isOmenUsableOnItem(armourItem, lightOmen, armourCtx)).toBe(false);
    expect(isOmenUsableOnItem(armourItem, exaltOmen, armourCtx)).toBe(true);

    // Runes: unusable when item has 0 open sockets
    const fireRune = phase2.augments.find((a) => a.id === 'Metadata/Items/SoulCores/RuneFireGreater')!;
    armourItem.sockets = 0;
    expect(isAugmentUsableOnItem(armourItem, fireRune, dastard)).toBe(false);
    armourItem.sockets = 1;
    armourItem.socketedAugments = [null];
    expect(isAugmentUsableOnItem(armourItem, fireRune, dastard)).toBe(true);

    // League items: Weapon Jawbone hidden on Body Armour, Rib usable on Body Armour
    const rib = phase2.leagueItems.find((l) => l.key === 'preserved_rib')!;
    const jawbone = phase2.leagueItems.find((l) => l.key === 'preserved_jawbone')!;
    const swordCtx: CraftContext = { base: sword, mods: thsMods, phase2 };
    expect(isLeagueItemUsableOnItem(armourItem, rib, armourCtx)).toBe(true);
    expect(isLeagueItemUsableOnItem(armourItem, jawbone, armourCtx)).toBe(false);
    expect(isLeagueItemUsableOnItem(swordItem, jawbone, swordCtx)).toBe(true);
  });
});
