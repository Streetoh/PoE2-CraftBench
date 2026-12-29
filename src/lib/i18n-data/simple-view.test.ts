import { describe, expect, it } from 'vitest';
import baBasesRaw from '../../../public/data/1.0.1.2.2/bases/body-armour.json';
import baModsRaw from '../../../public/data/1.0.1.2.2/mods/body-armour.json';
import baStatsEn from '../../../public/data/1.0.1.2.2/i18n/stats.body-armour.en.json';
import baStatsEs from '../../../public/data/1.0.1.2.2/i18n/stats.body-armour.es.json';
import thsBasesRaw from '../../../public/data/1.0.1.2.2/bases/two-hand-sword.json';
import thsModsRaw from '../../../public/data/1.0.1.2.2/mods/two-hand-sword.json';
import thsStatsEn from '../../../public/data/1.0.1.2.2/i18n/stats.two-hand-sword.en.json';
import thsStatsEs from '../../../public/data/1.0.1.2.2/i18n/stats.two-hand-sword.es.json';
import phase2Raw from '../../../public/data/1.0.1.2.2/phase2.json';
import type { AugmentMeta, BaseItem, ClassData, Item, ModDef, Phase2Data, StatIndex } from '../data/types';
import { parseItemTextWithData } from '../io/item-parser';
import { renderModLinesWithRanges } from './render';
import {
  buildSimpleExplicitLineEntries,
  buildSimpleExplicitLines,
  buildSimpleRuneLines,
  resolveSimpleLinePreview,
} from './simple-view';

const baBases = baBasesRaw.bases as BaseItem[];
const baClassData: ClassData = {
  classMeta: {
    slug: 'body-armour',
    itemClass: 'Body Armour',
    category: 'armour',
    label: { en: 'Body Armour', es: 'Armadura corporal' },
    sockets: 2,
    affixLimits: { prefix: 3, suffix: 3 },
    baseCount: baBases.length,
    modCount: Object.keys(baModsRaw.mods).length,
  },
  bases: baBases,
  implicitMods: baBasesRaw.implicitMods as Record<string, ModDef>,
  mods: baModsRaw.mods as Record<string, ModDef>,
  statsEn: baStatsEn as StatIndex,
  statsEs: baStatsEs as StatIndex,
};

const thsBases = thsBasesRaw.bases as BaseItem[];
const phase2 = phase2Raw as unknown as Phase2Data;

