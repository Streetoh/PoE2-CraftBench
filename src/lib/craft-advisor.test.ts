import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { translate } from '../i18n/translate';
import type {
  ClassData,
  CorruptedData,
  Item,
  Manifest,
  Phase2Data,
} from './data/types';
import {
  analyzeNextSteps,
  collectRelevantPriceTools,
  diagnoseItem,
  evaluateStepBreakEven,
  planCraftFromScratch,
  type AdvisorToolChip,
} from './craft-advisor';

const DATA_DIR = path.resolve(process.cwd(), 'public/data/1.0.1.2.2');

function loadJson<T>(rel: string): T {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, rel), 'utf8')) as T;
}

const manifest = loadJson<Manifest>('manifest.json');
const corruptedData = loadJson<CorruptedData>('corrupted.json');
const phase2 = loadJson<Phase2Data>('phase2.json');

function loadClassFixture(slug: string): ClassData {
  const classMeta = manifest.classes.find((c) => c.slug === slug)!;
  const basesPayload = loadJson<{ bases: ClassData['bases']; implicitMods: ClassData['implicitMods'] }>(
    `bases/${slug}.json`,
  );
  const modsPayload = loadJson<{ mods: ClassData['mods'] }>(`mods/${slug}.json`);
  const statsEn = loadJson<ClassData['statsEn']>(`i18n/stats.${slug}.en.json`);
  const statsEs = loadJson<ClassData['statsEs']>(`i18n/stats.${slug}.es.json`);
  return {
    classMeta,
    bases: basesPayload.bases,
    implicitMods: basesPayload.implicitMods,
    mods: modsPayload.mods,
    statsEn,
    statsEs,
  };
}

const bodyClass = loadClassFixture('body-armour');
const swordClass = loadClassFixture('one-hand-sword');

const dastardBase =
  bodyClass.bases.find((b) => b.name.en === 'Dastard Armour') ?? bodyClass.bases[0];
const longswordBase =
  swordClass.bases.find((b) => b.name.en === 'Arming Longsword') ?? swordClass.bases[0];

function pickModsByLevel(cls: ClassData, side: 'prefix' | 'suffix') {
  return Object.values(cls.mods)
    .filter((m) => m.side === side && m.reqLevel > 0)
    .sort((a, b) => a.reqLevel - b.reqLevel);
}

