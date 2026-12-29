import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { BaseItem, ClassData, Item, Manifest, ModDef, Phase2Data } from '../data/types';
import { createItemFromBase } from '../engine/currency';
import { matchesEssenceSearch, resolveEssencePreviewForItem } from './essence-preview';
import { resolveLeagueItemInfo, resolveOmenLiveNote } from './tray-tooltips';

const DATA_DIR = path.resolve(process.cwd(), 'public/data/1.0.1.2.2');

function loadJson<T>(rel: string): T {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, rel), 'utf8')) as T;
}

const manifest = loadJson<Manifest>('manifest.json');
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

const helmetClass = loadClass('helmet');
const swordClass = loadClass('two-hand-sword');
const ringClass = loadClass('ring');

const warmongerGreathelm =
  helmetClass.bases.find((b) => b.name.en === 'Warmonger Greathelm') ?? helmetClass.bases[0];
const armingLongsword =
  swordClass.bases.find((b) => b.name.en === 'Arming Longsword') ?? swordClass.bases[0];
const sampleRing = ringClass.bases[0];

describe('resolveEssencePreviewForItem (dynamic per-base RePoE resolution)', () => {
  it('changes the guaranteed modifier dynamically across Helmet, Two Hand Sword, and Ring (including Perfect)', () => {
    const perfBody = phase2.essences.find(
      (e) => e.tier === 'perfect' && e.name.en.includes('Body'),
    )!;
    const perfBattle = phase2.essences.find(
      (e) => e.tier === 'perfect' && e.name.en.includes('Battle'),
    )!;
    const perfFlames = phase2.essences.find(
      (e) => e.tier === 'perfect' && e.name.en.includes('Flames'),
    )!;

    const helmBody = resolveEssencePreviewForItem(
      perfBody,
      null,
      warmongerGreathelm,
      helmetClass.mods,
      phase2,
    );
    expect(helmBody.applicable).toBe(true);
    expect(helmBody.side).toBe('prefix');
    expect(helmBody.compactModText.en.toLowerCase()).toContain('maximum life');

    const ringBody = resolveEssencePreviewForItem(
      perfBody,
      null,
      sampleRing,
      ringClass.mods,
      phase2,
    );
    expect(ringBody.applicable).toBe(true);
    expect(ringBody.compactModText.en.toLowerCase()).toContain('maximum life');
    // Helmet life range and Ring life range differ in RePoE
    expect(helmBody.mod?.id).not.toBe(ringBody.mod?.id);

    // Flames on Weapon grants Fire Damage (Prefix), whereas on Helmet it grants Fire Resistance (Suffix)
    const swordFlames = resolveEssencePreviewForItem(
      perfFlames,
      null,
      armingLongsword,
      swordClass.mods,
      phase2,
    );
    const helmFlames = resolveEssencePreviewForItem(
      perfFlames,
      null,
      warmongerGreathelm,
      helmetClass.mods,
      phase2,
    );
    expect(swordFlames.applicable).toBe(true);
    expect(helmFlames.applicable).toBe(true);
    expect(swordFlames.compactModText.en).not.toBe(helmFlames.compactModText.en);
    expect(helmFlames.side).toBe('suffix');
    expect(helmFlames.compactModText.en.toLowerCase()).toContain('fire resistance');

    // Battle on Two Hand Sword grants Attack/Weapon mod, distinct from Helmet
    const swordBattle = resolveEssencePreviewForItem(
      perfBattle,
      null,
      armingLongsword,
      swordClass.mods,
      phase2,
    );
    expect(swordBattle.applicable).toBe(true);
    expect(swordBattle.compactModText.en.length).toBeGreaterThan(5);
  });

  it('resolves exact special modifiers for Corrupted Essences (Hysteria, Delirium, Horror, Insanity)', () => {
    const corruptedKeys = [
      'ess_corrupted_hysteria',
      'ess_corrupted_delirium',
      'ess_corrupted_horror',
      'ess_corrupted_insanity',
    ];

    for (const key of corruptedKeys) {
      const ess = phase2.essences.find((e) => e.key === key);
      expect(ess, `expected ${key} in phase2.essences`).toBeDefined();
      const prevHelm = resolveEssencePreviewForItem(
        ess!,
        null,
        warmongerGreathelm,
        helmetClass.mods,
        phase2,
      );
      const prevSword = resolveEssencePreviewForItem(
        ess!,
        null,
        armingLongsword,
        swordClass.mods,
        phase2,
      );
      // At least one of Helmet / Two Hand Sword resolves a real special mod with non-empty text
      const resolved = prevHelm.applicable ? prevHelm : prevSword;
      expect(resolved.applicable, `${key} should apply to Helmet or Two Hand Sword`).toBe(true);
      expect(resolved.side === 'prefix' || resolved.side === 'suffix').toBe(true);
      expect(resolved.compactModText.en.trim().length).toBeGreaterThan(4);
      expect(resolved.compactModText.es.trim().length).toBeGreaterThan(4);
    }
  });

  it('detects mod group/family conflicts on Warmonger Greathelm with maximum Life (Rare reroll vs Magic blocked)', () => {
    const lifeMod = Object.values(helmetClass.mods).find(
      (m) =>
        m.side === 'prefix' &&
        m.groups.includes('IncreasedLife') &&
        m.stats.length === 1 &&
        m.stats[0].id === 'base_maximum_life',
    )!;
    expect(lifeMod).toBeDefined();

    // Case 1: Rare Warmonger Greathelm with maximum Life + Perfect Essence of the Body
    const rareHelm: Item = createItemFromBase(
      warmongerGreathelm,
      78,
      manifest.patch,
      { prefix: 3, suffix: 3 },
    );
    rareHelm.rarity = 'rare';
    rareHelm.prefixes = [
      { uid: 'p-life', modId: lifeMod.id, values: [151], fractured: false, favorite: false },
    ];

    const perfBody = phase2.essences.find(
      (e) => e.tier === 'perfect' && e.name.en.includes('Body'),
    )!;
    const rarePrev = resolveEssencePreviewForItem(
      perfBody,
      rareHelm,
      warmongerGreathelm,
      helmetClass.mods,
      phase2,
      { statsEn: helmetClass.statsEn, statsEs: helmetClass.statsEs },
    );
    expect(rarePrev.applicable).toBe(true);
    expect(rarePrev.hasGroupConflict).toBe(true);
    expect(rarePrev.conflictBehavior).toBe('reroll_allows_replace');
    expect(rarePrev.conflictingModText?.en).toContain('151');

    // Case 2: Magic Warmonger Greathelm with maximum Life + Greater Essence of the Body
    const magicHelm: Item = { ...rareHelm, rarity: 'magic' };
    const greaterBody = phase2.essences.find(
      (e) => e.tier === 'greater' && e.name.en.includes('Body'),
    )!;
    const magicPrev = resolveEssencePreviewForItem(
      greaterBody,
      magicHelm,
      warmongerGreathelm,
      helmetClass.mods,
      phase2,
      { statsEn: helmetClass.statsEn, statsEs: helmetClass.statsEs },
    );
    expect(magicPrev.applicable).toBe(true);
    expect(magicPrev.hasGroupConflict).toBe(true);
    expect(magicPrev.conflictBehavior).toBe('blocked_duplicate');
  });
});

