import { describe, expect, it } from 'vitest';
import baBasesRaw from '../../../public/data/1.0.1.2.2/bases/body-armour.json';
import baModsRaw from '../../../public/data/1.0.1.2.2/mods/body-armour.json';
import baStatsEn from '../../../public/data/1.0.1.2.2/i18n/stats.body-armour.en.json';
import baStatsEs from '../../../public/data/1.0.1.2.2/i18n/stats.body-armour.es.json';
import glBasesRaw from '../../../public/data/1.0.1.2.2/bases/gloves.json';
import glModsRaw from '../../../public/data/1.0.1.2.2/mods/gloves.json';
import glStatsEn from '../../../public/data/1.0.1.2.2/i18n/stats.gloves.en.json';
import glStatsEs from '../../../public/data/1.0.1.2.2/i18n/stats.gloves.es.json';
import thsBasesRaw from '../../../public/data/1.0.1.2.2/bases/two-hand-sword.json';
import thsModsRaw from '../../../public/data/1.0.1.2.2/mods/two-hand-sword.json';
import thsStatsEn from '../../../public/data/1.0.1.2.2/i18n/stats.two-hand-sword.en.json';
import thsStatsEs from '../../../public/data/1.0.1.2.2/i18n/stats.two-hand-sword.es.json';
import phase2Raw from '../../../public/data/1.0.1.2.2/phase2.json';
import type { BaseItem, ClassData, ModDef, Phase2Data, StatIndex } from '../data/types';
import { createItemFromBase } from '../engine/currency';
import { computeDisplayStats } from '../engine/stats';
import { buildTierLookup } from '../engine/tiers';
import { renderModLinesWithRanges } from '../i18n-data/render';
import { exportItemToText, findBaseFromPasteText, parseItemTextWithData } from './item-parser';

const bases = baBasesRaw.bases as BaseItem[];
const classData: ClassData = {
  classMeta: {
    slug: 'body-armour',
    itemClass: 'Body Armour',
    category: 'armour',
    label: { en: 'Body Armour', es: 'Armadura corporal' },
    sockets: 2,
    affixLimits: { prefix: 3, suffix: 3 },
    baseCount: bases.length,
    modCount: Object.keys(baModsRaw.mods).length,
  },
  bases,
  implicitMods: baBasesRaw.implicitMods as Record<string, ModDef>,
  mods: baModsRaw.mods as Record<string, ModDef>,
  statsEn: baStatsEn as StatIndex,
  statsEs: baStatsEs as StatIndex,
};

const gloveBases = glBasesRaw.bases as BaseItem[];
const glovesClassData: ClassData = {
  classMeta: {
    slug: 'gloves',
    itemClass: 'Gloves',
    category: 'armour',
    label: { en: 'Gloves', es: 'Guantes' },
    sockets: 1,
    affixLimits: { prefix: 3, suffix: 3 },
    baseCount: gloveBases.length,
    modCount: Object.keys(glModsRaw.mods).length,
  },
  bases: gloveBases,
  implicitMods: glBasesRaw.implicitMods as Record<string, ModDef>,
  mods: glModsRaw.mods as Record<string, ModDef>,
  statsEn: glStatsEn as StatIndex,
  statsEs: glStatsEs as StatIndex,
};

const twoHandSwordBases = thsBasesRaw.bases as BaseItem[];
const twoHandSwordClassData: ClassData = {
  classMeta: {
    slug: 'two-hand-sword',
    itemClass: 'Two Hand Sword',
    category: 'weapons2h',
    label: { en: 'Two Hand Sword', es: 'Espada de 2M' },
    sockets: 2,
    affixLimits: { prefix: 3, suffix: 3 },
    baseCount: twoHandSwordBases.length,
    modCount: Object.keys(thsModsRaw.mods).length,
  },
  bases: twoHandSwordBases,
  implicitMods: thsBasesRaw.implicitMods as Record<string, ModDef>,
  mods: thsModsRaw.mods as Record<string, ModDef>,
  statsEn: thsStatsEn as StatIndex,
  statsEs: thsStatsEs as StatIndex,
};

const phase2 = phase2Raw as unknown as Phase2Data;