describe('Craft Advisor deterministic engine (RePoE PoE 2)', () => {
  it('calculates optimal minimum ilvl and detects unwanted higher-ilvl tier pool reduction', () => {
    const lowPref = pickModsByLevel(bodyClass, 'prefix').find((m) => m.reqLevel <= 45)!;
    const lowSuff = pickModsByLevel(bodyClass, 'suffix').find((m) => m.reqLevel <= 50)!;

    const overleveledItem: Item = {
      uid: 'item-ilvl-test',
      name: 'Dread Cloak',
      baseId: dastardBase.id,
      baseName: dastardBase.name,
      classSlug: dastardBase.classSlug,
      ilvl: 86,
      rarity: 'rare',
      corrupted: false,
      mirrored: false,
      quality: 20,
      sockets: 2,
      socketedAugments: [null, null],
      affixLimits: { prefix: 3, suffix: 3 },
      implicits: [],
      corruptedImplicits: [],
      prefixes: [
        { uid: 'p1', modId: lowPref.id, values: lowPref.stats.map((s) => s.min), fractured: false, favorite: false },
      ],
      suffixes: [
        { uid: 's1', modId: lowSuff.id, values: lowSuff.stats.map((s) => s.min), fractured: false, favorite: false },
      ],
      patch: manifest.patch,
    };

    const diag = diagnoseItem(overleveledItem, dastardBase, {
      manifest,
      classData: bodyClass,
      corruptedData,
      phase2,
      weightMode: 'estimated',
    });

    const expectedOptimal = Math.max(dastardBase.dropLevel, lowPref.reqLevel, lowSuff.reqLevel);
    expect(diag.optimalIlvl).toBe(expectedOptimal);
    expect(diag.ilvlOverleveled).toBe(true);
    expect(diag.eliminatedTiersCount).toBeGreaterThan(0);
  });

  it('plans Fractured + Desecrated weapon (Horror Beak — Arming Longsword): starts fractured, reserves Well of Souls slot, suggests weapon bone', () => {
    const swordPrefs = pickModsByLevel(swordClass, 'prefix');
    const swordSuffs = pickModsByLevel(swordClass, 'suffix');
    const desecratedMod = Object.values(phase2.desecratedMods).find((m) => m.side === 'prefix')!;

    const horrorBeak: Item = {
      uid: 'horror-beak',
      name: 'Horror Beak',
      baseId: longswordBase.id,
      baseName: longswordBase.name,
      classSlug: longswordBase.classSlug,
      ilvl: 82,
      rarity: 'rare',
      corrupted: false,
      mirrored: false,
      quality: 20,
      sockets: 1,
      socketedAugments: [null],
      affixLimits: { prefix: 3, suffix: 3 },
      implicits: [],
      corruptedImplicits: [],
      prefixes: [
        {
          uid: 'fp1',
          modId: swordPrefs[swordPrefs.length - 1].id,
          values: swordPrefs[swordPrefs.length - 1].stats.map((s) => s.max),
          fractured: true,
          favorite: true,
        },
        {
          uid: 'dp2',
          modId: desecratedMod.id,
          values: desecratedMod.stats.map((s) => s.max),
          fractured: false,
          favorite: false,
          desecrated: true,
        },
      ],
      suffixes: [
        {
          uid: 's1',
          modId: swordSuffs[swordSuffs.length - 1].id,
          values: swordSuffs[swordSuffs.length - 1].stats.map((s) => s.max),
          fractured: false,
          favorite: false,
        },
      ],
      patch: manifest.patch,
    };

    const plan = planCraftFromScratch(
      horrorBeak,
      longswordBase,
      {
        manifest,
        classData: swordClass,
        corruptedData,
        phase2,
        weightMode: 'estimated',
      },
      'en',
    );

    expect(plan.diagnosis.fracturedMod?.uid).toBe('fp1');
    expect(plan.diagnosis.desecratedMod?.uid).toBe('dp2');
    expect(plan.diagnosis.compatibleBone?.key).toContain('jawbone');
    expect(plan.routes.length).toBeGreaterThanOrEqual(2);

    const rec = plan.routes.find((r) => r.id === 'recommended')!;
    expect(rec.steps[0].id).toBe('rec-base-fractured');
    expect(rec.steps.some((s) => s.id === 'rec-fill-reserve-desecrated')).toBe(true);
    expect(rec.steps.some((s) => s.id === 'rec-well-of-souls')).toBe(true);
    // Practice starting base locks the fractured mod ready for bench practice
    expect(rec.practiceItem.prefixes.some((r) => r.fractured && r.modId === horrorBeak.prefixes[0].modId)).toBe(true);

    // Every rendered title/why/risk/bailout across all routes must have zero uninterpolated placeholders (EN + ES)
    for (const lang of ['en', 'es'] as const) {
      const langPlan = planCraftFromScratch(
        horrorBeak,
        longswordBase,
        {
          manifest,
          classData: swordClass,
          corruptedData,
          phase2,
          weightMode: 'estimated',
        },
        lang,
      );
      for (const route of langPlan.routes) {
        for (const st of route.steps) {
          expect(translate(lang, st.titleKey, st.titleParams)).not.toMatch(/\{[a-zA-Z0-9_]+\}/);
          expect(translate(lang, st.whyKey, st.whyParams)).not.toMatch(/\{[a-zA-Z0-9_]+\}/);
          if (st.riskKey) {
            expect(translate(lang, st.riskKey, st.riskParams)).not.toMatch(/\{[a-zA-Z0-9_]+\}/);
          }
          if (st.bailout) {
            expect(translate(lang, st.bailout.conditionKey, st.bailout.conditionParams)).not.toMatch(/\{[a-zA-Z0-9_]+\}/);
            expect(translate(lang, st.bailout.adviceKey, st.bailout.adviceParams)).not.toMatch(/\{[a-zA-Z0-9_]+\}/);
          }
        }
      }
    }
  });

  it('includes early bail-out checkpoints and computes deterministic avgAttempts & break-even (currency-only, priced threshold, continue vs volume-craft)', () => {
    const prefs = pickModsByLevel(bodyClass, 'prefix');
    const suffs = pickModsByLevel(bodyClass, 'suffix');

    const targetRare: Item = {
      uid: 'target-bailout',
      name: 'Woe Shell',
      baseId: dastardBase.id,
      baseName: dastardBase.name,
      classSlug: dastardBase.classSlug,
      ilvl: 82,
      rarity: 'rare',
      corrupted: false,
      mirrored: false,
      quality: 20,
      sockets: 2,
      socketedAugments: [null, null],
      affixLimits: { prefix: 3, suffix: 3 },
      implicits: [],
      corruptedImplicits: [],
      prefixes: [
        { uid: 'p1', modId: prefs[prefs.length - 1].id, values: prefs[prefs.length - 1].stats.map((s) => s.max), fractured: false, favorite: false },
        { uid: 'p2', modId: prefs[Math.max(0, prefs.length - 4)].id, values: prefs[Math.max(0, prefs.length - 4)].stats.map((s) => s.max), fractured: false, favorite: false },
      ],
      suffixes: [
        { uid: 's1', modId: suffs[suffs.length - 1].id, values: suffs[suffs.length - 1].stats.map((s) => s.max), fractured: false, favorite: false },
      ],
      patch: manifest.patch,
    };

    const unpricedPlan = planCraftFromScratch(
      targetRare,
      dastardBase,
      {
        manifest,
        classData: bodyClass,
        corruptedData,
        phase2,
        weightMode: 'estimated',
      },
      'en',
    );

    // Budget and Recommended routes both expose early bail-out checkpoints
    const budgetRoute = unpricedPlan.routes.find((r) => r.id === 'budget')!;
    const recRoute = unpricedPlan.routes.find((r) => r.id === 'recommended')!;
    expect(budgetRoute.steps.some((s) => Boolean(s.bailout))).toBe(true);
    expect(recRoute.steps.some((s) => Boolean(s.bailout))).toBe(true);

    // Endgame Whittling step computes real avgAttempts and currency-only break-even when unpriced
    const endgameRoute = unpricedPlan.routes.find((r) => r.id === 'endgame')!;
    const whittlingStep = endgameRoute.steps.find((s) => s.id === 'end-whittling')!;
    expect(whittlingStep.costEstimate).toBeDefined();
    expect(whittlingStep.costEstimate?.mode).toBe('currency-only');
    expect(whittlingStep.costEstimate!.avgAttempts).toBeGreaterThanOrEqual(1);
    expect(whittlingStep.costEstimate?.formattedCurrencyCost.en).toContain('Omen of Whittling');
    expect(whittlingStep.costEstimate?.formattedCurrencyCost.es).toContain('Augurio de tallado');

    // Relevant price tools collector captures step currencies cleanly
    const relevantTools = collectRelevantPriceTools(unpricedPlan.routes, []);
    expect(relevantTools.some((c) => c.id === 'omen:whittling')).toBe(true);
    expect(relevantTools.some((c) => c.id === 'orb:chaos')).toBe(true);

    // Direct break-even formula check: p = 0.2 -> avgAttempts = 5
    const mockTools: AdvisorToolChip[] = [
      { id: 'omen:whittling', name: { en: 'Omen of Whittling', es: 'Omen of Whittling' }, icon: '', kind: 'omen' },
      { id: 'orb:chaos', name: { en: 'Chaos Orb', es: 'Chaos Orb' }, icon: '', kind: 'orb' },
    ];
    const noPrice = evaluateStepBreakEven(mockTools, 0.2);
    expect(noPrice.avgAttempts).toBe(5);
    expect(noPrice.mode).toBe('currency-only');

    const pricedNoBase = evaluateStepBreakEven(mockTools, 0.2, {
      unit: 'div',
      currencyPrices: { 'omen:whittling': 2, 'orb:chaos': 0.1 },
    });
    expect(pricedNoBase.mode).toBe('priced-threshold');
    expect(pricedNoBase.expectedTotalCost).toBe(10.5);

    const verdictVolume = evaluateStepBreakEven(mockTools, 0.2, {
      unit: 'div',
      currencyPrices: { 'omen:whittling': 2, 'orb:chaos': 0.1 },
      basePrice: 3, // 10.5 Div > 3 Div -> Better to Volume Craft
    });
    expect(verdictVolume.mode).toBe('verdict');
    expect(verdictVolume.verdict).toBe('volume-craft');

    const verdictContinue = evaluateStepBreakEven(mockTools, 0.2, {
      unit: 'div',
      currencyPrices: { 'omen:whittling': 2, 'orb:chaos': 0.1 },
      basePrice: 25, // 10.5 Div <= 25 Div -> Better to continue
    });
    expect(verdictContinue.mode).toBe('verdict');
    expect(verdictContinue.verdict).toBe('continue');
  });

  it('recommends discarding & restarting on a fresh base (Volume Craft) as priority #1 in Next Step for an unfractured item with bad mods', () => {
    const prefs = pickModsByLevel(bodyClass, 'prefix');
    const suffs = pickModsByLevel(bodyClass, 'suffix');

    const brickedItem: Item = {
      uid: 'bricked-rare',
      name: 'Blight Garb',
      baseId: dastardBase.id,
      baseName: dastardBase.name,
      classSlug: dastardBase.classSlug,
      ilvl: 82,
      rarity: 'rare',
      corrupted: false,
      mirrored: false,
      quality: 20,
      sockets: 2,
      socketedAugments: [null, null],
      affixLimits: { prefix: 3, suffix: 3 },
      implicits: [],
      corruptedImplicits: [],
      prefixes: [
        { uid: 'ok-p1', modId: prefs[prefs.length - 1].id, values: prefs[prefs.length - 1].stats.map((s) => s.max), fractured: false, favorite: true },
        { uid: 'bad-p2', modId: prefs[0].id, values: prefs[0].stats.map((s) => s.min), fractured: false, favorite: false },
      ],
      suffixes: [
        { uid: 'bad-s1', modId: suffs[0].id, values: suffs[0].stats.map((s) => s.min), fractured: false, favorite: false },
        { uid: 'bad-s2', modId: suffs[1].id, values: suffs[1].stats.map((s) => s.min), fractured: false, favorite: false },
      ],
      patch: manifest.patch,
    };

    const res = analyzeNextSteps(
      brickedItem,
      dastardBase,
      {
        manifest,
        classData: bodyClass,
        corruptedData,
        phase2,
        weightMode: 'estimated',
      },
      'es',
      {
        keepUids: new Set(['ok-p1']),
        replaceUids: new Set(['bad-p2', 'bad-s1', 'bad-s2']),
      },
    );

    expect(res.steps[0].kind).toBe('volume-craft');
    expect(res.steps[0].titleKey).toBe('advisor.next.volumeCraft.title');
    expect(res.steps[0].freshBaseAction).toBeDefined();
    expect(res.steps[0].freshBaseAction?.item.rarity).toBe('normal');
    expect(res.steps[0].freshBaseAction?.item.prefixes).toHaveLength(0);
    expect(res.steps[0].freshBaseAction?.item.ilvl).toBe(82);
  });

  it('detects and recommends Omen of Whittling + Chaos Orb naming the exact lowest-ilvl unwanted mod in Next Step mode', () => {
    const prefs = pickModsByLevel(bodyClass, 'prefix');
    const suffs = pickModsByLevel(bodyClass, 'suffix');
    const highPref = prefs[prefs.length - 1];
    const highSuff = suffs[suffs.length - 1];
    const lowUnwantedSuff = suffs.find((m) => m.reqLevel <= 10 && m.id !== highSuff.id)!;

    const midCraft: Item = {
      uid: 'mid-craft',
      name: 'Woe Shell',
      baseId: dastardBase.id,
      baseName: dastardBase.name,
      classSlug: dastardBase.classSlug,
      ilvl: 82,
      rarity: 'rare',
      corrupted: false,
      mirrored: false,
      quality: 20,
      sockets: 2,
      socketedAugments: [null, null],
      affixLimits: { prefix: 3, suffix: 3 },
      implicits: [],
      corruptedImplicits: [],
      prefixes: [
        { uid: 'keep-p1', modId: highPref.id, values: highPref.stats.map((s) => s.max), fractured: false, favorite: true },
      ],
      suffixes: [
        { uid: 'keep-s1', modId: highSuff.id, values: highSuff.stats.map((s) => s.max), fractured: false, favorite: true },
        { uid: 'bad-s2', modId: lowUnwantedSuff.id, values: lowUnwantedSuff.stats.map((s) => s.min), fractured: false, favorite: false },
      ],
      patch: manifest.patch,
    };

    const res = analyzeNextSteps(
      midCraft,
      dastardBase,
      {
        manifest,
        classData: bodyClass,
        corruptedData,
        phase2,
        weightMode: 'estimated',
      },
      'es',
      {
        keepUids: new Set(['keep-p1', 'keep-s1']),
        replaceUids: new Set(['bad-s2']),
      },
    );

    const whittling = res.steps.find((s) => s.kind === 'whittling');
    expect(whittling).toBeDefined();
    expect(whittling?.titleKey).toBe('advisor.next.whittlingExact.title');
    expect(whittling?.titleParams?.ilvl).toBe(lowUnwantedSuff.reqLevel);
    expect(String(whittling?.titleParams?.mod ?? '').length).toBeGreaterThan(3);
    expect(whittling?.pickup?.omenKeys).toEqual(['whittling']);
    expect(whittling?.pickup?.tool).toEqual({ kind: 'orb', key: 'chaos' });
    expect(whittling?.costEstimate).toBeDefined();
    expect(whittling?.costEstimate!.avgAttempts).toBeGreaterThanOrEqual(1);
    expect(whittling?.costEstimate?.perAttemptTools.some((c) => c.id === 'omen:whittling')).toBe(true);
  });

  it('places Vaal Orb strictly as the final step with danger risk when target has corrupted enchantment or +1 extra socket', () => {
    const corrEnchant = Object.values(corruptedData.mods)[0];
    const pref = pickModsByLevel(bodyClass, 'prefix')[0];

    const vaalTarget: Item = {
      uid: 'vaal-target',
      name: 'Ruin Mantle',
      baseId: dastardBase.id,
      baseName: dastardBase.name,
      classSlug: dastardBase.classSlug,
      ilvl: 82,
      rarity: 'rare',
      corrupted: true,
      mirrored: false,
      quality: 20,
      sockets: dastardBase.maxSockets + 1, // +1 extra socket beyond max normal!
      socketedAugments: [null, null, null],
      affixLimits: { prefix: 3, suffix: 3 },
      implicits: [],
      corruptedImplicits: [
        { uid: 'ci1', modId: corrEnchant.id, values: corrEnchant.stats.map((s) => s.max), fractured: false, favorite: false },
      ],
      prefixes: [
        { uid: 'p1', modId: pref.id, values: pref.stats.map((s) => s.max), fractured: false, favorite: false },
      ],
      suffixes: [],
      patch: manifest.patch,
    };

    const plan = planCraftFromScratch(
      vaalTarget,
      dastardBase,
      {
        manifest,
        classData: bodyClass,
        corruptedData,
        phase2,
        weightMode: 'estimated',
      },
      'en',
    );

    expect(plan.diagnosis.hasCorruptedEnchant).toBe(true);
    expect(plan.diagnosis.hasExtraSocket).toBe(true);
    expect(plan.diagnosis.requiresVaalFinal).toBe(true);

    for (const route of plan.routes) {
      const lastStep = route.steps[route.steps.length - 1];
      expect(lastStep.id).toContain('vaal');
      expect(lastStep.riskTone).toBe('danger');
      expect(lastStep.tools.some((t) => t.id === 'orb:vaal')).toBe(true);
    }
  });

  it('returns only a locked warning without invalid actions when the current bench item is already Corrupted', () => {
    const corruptedBenchItem: Item = {
      uid: 'already-corrupted',
      name: 'Brick Coat',
      baseId: dastardBase.id,
      baseName: dastardBase.name,
      classSlug: dastardBase.classSlug,
      ilvl: 82,
      rarity: 'rare',
      corrupted: true,
      mirrored: false,
      quality: 10,
      sockets: 1,
      socketedAugments: [null],
      affixLimits: { prefix: 3, suffix: 3 },
      implicits: [],
      corruptedImplicits: [],
      prefixes: [],
      suffixes: [],
      patch: manifest.patch,
    };

    const res = analyzeNextSteps(
      corruptedBenchItem,
      dastardBase,
      {
        manifest,
        classData: bodyClass,
        corruptedData,
        phase2,
        weightMode: 'estimated',
      },
      'en',
    );

    expect(res.steps).toHaveLength(1);
    expect(res.steps[0].kind).toBe('locked');
    expect(res.steps[0].titleKey).toBe('advisor.next.corrupted.title');
    expect(res.steps[0].pickup).toBeUndefined();
  });
});