describe('matchesEssenceSearch (stat text, side, and tag filtering)', () => {
  it('finds Essence of the Body when searching "life" and filters by side ("prefix"/"sufijo") and tags', () => {
    const previews = phase2.essences.map((ess) =>
      resolveEssencePreviewForItem(ess, null, warmongerGreathelm, helmetClass.mods, phase2),
    );

    const lifeMatches = previews.filter((p) => matchesEssenceSearch(p, 'life'));
    expect(lifeMatches.some((p) => p.essence.name.en.includes('Body'))).toBe(true);

    const fireMatches = previews.filter((p) => matchesEssenceSearch(p, 'fire'));
    expect(fireMatches.some((p) => p.essence.name.en.includes('Flames'))).toBe(true);

    const suffixFireMatches = previews.filter((p) => matchesEssenceSearch(p, 'sufijo fire'));
    expect(suffixFireMatches.length).toBeGreaterThan(0);
    expect(suffixFireMatches.every((p) => p.side === 'suffix')).toBe(true);

    const prefixLifeMatches = previews.filter((p) => matchesEssenceSearch(p, 'prefix life'));
    expect(prefixLifeMatches.length).toBeGreaterThan(0);
    expect(prefixLifeMatches.every((p) => p.side === 'prefix')).toBe(true);
  });
});

describe('resolveOmenLiveNote & resolveLeagueItemInfo (Omens and Leagues clarity)', () => {
  it('identifies the exact lowest-iLvl modifier targeted by Omen of Whittling on a Rare item', () => {
    const whittling = phase2.omens.find((o) => o.key === 'whittling')!;
    const highMod = Object.values(helmetClass.mods).find((m) => m.side === 'prefix' && m.reqLevel >= 60)!;
    const lowMod = Object.values(helmetClass.mods).find((m) => m.side === 'suffix' && m.reqLevel <= 20)!;

    const item = createItemFromBase(warmongerGreathelm, 82, manifest.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'rare';
    item.prefixes = [{ uid: 'p1', modId: highMod.id, values: [highMod.stats[0]?.min ?? 1], fractured: false, favorite: false }];
    item.suffixes = [{ uid: 's1', modId: lowMod.id, values: [lowMod.stats[0]?.min ?? 1], fractured: false, favorite: false }];

    const note = resolveOmenLiveNote(
      whittling,
      item,
      helmetClass.mods,
      helmetClass.implicitMods,
      helmetClass.statsEn,
      helmetClass.statsEs,
    );
    expect(note).not.toBeNull();
    expect(note!.summaryKey).toBe('tray.omens.live.whittlingExact');
    expect(note!.summaryParams?.ilvl).toBe(lowMod.reqLevel);
    expect(note!.targetModText?.en.length).toBeGreaterThan(3);
  });

  it('reports accepted item classes and current-base match for Well of Souls bones and Conquerors items', () => {
    const jawbone = phase2.leagueItems.find((l) => l.targetSlot === 'weapon')!;
    const rib = phase2.leagueItems.find((l) => l.targetSlot === 'armour')!;
    const bloodvial = phase2.leagueItems.find((l) => l.action === 'bloodvial')!;

    const jawOnHelm = resolveLeagueItemInfo(jawbone, warmongerGreathelm);
    const jawOnSword = resolveLeagueItemInfo(jawbone, armingLongsword);
    expect(jawOnHelm.matchesCurrentBase).toBe(false);
    expect(jawOnSword.matchesCurrentBase).toBe(true);
    expect(jawOnSword.actionSummaryKey).toBe('tray.leagues.action.desecrate');

    const ribOnHelm = resolveLeagueItemInfo(rib, warmongerGreathelm);
    expect(ribOnHelm.matchesCurrentBase).toBe(true);
    expect(ribOnHelm.slotLabelKey).toBe('tray.leagues.slot.armour');

    const vialInfo = resolveLeagueItemInfo(bloodvial, warmongerGreathelm);
    expect(vialInfo.actionSummaryKey).toBe('tray.leagues.action.bloodvial');
  });
});