describe('Simple View Stat Aggregation (PoE 2 no-Alt tooltip)', () => {
  it('aggregates Dread Cloak — Dastard Armour hybrids into clean summed Simple lines while preserving Advanced breakdown', () => {
    const base = baBases.find((b) => b.name.en === 'Dastard Armour')!;
    const paste = [
      'Item Class: Body Armour',
      'Rarity: Rare',
      'Dread Cloak',
      'Dastard Armour',
      '--------',
      'Armour: 513 (augmented)',
      'Evasion Rating: 467 (augmented)',
      '--------',
      'Requires: Level 65, 67 Str, 67 Dex',
      '--------',
      'Item Level: 67',
      '--------',
      '{ Implicit Modifier }',
      '+78(60-80) to maximum Life (implicit)',
      '--------',
      '{ Prefix Modifier "Warrior\'s" (Tier: 3) — Defences, Armour, Evasion }',
      '+28(24-32) to Armour',
      '+27(22-29) to Evasion Rating',
      '32(27-32)% increased Armour and Evasion',
      '{ Prefix Modifier "Flexible" (Tier: 6) — Defences, Armour, Evasion }',
      '+58(47-71) to Armour',
      '+51(42-64) to Evasion Rating',
      '{ Suffix Modifier "of the Maelstrom" (Tier: 3) — Elemental, Lightning, Resistance }',
      '+34(31-35)% to Lightning Resistance',
      '{ Suffix Modifier "of the Walrus" (Tier: 4) — Elemental, Cold, Resistance }',
      '+30(26-30)% to Cold Resistance',
    ].join('\n');

    const parsed = parseItemTextWithData(paste, base, baClassData, null, phase2);
    expect(parsed.ok).toBe(true);
    expect(parsed.unresolvedLines).toEqual([]);
    const item = parsed.item!;

    const allMods: Record<string, ModDef> = {
      ...baClassData.implicitMods,
      ...baClassData.mods,
      ...phase2.desecratedMods,
      ...phase2.conquerorsMods,
    };

    // 1. Simple mode: exact aggregated PoE 2 tooltip lines (no ranges, no Tiers)
    const simpleLines = buildSimpleExplicitLines(item, allMods, baClassData.statsEn, 'en');
    expect(simpleLines.map((l) => l.text)).toEqual([
      '+86 to Armour',
      '+78 to Evasion Rating',
      '32% increased Armour and Evasion',
      '+30% to Cold Resistance',
      '+34% to Lightning Resistance',
    ]);
    expect(simpleLines.every((l) => l.tone === 'normal')).toBe(true);
    expect(simpleLines.every((l) => !/\(\d+-\d+\)/.test(l.text))).toBe(true);

    // 2. Advanced mode: original 2 hybrid prefixes + 2 suffixes remain completely intact
    expect(item.prefixes).toHaveLength(2);
    expect(item.suffixes).toHaveLength(2);
    const p1Adv = renderModLinesWithRanges(
      item.prefixes[0],
      allMods[item.prefixes[0].modId],
      'en',
      baClassData.statsEn,
    );
    expect(p1Adv).toContain('+28(24-32) to Armour');
    expect(p1Adv).toContain('+27(22-29) to Evasion Rating');
    expect(p1Adv).toContain('32(27-32)% increased Armour and Evasion');

    const p2Adv = renderModLinesWithRanges(
      item.prefixes[1],
      allMods[item.prefixes[1].modId],
      'en',
      baClassData.statsEn,
    );
    expect(p2Adv).toEqual(['+58(47-71) to Armour', '+51(42-64) to Evasion Rating']);
  });

  it('sums raw decimal index_handlers stats (per_minute /60) before formatting without rounding drift', () => {
    const regenModA: ModDef = {
      id: 'RegenA',
      side: 'suffix',
      family: 'LifeRegen',
      groups: ['LifeRegen'],
      reqLevel: 40,
      stats: [{ id: 'base_life_regeneration_rate_per_minute', min: 200, max: 300 }],
      weights: [],
      genWeights: [],
      addsTags: [],
      modTags: ['life'],
      name: { en: 'A', es: 'A' },
      text: { en: '(3.3-5) Life Regeneration per second', es: '' },
    };
    const regenModB: ModDef = { ...regenModA, id: 'RegenB' };
    const item: Item = {
      uid: 'i-regen',
      baseId: baBases[0].id,
      classSlug: 'body-armour',
      ilvl: 60,
      rarity: 'rare',
      corrupted: false,
      mirrored: false,
      quality: 0,
      sockets: 0,
      socketedAugments: [],
      affixLimits: { prefix: 3, suffix: 3 },
      implicits: [],
      corruptedImplicits: [],
      prefixes: [],
      suffixes: [
        { uid: 's1', modId: 'RegenA', values: [264], fractured: false, favorite: false }, // 4.4/s
        { uid: 's2', modId: 'RegenB', values: [186], fractured: false, favorite: false }, // 3.1/s
      ],
      patch: '1.0.1.2.2',
    };

    const lines = buildSimpleExplicitLines(
      item,
      { RegenA: regenModA, RegenB: regenModB },
      baClassData.statsEn,
      'en',
    );
    // (264 + 186) / 60 = 450 / 60 = 7.5 Life Regeneration per second
    expect(lines).toEqual([{ text: '7.5 Life Regeneration per second', tone: 'normal' }]);
  });

  it('sums weapon min-max flat damage pairs accurately (min+min and max+max)', () => {
    const flatPhysModA: ModDef = (thsModsRaw.mods as Record<string, ModDef>).LocalAddedPhysicalDamageTwoHand4;
    const flatPhysModB: ModDef = { ...flatPhysModA, id: 'FlatPhysBonus' };
    const item: Item = {
      uid: 'i-sword',
      baseId: thsBases[0].id,
      classSlug: 'two-hand-sword',
      ilvl: 65,
      rarity: 'rare',
      corrupted: false,
      mirrored: false,
      quality: 0,
      sockets: 2,
      socketedAugments: [
        'Metadata/Items/SoulCores/RuneEnhance',
        'Metadata/Items/SoulCores/RuneEnhanceLesser',
      ],
      affixLimits: { prefix: 3, suffix: 3 },
      implicits: [],
      corruptedImplicits: [],
      prefixes: [
        { uid: 'p1', modId: flatPhysModA.id, values: [10, 24], fractured: false, favorite: false },
        { uid: 'p2', modId: flatPhysModB.id, values: [6, 14], fractured: false, favorite: false },
      ],
      suffixes: [],
      patch: '1.0.1.2.2',
    };

    const lines = buildSimpleExplicitLines(
      item,
      { [flatPhysModA.id]: flatPhysModA, [flatPhysModB.id]: flatPhysModB },
      thsStatsEn as StatIndex,
      'en',
    );
    expect(lines).toEqual([{ text: 'Adds 16 to 38 Physical Damage', tone: 'normal' }]);

    // Also verify rune aggregation (16% + 14% -> 30% increased Physical Damage)
    const augMap = new Map<string, AugmentMeta>(phase2.augments.map((a) => [a.id, a]));
    const runeLines = buildSimpleRuneLines(item, thsBases[0], augMap, 'en');
    expect(runeLines).toEqual(['30% increased Physical Damage']);
  });

  it('keeps Fractured, CoW/Forgemark, and Desecrated lines visually separated from standard blue lines', () => {
    const mods = baModsRaw.mods as Record<string, ModDef>;
    const item: Item = {
      uid: 'i-tones',
      baseId: baBases[0].id,
      classSlug: 'body-armour',
      ilvl: 70,
      rarity: 'rare',
      corrupted: false,
      mirrored: false,
      quality: 0,
      sockets: 0,
      socketedAugments: [],
      affixLimits: { prefix: 3, suffix: 3 },
      implicits: [],
      corruptedImplicits: [],
      prefixes: [
        { uid: 'p1', modId: 'LocalBaseArmourAndEvasionRating3', values: [50, 45], fractured: false, favorite: false },
        { uid: 'p2', modId: 'LocalIncreasedArmourAndEvasionAndBase4', values: [30, 25, 22], fractured: true, favorite: false },
      ],
      suffixes: [
        { uid: 's1', modId: 'ColdResist5', values: [30], fractured: true, conqueror: true, forgemark: true, favorite: false },
        { uid: 's2', modId: 'LightningResist6', values: [34], fractured: false, desecrated: true, favorite: false },
      ],
      patch: '1.0.1.2.2',
    };

    const lines = buildSimpleExplicitLines(item, mods, baClassData.statsEn, 'en');
    // Standard blue bucket has +50 Armour / +45 Evasion (NOT merged with fractured gold bucket!)
    expect(lines.filter((l) => l.tone === 'normal').map((l) => l.text)).toEqual([
      '+50 to Armour',
      '+45 to Evasion Rating',
    ]);
    // Fractured gold bucket keeps its own lines intact
    expect(lines.filter((l) => l.tone === 'fractured').map((l) => l.text)).toEqual([
      '+25 to Armour',
      '+22 to Evasion Rating',
      '30% increased Armour and Evasion',
    ]);
    // CoW/Forgemark locked keeps cow-locked tone
    expect(lines.filter((l) => l.tone === 'cow-locked').map((l) => l.text)).toEqual([
      '+30% to Cold Resistance',
    ]);
    // Desecrated keeps desecrated tone
    expect(lines.filter((l) => l.tone === 'desecrated').map((l) => l.text)).toEqual([
      '+34% to Lightning Resistance',
    ]);
  });

  it('tracks contributing sourceUids and resolves Simple View risk previews (17% single, combined stacked risk, Whittling, Protected, Vaal)', () => {
    const mods = baModsRaw.mods as Record<string, ModDef>;
    const item: Item = {
      uid: 'i-risk-simple',
      baseId: baBases[0].id,
      classSlug: 'body-armour',
      ilvl: 78,
      rarity: 'rare',
      corrupted: false,
      mirrored: false,
      quality: 0,
      sockets: 0,
      socketedAugments: [],
      affixLimits: { prefix: 3, suffix: 3 },
      implicits: [],
      corruptedImplicits: [],
      prefixes: [
        { uid: 'p1', modId: 'LocalBaseArmourAndEvasionRating3', values: [50, 45], fractured: false, favorite: false },
        { uid: 'p2', modId: 'LocalIncreasedArmourAndEvasionAndBase4', values: [30, 25, 22], fractured: false, favorite: false },
      ],
      suffixes: [
        { uid: 's1', modId: 'ColdResist5', values: [30], fractured: false, favorite: false },
        { uid: 's2', modId: 'LightningResist6', values: [34], fractured: true, favorite: false },
      ],
      patch: '1.0.1.2.2',
    };

    const entries = buildSimpleExplicitLineEntries(item, mods, baClassData.statsEn, 'en');
    const armourLine = entries.find((e) => e.text === '+75 to Armour')!;
    const coldLine = entries.find((e) => e.text === '+30% to Cold Resistance')!;
    const fracturedLightLine = entries.find((e) => e.text === '+34% to Lightning Resistance')!;

    expect(armourLine.sourceUids.sort()).toEqual(['p1', 'p2']);
    expect(coldLine.sourceUids).toEqual(['s1']);
    expect(fracturedLightLine.sourceUids).toEqual(['s2']);

    // Chaos Orb preview: 1/3 each on p1, p2, s1; s2 protected
    const chaosLines = {
      p1: { kind: 'remove' as const, p: 1 / 6 },
      p2: { kind: 'remove' as const, p: 1 / 6 },
      s1: { kind: 'remove' as const, p: 1 / 6 },
      s2: { kind: 'protected' as const },
    };

    // Single-mod line keeps exact 1/6 (~17%) risk
    const coldPrev = resolveSimpleLinePreview(coldLine.sourceUids, chaosLines);
    expect(coldPrev).toEqual({ kind: 'remove', p: 1 / 6 });

    // Stacked 2-mod Armour line sums mutually exclusive removal risk -> 2/6 (~33%)
    const armourPrev = resolveSimpleLinePreview(armourLine.sourceUids, chaosLines);
    expect(armourPrev?.kind).toBe('remove');
    if (armourPrev?.kind === 'remove') {
      expect(armourPrev.p).toBeCloseTo(2 / 6, 5);
    }

    // Fractured line resolves to protected
    expect(resolveSimpleLinePreview(fracturedLightLine.sourceUids, chaosLines)).toEqual({
      kind: 'protected',
    });

    // Whittling guaranteed takes priority on merged line
    const whittlingPrev = resolveSimpleLinePreview(['p1', 'p2'], {
      p1: { kind: 'remove', p: 1, guaranteed: true },
      p2: { kind: 'protected', byOmen: true },
    });
    expect(whittlingPrev).toEqual({ kind: 'remove', p: 1, guaranteed: true });

    // Vaal risk resolves cleanly
    expect(
      resolveSimpleLinePreview(['s1'], { s1: { kind: 'vaal-risk' } }),
    ).toEqual({ kind: 'vaal-risk' });
  });
});