describe('PoE 2 Ctrl+C / Ctrl+Alt+C Item Parser & Exporter (EN/ES)', () => {
  it('parses standard English Ctrl+C paste including quality, ilvl, sockets, rune, and partial unresolved line', () => {
    const base = bases.find((b) => b.name.en === 'Glorious Plate') ?? bases[0];
    const paste = [
      'Item Class: Body Armour',
      'Rarity: Rare',
      'Bramble Shell',
      base.name.en,
      '--------',
      'Quality: +20%',
      'Armour: 800',
      'Sockets: S S',
      'Item Level: 82',
      '--------',
      'Glacial Rune (rune)',
      '--------',
      '+108 to maximum Life (fractured)',
      '+42% to Fire Resistance',
      'Totally Fake Unknown Modifier Line +999',
    ].join('\n');

    const { base: detected, detectedLang } = findBaseFromPasteText(paste, bases);
    expect(detectedLang).toBe('en');
    expect(detected?.id).toBe(base.id);

    const res = parseItemTextWithData(paste, base, classData, null, phase2);
    expect(res.ok).toBe(true);
    expect(res.item?.rarity).toBe('rare');
    expect(res.item?.ilvl).toBe(82);
    expect(res.item?.quality).toBe(20);
    expect(res.item?.socketedAugments[0]).toBeTruthy();
    expect(res.item?.prefixes.some((r) => r.fractured)).toBe(true);
    expect(res.unresolvedLines).toHaveLength(1);
    expect(res.unresolvedLines[0]).toContain('Totally Fake Unknown Modifier Line +999');
    expect(res.verification?.ok).toBe(false);
    expect(res.verification?.recommendAdvancedCopy).toBe(true);
  });

  it('parses Spanish Ctrl+Alt+C advanced paste with inline ranges', () => {
    const base = bases.find((b) => b.name.en === 'Glorious Plate') ?? bases[0];
    const lifeMod = Object.values(classData.mods).find((m) => m.family === 'IncreasedLife' && m.side === 'prefix')!;
    const pasteEs = [
      'Clase de objeto: Armadura corporal',
      'Rareza: Raro',
      'Coraza Antigua',
      base.name.es,
      '--------',
      'Calidad: +15% (aumentado)',
      'Nivel de objeto: 78',
      '--------',
      '{ Modificador de Prefijo "Saludable" (Nivel: 1) }',
      `+${lifeMod.stats[0].max}(${lifeMod.stats[0].min}-${lifeMod.stats[0].max}) a la vida máxima`,
    ].join('\n');

    const { detectedLang } = findBaseFromPasteText(pasteEs, bases);
    expect(detectedLang).toBe('es');

    const res = parseItemTextWithData(pasteEs, base, classData, null, phase2);
    expect(res.ok).toBe(true);
    expect(res.item?.ilvl).toBe(78);
    expect(res.item?.quality).toBe(15);
  });

  it('round-trips exportItemToText -> parseItemTextWithData cleanly in EN', () => {
    const base = bases.find((b) => b.name.en === 'Glorious Plate') ?? bases[0];
    const lifeMod = Object.values(classData.mods).find((m) => m.family === 'IncreasedLife' && m.side === 'prefix')!;
    const item = createItemFromBase(base, 84, '1.0.1.2.2', { prefix: 3, suffix: 3 }, classData.implicitMods);
    item.rarity = 'rare';
    item.quality = 20;
    item.prefixes = [{ uid: 'p1', modId: lifeMod.id, values: [lifeMod.stats[0].max], fractured: true, favorite: false }];

    const text = exportItemToText(item, base, classData, null, phase2, 'en');
    const reparsed = parseItemTextWithData(text, base, classData, null, phase2);
    expect(reparsed.ok).toBe(true);
    expect(reparsed.item?.ilvl).toBe(84);
    expect(reparsed.item?.quality).toBe(20);
    expect(reparsed.item?.prefixes.length).toBe(1);
    expect(reparsed.item?.prefixes[0].fractured).toBe(true);
  });

  it('parses real PoE 2 Ctrl+Alt+C Glorious Plate with hybrid Armour+Life, Conqueror Life Regen (/60), implicit Glory, +18% quality, and +18% runes with 0 unresolved lines', () => {
    const base = bases.find((b) => b.name.en === 'Glorious Plate')!;
    const paste = [
      'Item Class: Body Armour',
      'Rarity: Rare',
      'Vortex Carapace',
      'Glorious Plate',
      '--------',
      'Quality: +18% (augmented)',
      'Armour: 985 (augmented)',
      '--------',
      'Requires: Level 61, 105 Str',
      '--------',
      'Sockets: S S',
      '--------',
      'Item Level: 61',
      '--------',
      '+18% to Fire Resistance (rune)',
      '+18% to Lightning Resistance (rune)',
      '--------',
      '{ Implicit Modifier }',
      'Skills generate 5(3-5) Glory when you Warcry (implicit)',
      '--------',
      '{ Prefix Modifier "Reinforced" (Tier: 4) — Defences, Armour }',
      '77(68-79)% increased Armour',
      '{ Prefix Modifier "Sturdy" (Tier: 3) — Life, Defences, Armour }',
      '30(27-32)% increased Armour',
      '+30(26-32) to Maximum Life',
      '{ Prefix Modifier "Rotund" (Tier: 7) — Life }',
      '+108(100-119) to Maximum Life',
      '{ Suffix Modifier "of the Starfish" (Tier: 8) — Life, CoW }',
      '4.4(4.1-6) Life Regeneration per second',
      '{ Suffix Modifier "of the Polar Bear" (Tier: 3) — Elemental, Cold, Resistance }',
      '+35(31-35)% to Cold Resistance',
      '{ Suffix Modifier "of the Wrestler" (Tier: 7) — Attribute }',
      '+10(9-12) to Strength',
    ].join('\n');

    const { base: detected } = findBaseFromPasteText(paste, bases);
    expect(detected?.id).toBe(base.id);

    const res = parseItemTextWithData(paste, base, classData, null, phase2);
    expect(res.ok).toBe(true);
    expect(res.unresolvedLines).toEqual([]);
    expect(res.item?.ilvl).toBe(61);
    expect(res.item?.quality).toBe(18);
    expect(res.item?.implicits).toHaveLength(1);
    expect(res.item?.implicits[0].values).toEqual([5]);
    expect(res.item?.prefixes).toHaveLength(3);
    expect(res.item?.suffixes).toHaveLength(3);

    // Exact +18% runes matched (Greater Desert Rune & Greater Storm Rune, NOT +10% Lesser)
    expect(res.item?.socketedAugments).toEqual([
      'Metadata/Items/SoulCores/RuneFireGreater',
      'Metadata/Items/SoulCores/RuneLightningGreater',
    ]);

    // Hybrid Armour + Life parsed as ONE single prefix with 2 values [30, 30]
    const hybrid = res.item!.prefixes.find((r) => r.modId === 'LocalIncreasedArmourAndLife4');
    expect(hybrid).toBeDefined();
    expect(hybrid?.values).toEqual([30, 30]);
    const tierLookup = buildTierLookup(classData.mods);
    expect(tierLookup.get('LocalIncreasedArmourAndLife4')?.tier).toBe(3);

    // Third prefix (+108 to maximum Life) preserved cleanly
    const life = res.item!.prefixes.find((r) => r.modId === 'IncreasedLife7');
    expect(life).toBeDefined();
    expect(life?.values).toEqual([108]);

    // Conqueror Life Regeneration scaled x60 (4.4 * 60 = 264) and round-trips to "4.4(4.1-6)"
    const regen = res.item!.suffixes.find((r) => r.modId === 'LifeRegeneration4');
    expect(regen).toBeDefined();
    expect(regen?.values).toEqual([264]);
    expect(regen?.conqueror).toBe(true);
    const renderedRegen = renderModLinesWithRanges(
      regen!,
      classData.mods[regen!.modId],
      'en',
      classData.statsEn,
    );
    expect(renderedRegen[0]).toBe('4.4(4.1-6) Life Regeneration per second');

    // Also test plain Ctrl+C (no `{ ... }` headers) merges the 2-line hybrid properly!
    const ctrlCPaste = paste
      .split('\n')
      .filter((l) => !l.startsWith('{'))
      .map((l) => l.replace(/(-?\d+(?:\.\d+)?)\([^)]+\)/g, '$1'))
      .join('\n');
    const resCtrlC = parseItemTextWithData(ctrlCPaste, base, classData, null, phase2);
    expect(resCtrlC.ok).toBe(true);
    expect(resCtrlC.unresolvedLines).toEqual([]);
    expect(resCtrlC.item?.prefixes).toHaveLength(3);
    expect(resCtrlC.item?.prefixes.some((r) => r.modId === 'LocalIncreasedArmourAndLife4')).toBe(true);
  });

  it('parses real PoE 2 Runeforged Hardened Bracers with Runic Ward 31, +14% Lightning Rune, Requires header, and Leech 8.11(8-8.9)% (T2) with 0 unresolved lines', () => {
    const base = gloveBases.find((b) => b.name.en === 'Hardened Bracers')!;
    const paste = [
      'Item Class: Gloves',
      'Rarity: Rare',
      'Storm Grip',
      'Runeforged Hardened Bracers',
      '--------',
      'Evasion Rating: 212 (augmented)',
      'Runic Ward: 31',
      '--------',
      'Requires: Level 54, 67 Dex',
      '--------',
      'Sockets: S',
      '--------',
      'Item Level: 58',
      '--------',
      '+14% to Lightning Resistance (rune)',
      '--------',
      '{ Suffix Modifier "of the Remora" (Tier: 2) — Life, Physical, Attack }',
      'Leech 8.11(8-8.9)% of Physical Attack Damage as Life',
    ].join('\n');

    const { base: detected } = findBaseFromPasteText(paste, gloveBases);
    expect(detected?.id).toBe(base.id);

    const res = parseItemTextWithData(paste, base, glovesClassData, null, phase2);
    expect(res.ok).toBe(true);
    expect(res.unresolvedLines).toEqual([]);
    expect(res.item?.ilvl).toBe(58);
    expect(res.item?.runicWard).toBe(31);
    expect(res.item?.socketedAugments).toEqual(['Metadata/Items/SoulCores/RuneLightning']);

    // Leech scaled x100 (8.11 -> 811) -> LifeLeech4 (T2 on gloves, range 800-890)
    expect(res.item?.suffixes).toHaveLength(1);
    const leech = res.item!.suffixes[0];
    expect(leech.modId).toBe('LifeLeech4');
    expect(leech.values).toEqual([811]);
    const gloveTiers = buildTierLookup(glovesClassData.mods);
    expect(gloveTiers.get('LifeLeech4')?.tier).toBe(2);

    const renderedLeech = renderModLinesWithRanges(
      leech,
      glovesClassData.mods[leech.modId],
      'en',
      glovesClassData.statsEn,
    );
    expect(renderedLeech[0]).toBe('Leech 8.11(8-8.9)% of Physical Attack Damage as Life');
  });

  it('parses literal Dread Cloak — Dastard Armour (3-line hybrid P1 in game order, 2-line hybrid P2, 2 suffixes, 1 implicit) with 0 unresolved lines and exact Armour 513 / Evasion 467', () => {
    const base = bases.find((b) => b.name.en === 'Dastard Armour')!;
    expect(base).toBeDefined();

    const makePaste = (p1Lines: string[]) =>
      [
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
        ...p1Lines,
        '{ Prefix Modifier "Flexible" (Tier: 6) — Defences, Armour, Evasion }',
        '+58(47-71) to Armour',
        '+51(42-64) to Evasion Rating',
        '{ Suffix Modifier "of the Maelstrom" (Tier: 3) — Elemental, Lightning, Resistance }',
        '+34(31-35)% to Lightning Resistance',
        '{ Suffix Modifier "of the Walrus" (Tier: 4) — Elemental, Cold, Resistance }',
        '+30(26-30)% to Cold Resistance',
      ].join('\n');

    // Test ALL 6 permutations of the 3-line hybrid P1 (starting with PoE 2's actual game order)
    const p1Permutations: string[][] = [
      ['+28(24-32) to Armour', '+27(22-29) to Evasion Rating', '32(27-32)% increased Armour and Evasion'],
      ['+28(24-32) to Armour', '32(27-32)% increased Armour and Evasion', '+27(22-29) to Evasion Rating'],
      ['+27(22-29) to Evasion Rating', '+28(24-32) to Armour', '32(27-32)% increased Armour and Evasion'],
      ['+27(22-29) to Evasion Rating', '32(27-32)% increased Armour and Evasion', '+28(24-32) to Armour'],
      ['32(27-32)% increased Armour and Evasion', '+28(24-32) to Armour', '+27(22-29) to Evasion Rating'],
      ['32(27-32)% increased Armour and Evasion', '+27(22-29) to Evasion Rating', '+28(24-32) to Armour'],
    ];

    const allMods = {
      ...classData.implicitMods,
      ...classData.mods,
      ...phase2.desecratedMods,
      ...phase2.conquerorsMods,
      ...phase2.essenceSpecialMods,
    };

    for (const perm of p1Permutations) {
      const paste = makePaste(perm);
      const { base: detected } = findBaseFromPasteText(paste, bases);
      expect(detected?.id).toBe(base.id);

      const res = parseItemTextWithData(paste, base, classData, null, phase2);
      expect(res.ok).toBe(true);
      expect(res.unresolvedLines).toEqual([]);
      expect(res.verification?.ok).toBe(true);
      expect(res.verification?.discrepancies).toEqual([]);
      expect(res.item?.ilvl).toBe(67);
      expect(res.item?.implicits).toHaveLength(1);
      expect(res.item?.implicits[0].values).toEqual([78]);
      expect(res.item?.prefixes).toHaveLength(2);
      expect(res.item?.suffixes).toHaveLength(2);

      const p1 = res.item!.prefixes[0];
      expect(p1.modId).toBe('LocalIncreasedArmourAndEvasionAndBase4');
      expect(p1.values).toEqual([32, 28, 27]);

      const p2 = res.item!.prefixes[1];
      expect(p2.modId).toBe('LocalBaseArmourAndEvasionRating3');
      expect(p2.values).toEqual([58, 51]);

      const stats = computeDisplayStats(res.item!, base, allMods);
      expect(stats.armour?.value).toBe(513);
      expect(stats.evasion?.value).toBe(467);
    }
  });

  it('triggers Layer 2 post-import verification alert and diagnostic report whenever game stats or mod counts mismatch', () => {
    const base = bases.find((b) => b.name.en === 'Dastard Armour')!;
    const badPaste = [
      'Item Class: Body Armour',
      'Rarity: Rare',
      'Dread Cloak',
      'Dastard Armour',
      '--------',
      'Armour: 513 (augmented)',
      'Evasion Rating: 467 (augmented)',
      '--------',
      'Item Level: 67',
      '--------',
      '{ Prefix Modifier "UnknownMystery" (Tier: 1) }',
      '+999(900-999) to Quantum Flux Capacitor',
      '{ Prefix Modifier "Flexible" (Tier: 6) }',
      '+58(47-71) to Armour',
      '+51(42-64) to Evasion Rating',
    ].join('\n');

    const res = parseItemTextWithData(badPaste, base, classData, null, phase2);
    expect(res.ok).toBe(true);
    expect(res.unresolvedLines).toHaveLength(1);
    expect(res.unresolvedLines[0]).toContain('Quantum Flux Capacitor');
    expect(res.verification?.ok).toBe(false);
    expect(res.verification?.discrepancies.some((d) => d.field === 'armour' && d.expected === '513' && d.actual === '361')).toBe(true);
    expect(res.verification?.discrepancies.some((d) => d.field === 'evasion' && d.expected === '467' && d.actual === '327')).toBe(true);
    expect(res.verification?.discrepancies.some((d) => d.field === 'prefixes' && d.expected === '2' && d.actual === '1')).toBe(true);
    expect(res.verification?.diagnosticReport).toContain('Armour: Game=513 vs Imported=361');
    expect(res.verification?.diagnosticReport).toContain('Evasion Rating: Game=467 vs Imported=327');
  });

  it('parses Horror Beak — Arming Longsword with "You cannot use this item" + extra separator, summed 30% Iron Runes, Desecrated/CoW mods, and exact weapon Phys 124-266 / Lightning 3-39', () => {
    const allBases = [...bases, ...gloveBases, ...twoHandSwordBases];
    const paste = [
      'Item Class: Two Hand Swords',
      'Rarity: Rare',
      'You cannot use this item. Its stats will be ignored',
      '--------',
      'Horror Beak',
      'Arming Longsword',
      '--------',
      'Quality: +20% (augmented)',
      'Physical Damage: 124-266 (augmented)',
      'Lightning Damage: 3-39 (lightning)',
      'Critical Hit Chance: 5.00%',
      'Attacks per Second: 1.20',
      'Weapon Range: 1.6 metres',
      '--------',
      'Requires: Level 45, 78 (unmet) Str, 56 Dex',
      '--------',
      'Sockets: S S',
      '--------',
      'Item Level: 55',
      '--------',
      '30% increased Physical Damage (rune)',
      '--------',
      '{ Prefix Modifier "Tempered" (Tier: 6) — Damage, Physical, Attack }',
      'Adds 10(10-16) to 24(18-28) Physical Damage',
      '{ Prefix Modifier "Crackling" (Tier: 8) — Damage, Elemental, Lightning, Attack }',
      'Adds 3(1-3) to 39(28-40) Lightning Damage',
      '{ Prefix Modifier "Heavy" (Tier: 7) — Damage, Physical, Attack, Desecrated }',
      '55(50-64)% increased Physical Damage',
      '{ Suffix Modifier "of the Lynx" (Tier: 6) — Attribute, CoW }',
      '+14(13-16) to Dexterity (fractured)',
      '{ Suffix Modifier "of the Leech" (Tier: 7) — Life }',
      'Gain 9(7-9) Life per Enemy Killed',
      '{ Suffix Modifier "of Ruin" (Tier: 4) — Critical }',
      '+14(14-16)% to Critical Damage Bonus',
      '--------',
      'Equipped: Weapon Set I',
    ].join('\n');

    const { base: detected, detectedLang } = findBaseFromPasteText(paste, allBases);
    expect(detectedLang).toBe('en');
    expect(detected?.name.en).toBe('Arming Longsword');
    expect(detected?.classSlug).toBe('two-hand-sword');

    const res = parseItemTextWithData(paste, detected!, twoHandSwordClassData, null, phase2);
    expect(res.ok).toBe(true);
    expect(res.unresolvedLines).toEqual([]);
    expect(res.verification?.ok).toBe(true);
    expect(res.verification?.discrepancies).toEqual([]);
    expect(res.item?.quality).toBe(20);
    expect(res.item?.ilvl).toBe(55);
    expect(res.item?.reqs).toEqual({ level: 45, str: 78, dex: 56, int: 0 });
    expect(res.item?.sockets).toBe(2);
    // 30% increased Physical Damage (rune) decomposed into 16% Iron Rune + 14% Lesser Iron Rune
    expect(res.item?.socketedAugments).toHaveLength(2);
    expect(res.item?.socketedAugments).toContain('Metadata/Items/SoulCores/RuneEnhance');
    expect(res.item?.socketedAugments).toContain('Metadata/Items/SoulCores/RuneEnhanceLesser');

    expect(res.item?.prefixes).toHaveLength(3);
    expect(res.item?.suffixes).toHaveLength(3);
    expect(res.item?.prefixes.some((r) => r.desecrated && r.values[0] === 55)).toBe(true);
    const cowDex = res.item?.suffixes.find((r) => r.values[0] === 14 && r.conqueror);
    expect(cowDex).toBeDefined();
    expect(cowDex?.conqueror).toBe(true);
    expect(cowDex?.fractured).toBe(false);
    expect(cowDex?.forgemark).toBe(true);

    const augMap = new Map(phase2.augments.map((a) => [a.id, a]));
    const allMods = {
      ...twoHandSwordClassData.implicitMods,
      ...twoHandSwordClassData.mods,
      ...phase2.desecratedMods,
      ...phase2.conquerorsMods,
      ...phase2.essenceSpecialMods,
    };
    const stats = computeDisplayStats(res.item!, detected!, allMods, augMap);
    expect(stats.physDamage?.min).toBe(124);
    expect(stats.physDamage?.max).toBe(266);
    expect(stats.lightningDamage?.min).toBe(3);
    expect(stats.lightningDamage?.max).toBe(39);
    expect(stats.critChance?.value).toBe(5);
    expect(stats.aps?.value).toBe(1.2);
  });

  it('detects base and parses cleanly when Spanish "No puedes usar este objeto" warning adds an extra separator before name and base', () => {
    const allBases = [...bases, ...gloveBases, ...twoHandSwordBases];
    const pasteEs = [
      'Clase de objeto: Espadas a dos manos',
      'Rareza: Raro',
      'No puedes usar este objeto. Sus estadísticas serán ignoradas',
      '--------',
      'Pico del Horror',
      'Espada larga armada',
      '--------',
      'Calidad: +20% (aumentado)',
      'Daño físico: 124-266 (aumentado)',
      'Daño de rayo: 3-39 (rayo)',
      'Probabilidad de impacto crítico: 5.00%',
      'Ataques por segundo: 1.20',
      '--------',
      'Requiere: Nivel 45, 52 Fue, 37 Des',
      '--------',
      'Engarces: S S',
      '--------',
      'Nivel de objeto: 55',
      '--------',
      'Daño físico aumentado un 30% (runa)',
      '--------',
      '{ Modificador de Prefijo "Templado" (Nivel: 6) }',
      'Agrega de 10(10-16) a 24(18-28) de daño físico',
      '{ Modificador de Prefijo "Chispeante" (Nivel: 8) }',
      'Agrega de 3(1-3) a 39(28-40) de daño de rayo',
      '{ Modificador de Prefijo "Pesado" (Nivel: 7) — Profanado }',
      'Daño físico aumentado un 55(50-64)%',
      '--------',
      'Equipado: Conjunto de armas I',
    ].join('\n');

    const { base: detected, detectedLang } = findBaseFromPasteText(pasteEs, allBases);
    expect(detectedLang).toBe('es');
    expect(detected?.name.en).toBe('Arming Longsword');
    expect(detected?.classSlug).toBe('two-hand-sword');

    const res = parseItemTextWithData(pasteEs, detected!, twoHandSwordClassData, null, phase2);
    expect(res.ok).toBe(true);
    expect(res.unresolvedLines).toEqual([]);
    expect(res.verification?.ok).toBe(true);
    expect(res.item?.prefixes).toHaveLength(3);
    expect(res.item?.name).toBe('Pico del Horror');
    expect(res.item?.socketedAugments).toContain('Metadata/Items/SoulCores/RuneEnhance');
    expect(res.item?.socketedAugments).toContain('Metadata/Items/SoulCores/RuneEnhanceLesser');
  });

  it('preserves Rare proper item.name (Dread Cloak for Dastard Armour, Horror Beak for Arming Longsword) and round-trips it on export', () => {
    const dastard = bases.find((b) => b.name.en === 'Dastard Armour')!;
    const pasteDreadCloak = [
      'Item Class: Body Armours',
      'Rarity: Rare',
      'Dread Cloak',
      'Dastard Armour',
      '--------',
      'Item Level: 67',
      '--------',
      '+48 to maximum Life',
    ].join('\n');

    const res = parseItemTextWithData(pasteDreadCloak, dastard, classData, null, phase2);
    expect(res.ok).toBe(true);
    expect(res.item?.rarity).toBe('rare');
    expect(res.item?.name).toBe('Dread Cloak');

    const exported = exportItemToText(res.item!, dastard, classData, null, phase2, 'en');
    expect(exported).toContain('Rarity: Rare\nDread Cloak\nDastard Armour');

    const pasteNormal = [
      'Item Class: Body Armours',
      'Rarity: Normal',
      'Dastard Armour',
      '--------',
      'Item Level: 67',
    ].join('\n');
    const normalRes = parseItemTextWithData(pasteNormal, dastard, classData, null, phase2);
    expect(normalRes.ok).toBe(true);
    expect(normalRes.item?.name).toBeUndefined();
  });
});
