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
  adaptRouteFromCurrentItem,
  analyzeNextSteps,
  collectRelevantPriceTools,
  detectRouteDeviation,
  diagnoseItem,
  evaluateStepBreakEven,
  planCraftFromScratch,
  resolveStepHighlightTargets,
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

  it('resolves actionable highlightTargets per step type (Essence, Exalted+Omen with active Omen clearing, Well bone, and dynamic Quality/Sockets/Runes filtering)', () => {
    const swordPrefs = pickModsByLevel(swordClass, 'prefix');
    const swordSuffs = pickModsByLevel(swordClass, 'suffix');
    const desecratedMod = Object.values(phase2.desecratedMods).find((m) => m.side === 'prefix')!;
    const lifeMod = Object.values(swordClass.mods).find(
      (m) => m.side === 'suffix' && m.modTags.includes('speed'),
    ) ?? swordSuffs[swordSuffs.length - 1];

    const targetSword: Item = {
      uid: 'target-hl-sword',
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
          modId: lifeMod.id,
          values: lifeMod.stats.map((s) => s.max),
          fractured: false,
          favorite: false,
        },
      ],
      patch: manifest.patch,
    };

    const plan = planCraftFromScratch(
      targetSword,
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
    const rec = plan.routes.find((r) => r.id === 'recommended')!;
    const endgame = plan.routes.find((r) => r.id === 'endgame')!;

    // 1. Essence step resolves exact Essence ID, tab='essences', and subTier on the Magic practice base
    const essStep = rec.steps.find((s) => s.stepKind === 'essence')!;
    expect(essStep).toBeDefined();
    const essTargetsMagic = resolveStepHighlightTargets(
      essStep,
      rec.practiceItem,
      longswordBase,
      { manifest, phase2 },
      [],
    );
    expect(essTargetsMagic).toHaveLength(1);
    expect(essTargetsMagic[0].tab).toBe('essences');
    expect(essTargetsMagic[0].kind).toBe('essence');
    expect(essTargetsMagic[0].subTier).toBe(essStep.essenceTier);

    // 2. Endgame directed Exaltation: highlights Omen + Exalted Orb, and hides Omen once active!
    const endExaltStep = endgame.steps.find((s) => s.id === 'end-directed-exalt')!;
    const rareItem: Item = { ...rec.practiceItem, rarity: 'rare' };
    const beforeOmen = resolveStepHighlightTargets(
      endExaltStep,
      rareItem,
      longswordBase,
      { manifest, phase2 },
      [],
    );
    expect(beforeOmen.some((t) => t.kind === 'omen' && t.tab === 'omens')).toBe(true);
    expect(beforeOmen.some((t) => t.kind === 'orb' && t.tab === 'orbs')).toBe(true);

    const activeOmenKey = endExaltStep.omenKeys![0];
    const afterOmen = resolveStepHighlightTargets(
      endExaltStep,
      rareItem,
      longswordBase,
      { manifest, phase2 },
      [activeOmenKey],
    );
    expect(afterOmen.some((t) => t.kind === 'omen' && t.key === activeOmenKey)).toBe(false);
    expect(afterOmen.some((t) => t.kind === 'orb' && t.tab === 'orbs')).toBe(true);

    // 3. Well of Souls step highlights exact compatible weapon Jawbone in Leagues tab
    const wellStep = rec.steps.find((s) => s.stepKind === 'well-of-souls')!;
    const wellTargets = resolveStepHighlightTargets(
      wellStep,
      rareItem,
      longswordBase,
      { manifest, phase2 },
      [],
    );
    expect(wellTargets.some((t) => t.tab === 'leagues' && t.key.includes('jawbone'))).toBe(true);

    // 4. Finish-quality step highlights ONLY what is still missing on the piece
    const finishStep = rec.steps.find((s) => s.stepKind === 'finish-quality')!;
    // Missing quality (0/20) & missing socket (0/1), no open empty rune socket yet
    const q0s0 = resolveStepHighlightTargets(
      finishStep,
      { ...rareItem, quality: 0, sockets: 0, socketedAugments: [] },
      longswordBase,
      { manifest, phase2 },
      [],
    );
    expect(q0s0.map((t) => t.id)).toContain('quality:blacksmiths_whetstone');
    expect(q0s0.map((t) => t.id)).toContain('quality:artificers_orb');
    expect(q0s0.map((t) => t.id)).not.toContain('augment:compatible');

    // Quality maxed (20/20), socket open (1/1) but empty -> ONLY compatible runes highlighted
    const q20s1Empty = resolveStepHighlightTargets(
      finishStep,
      { ...rareItem, quality: 20, sockets: 1, socketedAugments: [null] },
      longswordBase,
      { manifest, phase2 },
      [],
    );
    expect(q20s1Empty.map((t) => t.id)).toEqual(['augment:compatible']);

    // Quality maxed, socket filled -> zero highlights remaining
    const q20s1Filled = resolveStepHighlightTargets(
      finishStep,
      { ...rareItem, quality: 20, sockets: 1, socketedAugments: ['rune_iron'] },
      longswordBase,
      { manifest, phase2 },
      [],
    );
    expect(q20s1Filled).toHaveLength(0);
  });

  it('detects harmless_out_of_order, deviated (with reason), and corrupted_terminal actions, and adapts the route dynamically from currentItem', () => {
    const swordPrefs = pickModsByLevel(swordClass, 'prefix');
    const swordSuffs = pickModsByLevel(swordClass, 'suffix');
    const desecratedMod = Object.values(phase2.desecratedMods).find((m) => m.side === 'prefix')!;

    const targetSword: Item = {
      uid: 'target-dev-sword',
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
      targetSword,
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
    const rec = plan.routes.find((r) => r.id === 'recommended')!;
    const essStep = rec.steps.find((s) => s.stepKind === 'essence')!;
    const magicPractice = rec.practiceItem;

    // 1. Harmless out-of-order: applying Whetstone while on Step 2 (Essence)
    const harmless = detectRouteDeviation({
      activeStep: essStep,
      allSteps: rec.steps,
      checkedIds: { [rec.steps[0].id]: true },
      action: { kind: 'tool', tool: { kind: 'quality', key: 'blacksmiths_whetstone' } },
      prevItem: magicPractice,
      nextItem: { ...magicPractice, quality: 5 },
      base: longswordBase,
      ctx: { manifest, phase2 },
      lang: 'en',
    });
    expect(harmless.status).toBe('harmless_out_of_order');

    // 2. Deviated: applying Regal Orb instead of recommended Essence
    const regaledRare: Item = {
      ...magicPractice,
      rarity: 'rare',
      prefixes: [
        ...magicPractice.prefixes,
        {
          uid: 'low-junk',
          modId: swordPrefs[0].id,
          values: swordPrefs[0].stats.map((s) => s.min),
          fractured: false,
          favorite: false,
        },
      ],
    };
    const deviated = detectRouteDeviation({
      activeStep: essStep,
      allSteps: rec.steps,
      checkedIds: { [rec.steps[0].id]: true },
      action: { kind: 'tool', tool: { kind: 'orb', key: 'regal' } },
      prevItem: magicPractice,
      nextItem: regaledRare,
      base: longswordBase,
      ctx: { manifest, phase2 },
      lang: 'en',
    });
    expect(deviated.status).toBe('deviated');
    expect(deviated.reasonKey).toBe('advisor.deviation.reason.usedOrbInsteadOfEssence');
    expect(translate('en', deviated.reasonKey!, deviated.reasonParams)).toContain('Regal Orb');
    expect(translate('es', deviated.reasonKey!, deviated.reasonParams)).not.toMatch(/\{[a-zA-Z0-9_]+\}/);

    // 3. Corrupted terminal: applying Vaal Orb before final step
    const corruptedEarly = detectRouteDeviation({
      activeStep: essStep,
      allSteps: rec.steps,
      checkedIds: { [rec.steps[0].id]: true },
      action: { kind: 'tool', tool: { kind: 'orb', key: 'vaal' } },
      prevItem: magicPractice,
      nextItem: { ...magicPractice, corrupted: true },
      base: longswordBase,
      ctx: { manifest, phase2 },
      lang: 'en',
    });
    expect(corruptedEarly.status).toBe('corrupted_terminal');
    expect(corruptedEarly.reasonKey).toBe('advisor.deviation.reason.corruptedEarly');

    // 4. Dynamic route adaptation from regaledRare (has low-ilvl dead mod) inserts Whittling + Chaos recovery
    //    and preserves Step 1 & Essence step as completed without erasing the piece
    const adapted = adaptRouteFromCurrentItem(regaledRare, targetSword, rec, {
      base: longswordBase,
      ctx: {
        manifest,
        classData: swordClass,
        corruptedData,
        phase2,
        weightMode: 'estimated',
      },
      lang: 'en',
    });
    expect(adapted.adapted).toBe(true);
    expect(adapted.checkedIds[rec.steps[0].id]).toBe(true);
    expect(adapted.checkedIds[essStep.id]).toBe(true);
    const recovery = adapted.route.steps.find((s) => s.stepKind === 'recovery');
    expect(recovery).toBeDefined();
    expect(recovery?.highlightTargets.some((t) => t.id === 'omen:whittling')).toBe(true);
    expect(recovery?.highlightTargets.some((t) => t.id === 'orb:chaos')).toBe(true);
  });
});
