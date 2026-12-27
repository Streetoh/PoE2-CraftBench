import type { TranslationKey } from '../i18n/locales/en';
import type {
  AffixSide,
  BaseItem,
  BenchTool,
  ClassData,
  CorruptedData,
  CurrencyKey,
  CurrencyMeta,
  EssenceMeta,
  Item,
  LeagueItemMeta,
  LocalizedText,
  Manifest,
  ModDef,
  ModRoll,
  OmenKey,
  OmenMeta,
  Phase2Data,
  QualityCurrencyMeta,
  WeightMode,
} from './data/types';
import { canApplyQualityCurrency, getMaxQuality } from './engine/augments-quality';
import { createItemFromBase, nextUid } from './engine/currency';
import { resolveEssenceMod } from './engine/essences';
import { matchesLeagueSlot } from './engine/leagues';
import { resolveChaosRemovalTargets } from './engine/omens';
import { computeModPool } from './engine/pool';
import { buildTierLookup } from './engine/tiers';
import { renderModLines } from './i18n-data/render';

export type AdvisorTabId = 'orbs' | 'omens' | 'essences' | 'sockets' | 'leagues';

export type AdvisorPriceUnit = 'div' | 'ex';

export interface AdvisorPriceConfig {
  unit: AdvisorPriceUnit;
  currencyPrices: Record<string, number>;
  basePrice?: number;
}

export const ADVISOR_PRICES_STORAGE_KEY = 'poe2bench:advisor_prices_v1';

export const DEFAULT_ADVISOR_PRICES: AdvisorPriceConfig = {
  unit: 'div',
  currencyPrices: {},
  basePrice: undefined,
};

export function loadAdvisorPrices(): AdvisorPriceConfig {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_ADVISOR_PRICES, currencyPrices: {} };
    }
    const raw = window.localStorage.getItem(ADVISOR_PRICES_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ADVISOR_PRICES, currencyPrices: {} };
    const parsed = JSON.parse(raw) as Partial<AdvisorPriceConfig>;
    const unit: AdvisorPriceUnit = parsed.unit === 'ex' ? 'ex' : 'div';
    const currencyPrices: Record<string, number> = {};
    if (parsed.currencyPrices && typeof parsed.currencyPrices === 'object') {
      for (const [k, v] of Object.entries(parsed.currencyPrices)) {
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
          currencyPrices[k] = v;
        }
      }
    }
    const basePrice =
      typeof parsed.basePrice === 'number' && Number.isFinite(parsed.basePrice) && parsed.basePrice > 0
        ? parsed.basePrice
        : undefined;
    return { unit, currencyPrices, basePrice };
  } catch {
    return { ...DEFAULT_ADVISOR_PRICES, currencyPrices: {} };
  }
}

export function saveAdvisorPrices(cfg: AdvisorPriceConfig): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(ADVISOR_PRICES_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage quota / private mode errors
  }
}

export function formatAdvisorNumber(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (n >= 100) return String(Math.round(n));
  if (n >= 10) {
    const r = Math.round(n * 10) / 10;
    return Number.isInteger(r) ? String(r) : r.toFixed(1);
  }
  if (n >= 1) {
    const r = Math.round(n * 10) / 10;
    return Number.isInteger(r) ? String(r) : r.toFixed(1);
  }
  const r = Math.round(n * 100) / 100;
  return String(r);
}

export function advisorUnitLabel(unit: AdvisorPriceUnit): string {
  return unit === 'div' ? 'Div' : 'Ex';
}

export interface AdvisorToolChip {
  id: string;
  name: LocalizedText;
  icon: string;
  remoteIcon?: string;
  badge?: 'G' | 'P';
  kind: 'orb' | 'omen' | 'essence' | 'quality' | 'league';
}

export interface StepCurrencyUnitCost {
  chip: AdvisorToolChip;
  expectedCount: number;
}

export type BreakEvenVerdict = 'continue' | 'volume-craft';

export interface StepCostEstimate {
  hitProbability: number;
  avgAttempts: number;
  perAttemptTools: AdvisorToolChip[];
  currencyCosts: StepCurrencyUnitCost[];
  formattedCurrencyCost: LocalizedText;
  priceUnit: AdvisorPriceUnit;
  expectedTotalCost?: number;
  basePrice?: number;
  mode: 'currency-only' | 'priced-threshold' | 'verdict';
  verdict?: BreakEvenVerdict;
}

export interface StepBailoutCheckpoint {
  conditionKey: TranslationKey;
  conditionParams?: Record<string, string | number>;
  adviceKey: TranslationKey;
  adviceParams?: Record<string, string | number>;
}

/**
 * Pure deterministic break-even & expected-attempts evaluator.
 * Computes E = 1 / p in currency units, optional Div/Ex total threshold, and Continue vs. Volume Craft verdict.
 */
export function evaluateStepBreakEven(
  perAttemptTools: AdvisorToolChip[],
  hitProbability: number,
  prices?: AdvisorPriceConfig,
): StepCostEstimate {
  const safeProb = Math.min(1, Math.max(0.005, Number.isFinite(hitProbability) ? hitProbability : 0.1));
  const avgAttempts = Math.max(1, Math.round((1 / safeProb) * 10) / 10);
  const currencyCosts: StepCurrencyUnitCost[] = perAttemptTools.map((chip) => ({
    chip,
    expectedCount: avgAttempts,
  }));
  const countStr = formatAdvisorNumber(avgAttempts);
  const formattedCurrencyCost: LocalizedText = {
    en: currencyCosts.map((c) => `~${countStr}× ${c.chip.name.en}`).join(' + '),
    es: currencyCosts.map((c) => `~${countStr}× ${c.chip.name.es}`).join(' + '),
  };

  const priceUnit: AdvisorPriceUnit = prices?.unit === 'ex' ? 'ex' : 'div';
  let perAttemptPrice = 0;
  if (prices?.currencyPrices) {
    for (const tool of perAttemptTools) {
      const p = prices.currencyPrices[tool.id];
      if (typeof p === 'number' && Number.isFinite(p) && p > 0) {
        perAttemptPrice += p;
      }
    }
  }

  if (perAttemptPrice <= 0) {
    return {
      hitProbability: safeProb,
      avgAttempts,
      perAttemptTools,
      currencyCosts,
      formattedCurrencyCost,
      priceUnit,
      mode: 'currency-only',
    };
  }

  const rawTotal = perAttemptPrice * avgAttempts;
  const expectedTotalCost =
    rawTotal >= 1 ? Math.round(rawTotal * 10) / 10 : Math.round(rawTotal * 100) / 100;
  const basePrice =
    typeof prices?.basePrice === 'number' && Number.isFinite(prices.basePrice) && prices.basePrice > 0
      ? prices.basePrice
      : undefined;

  if (basePrice !== undefined) {
    return {
      hitProbability: safeProb,
      avgAttempts,
      perAttemptTools,
      currencyCosts,
      formattedCurrencyCost,
      priceUnit,
      expectedTotalCost,
      basePrice,
      mode: 'verdict',
      verdict: expectedTotalCost > basePrice ? 'volume-craft' : 'continue',
    };
  }

  return {
    hitProbability: safeProb,
    avgAttempts,
    perAttemptTools,
    currencyCosts,
    formattedCurrencyCost,
    priceUnit,
    expectedTotalCost,
    mode: 'priced-threshold',
  };
}

export interface AdvisorPickupAction {
  tool: BenchTool;
  tab: AdvisorTabId;
  omenKeys?: OmenKey[];
}

export interface AnalyzedMod {
  uid: string;
  modId: string;
  side: AffixSide;
  reqLevel: number;
  tier?: number;
  totalTiers?: number;
  fractured: boolean;
  desecrated: boolean;
  conqueror: boolean;
  essence: boolean;
  favorite: boolean;
  text: LocalizedText;
  family: string;
  modTags: string[];
  estimatedProb: number;
  matchingEssences: EssenceMeta[];
}

export interface ItemDiagnosis {
  base: BaseItem;
  currentIlvl: number;
  optimalIlvl: number;
  ilvlOverleveled: boolean;
  eliminatedTiersCount: number;
  rarity: Item['rarity'];
  corrupted: boolean;
  mirrored: boolean;
  prefixes: AnalyzedMod[];
  suffixes: AnalyzedMod[];
  openPrefixes: number;
  openSuffixes: number;
  fracturedMod: AnalyzedMod | null;
  desecratedMod: AnalyzedMod | null;
  conquerorMods: AnalyzedMod[];
  compatibleBone: LeagueItemMeta | null;
  compatibleCowBloodvial: LeagueItemMeta | null;
  compatibleCowForgemark: LeagueItemMeta | null;
  qualityCurrency: QualityCurrencyMeta | null;
  artificerCurrency: QualityCurrencyMeta | null;
  currentQuality: number;
  maxNormalQuality: number;
  missingQuality: number;
  currentSockets: number;
  maxNormalSockets: number;
  missingSockets: number;
  hasCorruptedEnchant: boolean;
  hasExtraSocket: boolean;
  hasOverQuality: boolean;
  requiresVaalFinal: boolean;
  bestEssenceAnchor: { mod: AnalyzedMod; essence: EssenceMeta } | null;
}

export interface CraftRouteStep {
  id: string;
  stepNumber: number;
  titleKey: TranslationKey;
  titleParams?: Record<string, string | number>;
  whyKey: TranslationKey;
  whyParams?: Record<string, string | number>;
  riskKey?: TranslationKey;
  riskParams?: Record<string, string | number>;
  riskTone?: 'warn' | 'danger';
  tools: AdvisorToolChip[];
  bailout?: StepBailoutCheckpoint;
  costEstimate?: StepCostEstimate;
}

export interface CraftRoute {
  id: 'recommended' | 'budget' | 'endgame';
  titleKey: TranslationKey;
  badgeKey: TranslationKey;
  summaryKey: TranslationKey;
  summaryParams?: Record<string, string | number>;
  steps: CraftRouteStep[];
  practiceItem: Item;
}

export interface NextStepRecommendation {
  id: string;
  priority: number;
  kind:
    | 'locked'
    | 'volume-craft'
    | 'quality'
    | 'socket'
    | 'upgrade'
    | 'whittling'
    | 'well-of-souls'
    | 'directed-exalt'
    | 'directed-clean'
    | 'exalt'
    | 'divine'
    | 'cow';
  titleKey: TranslationKey;
  titleParams?: Record<string, string | number>;
  whyKey: TranslationKey;
  whyParams?: Record<string, string | number>;
  riskKey?: TranslationKey;
  riskParams?: Record<string, string | number>;
  riskTone?: 'warn' | 'danger';
  tools: AdvisorToolChip[];
  pickup?: AdvisorPickupAction;
  freshBaseAction?: { item: Item };
  costEstimate?: StepCostEstimate;
}

export interface AdvisorDataContext {
  manifest: Manifest | null;
  classData: ClassData;
  corruptedData: CorruptedData | null;
  phase2: Phase2Data | null;
  weightMode: WeightMode;
}

function buildCombinedLookup(ctx: AdvisorDataContext) {
  return {
    mods: {
      ...ctx.classData.implicitMods,
      ...ctx.classData.mods,
      ...(ctx.corruptedData?.mods ?? {}),
      ...(ctx.phase2?.desecratedMods ?? {}),
      ...(ctx.phase2?.conquerorsMods ?? {}),
      ...(ctx.phase2?.essenceSpecialMods ?? {}),
    } as Record<string, ModDef>,
    statsEn: {
      ...(ctx.phase2?.statsEn ?? {}),
      ...(ctx.corruptedData?.statsEn ?? {}),
      ...ctx.classData.statsEn,
    },
    statsEs: {
      ...(ctx.phase2?.statsEs ?? {}),
      ...(ctx.corruptedData?.statsEs ?? {}),
      ...ctx.classData.statsEs,
    },
  };
}

function orbChip(manifest: Manifest | null, key: CurrencyKey): AdvisorToolChip | null {
  const c: CurrencyMeta | undefined = manifest?.currencies.find((x) => x.key === key);
  if (!c) return null;
  return {
    id: `orb:${c.key}`,
    name: c.name,
    icon: c.icon,
    remoteIcon: c.remoteIcon,
    badge: c.tier === 'greater' ? 'G' : c.tier === 'perfect' ? 'P' : undefined,
    kind: 'orb',
  };
}

function omenChip(phase2: Phase2Data | null, key: OmenKey): AdvisorToolChip | null {
  const om: OmenMeta | undefined = phase2?.omens.find((x) => x.key === key);
  if (!om) return null;
  return {
    id: `omen:${om.key}`,
    name: om.name,
    icon: om.icon,
    remoteIcon: om.remoteIcon,
    kind: 'omen',
  };
}

function essenceChip(ess: EssenceMeta | null | undefined): AdvisorToolChip | null {
  if (!ess) return null;
  return {
    id: `essence:${ess.key}`,
    name: ess.name,
    icon: ess.icon,
    remoteIcon: ess.remoteIcon,
    kind: 'essence',
  };
}

function qualityChip(q: QualityCurrencyMeta | null | undefined): AdvisorToolChip | null {
  if (!q) return null;
  return {
    id: `quality:${q.key}`,
    name: q.name,
    icon: q.icon,
    remoteIcon: q.remoteIcon,
    kind: 'quality',
  };
}

function leagueChip(li: LeagueItemMeta | null | undefined): AdvisorToolChip | null {
  if (!li) return null;
  return {
    id: `league:${li.key}`,
    name: li.name,
    icon: li.icon,
    remoteIcon: li.remoteIcon,
    kind: 'league',
  };
}

function compactTools(list: Array<AdvisorToolChip | null | undefined>): AdvisorToolChip[] {
  const seen = new Set<string>();
  const out: AdvisorToolChip[] = [];
  for (const item of list) {
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

function selectCompatibleBone(
  base: BaseItem,
  optimalIlvl: number,
  phase2: Phase2Data | null,
): LeagueItemMeta | null {
  if (!phase2) return null;
  const bones = phase2.leagueItems.filter(
    (li) => li.league === 'abyssal' && li.action === 'desecrate' && matchesLeagueSlot(base, li.targetSlot),
  );
  if (bones.length === 0) return null;
  // Prefer Ancient for high ilvl (>= 75), Preserved for mid, Gnawed for early
  const preferredOrder =
    optimalIlvl >= 75
      ? ['ancient_', 'preserved_', 'gnawed_']
      : optimalIlvl >= 50
      ? ['preserved_', 'gnawed_', 'ancient_']
      : ['gnawed_', 'preserved_', 'ancient_'];
  for (const prefix of preferredOrder) {
    const found = bones.find((b) => b.key.startsWith(prefix));
    if (found) return found;
  }
  return bones[0];
}

function selectCompatibleCowItems(
  base: BaseItem,
  phase2: Phase2Data | null,
): { bloodvial: LeagueItemMeta | null; forgemark: LeagueItemMeta | null } {
  if (!phase2) return { bloodvial: null, forgemark: null };
  const matching = phase2.leagueItems.filter(
    (li) => li.league === 'conquerors' && matchesLeagueSlot(base, li.targetSlot),
  );
  const bloodvial = matching.find((li) => li.action === 'bloodvial') ?? null;
  const forgemark = matching.find((li) => li.action === 'forgemark') ?? null;
  return { bloodvial, forgemark };
}

function selectQualityCurrencies(
  item: Item,
  base: BaseItem,
  phase2: Phase2Data | null,
): { quality: QualityCurrencyMeta | null; artificer: QualityCurrencyMeta | null } {
  if (!phase2) return { quality: null, artificer: null };
  const probeItem: Item = { ...item, corrupted: false, mirrored: false, quality: 0, sockets: 0 };
  const quality =
    phase2.qualityCurrencies.find(
      (q) =>
        q.kind !== 'artificer' &&
        !q.kind.includes('catalyst') &&
        canApplyQualityCurrency(probeItem, q, base).ok,
    ) ??
    phase2.qualityCurrencies.find(
      (q) => q.kind.includes('catalyst') && canApplyQualityCurrency(probeItem, q, base).ok,
    ) ??
    null;
  const artificer =
    phase2.qualityCurrencies.find(
      (q) => q.kind === 'artificer' && canApplyQualityCurrency(probeItem, q, base).ok,
    ) ?? null;
  return { quality, artificer };
}

const ESSENCE_TIER_ORDER: Record<EssenceMeta['tier'], number> = {
  greater: 0,
  regular: 1,
  perfect: 2,
  lesser: 3,
  corrupted: 4,
};

function findMatchingEssencesForMod(
  modDef: ModDef | undefined,
  base: BaseItem,
  classData: ClassData,
  phase2: Phase2Data | null,
): EssenceMeta[] {
  if (!modDef || !phase2) return [];
  const matches: EssenceMeta[] = [];
  const targetGroups = new Set(modDef.groups);
  for (const ess of phase2.essences) {
    const resolved = resolveEssenceMod(ess, base, classData.mods, phase2);
    if (!resolved) continue;
    const sameMod = resolved.mod.id === modDef.id;
    const sameFamily =
      resolved.side === modDef.side &&
      (resolved.mod.family === modDef.family ||
        resolved.mod.groups.some((g) => targetGroups.has(g)));
    if (sameMod || sameFamily) {
      matches.push(ess);
    }
  }
  matches.sort((a, b) => ESSENCE_TIER_ORDER[a.tier] - ESSENCE_TIER_ORDER[b.tier]);
  return matches;
}

/**
 * Pure deterministic diagnosis of any PoE 2 item against real RePoE datasets.
 */
export function diagnoseItem(
  item: Item,
  base: BaseItem,
  ctx: AdvisorDataContext,
): ItemDiagnosis {
  const lookup = buildCombinedLookup(ctx);
  const tierLookup = buildTierLookup(ctx.classData.mods);

  // Estimate individual mod probability on a clean base at item's ilvl for difficulty ranking
  const cleanAtCurrent = createItemFromBase(
    base,
    item.ilvl,
    item.patch,
    item.affixLimits,
    ctx.classData.implicitMods,
  );
  const poolAtCurrent = computeModPool(cleanAtCurrent, base, ctx.classData.mods, {
    weightMode: ctx.weightMode,
    capMode: 'rare',
  });
  const probByModId = new Map<string, number>();
  for (const c of poolAtCurrent.all) {
    probByModId.set(c.mod.id, c.probability);
  }

  const analyzeRoll = (roll: ModRoll, side: AffixSide): AnalyzedMod => {
    const def = lookup.mods[roll.modId];
    const ti = tierLookup.get(roll.modId);
    const textEn = def
      ? renderModLines(roll, def, 'en', lookup.statsEn).join(' / ')
      : roll.modId;
    const textEs = def
      ? renderModLines(roll, def, 'es', lookup.statsEs).join(' / ')
      : roll.modId;
    const matchingEssences =
      roll.desecrated || roll.conqueror
        ? []
        : findMatchingEssencesForMod(def, base, ctx.classData, ctx.phase2);
    return {
      uid: roll.uid,
      modId: roll.modId,
      side,
      reqLevel: def?.reqLevel ?? 1,
      tier: ti?.tier,
      totalTiers: ti?.totalTiers,
      fractured: Boolean(roll.fractured),
      desecrated: Boolean(roll.desecrated),
      conqueror: Boolean(roll.conqueror),
      essence: Boolean(roll.essence),
      favorite: Boolean(roll.favorite),
      text: { en: textEn, es: textEs },
      family: def?.family ?? roll.modId,
      modTags: def?.modTags ?? [],
      estimatedProb: probByModId.get(roll.modId) ?? 0,
      matchingEssences,
    };
  };

  const prefixes = item.prefixes.map((r) => analyzeRoll(r, 'prefix'));
  const suffixes = item.suffixes.map((r) => analyzeRoll(r, 'suffix'));
  const allAnalyzed = [...prefixes, ...suffixes];

  const explicitReqMax = allAnalyzed.reduce((acc, m) => Math.max(acc, m.reqLevel), 1);
  const optimalIlvl = Math.max(base.dropLevel || 1, explicitReqMax);

  // Measure real pool tier reduction between currentIlvl and optimalIlvl
  let eliminatedTiersCount = 0;
  if (item.ilvl > optimalIlvl) {
    const cleanAtOptimal = createItemFromBase(
      base,
      optimalIlvl,
      item.patch,
      item.affixLimits,
      ctx.classData.implicitMods,
    );
    const poolAtOptimal = computeModPool(cleanAtOptimal, base, ctx.classData.mods, {
      weightMode: ctx.weightMode,
      capMode: 'rare',
    });
    eliminatedTiersCount = Math.max(
      0,
      poolAtCurrent.candidates.length - poolAtOptimal.candidates.length,
    );
  }
  const ilvlOverleveled = item.ilvl > optimalIlvl && (item.ilvl - optimalIlvl >= 3 || eliminatedTiersCount > 0);

  const fracturedMod = allAnalyzed.find((m) => m.fractured) ?? null;
  const desecratedMod = allAnalyzed.find((m) => m.desecrated) ?? null;
  const conquerorMods = allAnalyzed.filter((m) => m.conqueror);

  const compatibleBone = selectCompatibleBone(base, optimalIlvl, ctx.phase2);
  const { bloodvial: compatibleCowBloodvial, forgemark: compatibleCowForgemark } =
    selectCompatibleCowItems(base, ctx.phase2);
  const { quality: qualityCurrency, artificer: artificerCurrency } = selectQualityCurrencies(
    item,
    base,
    ctx.phase2,
  );

  const maxNormalQuality = getMaxQuality(item);
  const missingQuality = Math.max(0, maxNormalQuality - item.quality);
  const maxNormalSockets = base.maxSockets;
  const missingSockets = Math.max(0, maxNormalSockets - item.sockets);

  const hasCorruptedEnchant = item.corruptedImplicits.length > 0;
  const hasExtraSocket = item.sockets > maxNormalSockets;
  const hasOverQuality = item.quality > maxNormalQuality;
  const requiresVaalFinal =
    item.corrupted || hasCorruptedEnchant || hasExtraSocket || hasOverQuality;

  // Choose the best Essence anchor among non-fractured, non-desecrated, non-CoW mods (preferring lowest probability / hardest to hit)
  const essenceCandidates = allAnalyzed
    .filter((m) => !m.fractured && !m.desecrated && !m.conqueror && m.matchingEssences.length > 0)
    .sort((a, b) => a.estimatedProb - b.estimatedProb);
  const bestEssenceAnchor =
    essenceCandidates.length > 0
      ? { mod: essenceCandidates[0], essence: essenceCandidates[0].matchingEssences[0] }
      : null;

  return {
    base,
    currentIlvl: item.ilvl,
    optimalIlvl,
    ilvlOverleveled,
    eliminatedTiersCount,
    rarity: item.rarity,
    corrupted: item.corrupted,
    mirrored: item.mirrored,
    prefixes,
    suffixes,
    openPrefixes: Math.max(0, item.affixLimits.prefix - prefixes.length),
    openSuffixes: Math.max(0, item.affixLimits.suffix - suffixes.length),
    fracturedMod,
    desecratedMod,
    conquerorMods,
    compatibleBone,
    compatibleCowBloodvial,
    compatibleCowForgemark,
    qualityCurrency,
    artificerCurrency,
    currentQuality: item.quality,
    maxNormalQuality: maxNormalQuality,
    missingQuality,
    currentSockets: item.sockets,
    maxNormalSockets,
    missingSockets,
    hasCorruptedEnchant,
    hasExtraSocket,
    hasOverQuality,
    requiresVaalFinal,
    bestEssenceAnchor,
  };
}

function buildPracticeStartingItem(
  targetItem: Item,
  diag: ItemDiagnosis,
  ctx: AdvisorDataContext,
  preserveFractured: boolean,
): Item {
  const clean = createItemFromBase(
    diag.base,
    diag.optimalIlvl,
    targetItem.patch,
    targetItem.affixLimits,
    ctx.classData.implicitMods,
  );
  if (preserveFractured && diag.fracturedMod) {
    const orig = [...targetItem.prefixes, ...targetItem.suffixes].find(
      (r) => r.uid === diag.fracturedMod!.uid,
    );
    if (orig) {
      const clonedRoll: ModRoll = {
        uid: nextUid('prac'),
        modId: orig.modId,
        values: [...orig.values],
        fractured: true,
        favorite: true,
      };
      clean.rarity = 'magic';
      if (diag.fracturedMod.side === 'prefix') clean.prefixes.push(clonedRoll);
      else clean.suffixes.push(clonedRoll);
    }
  }
  return clean;
}

function vaalGoalLabel(diag: ItemDiagnosis, lang: 'en' | 'es'): string {
  const goals: string[] = [];
  if (diag.hasCorruptedEnchant) {
    goals.push(lang === 'es' ? 'encantamiento corrupto' : 'corrupted enchantment');
  }
  if (diag.hasExtraSocket) {
    goals.push(lang === 'es' ? '+1 engarce de runa extra' : '+1 extra rune socket');
  }
  if (diag.hasOverQuality) {
    goals.push(lang === 'es' ? 'calidad > 20%' : 'quality > 20%');
  }
  if (goals.length === 0) {
    return lang === 'es' ? 'corrupción final' : 'final corruption';
  }
  return goals.join(' + ');
}

function sideLabel(side: AffixSide, lang: 'en' | 'es'): string {
  if (lang === 'es') return side === 'prefix' ? 'Prefijos' : 'Sufijos';
  return side === 'prefix' ? 'Prefixes' : 'Suffixes';
}

function estimateTargetPoolHitProb(
  cleanBaseItem: Item,
  base: BaseItem,
  ctx: AdvisorDataContext,
  desiredMods: AnalyzedMod[],
  opts: { side?: AffixSide; minModLevel?: number; capMode?: 'magic' | 'rare' } = {},
): number {
  const pool = computeModPool(cleanBaseItem, base, ctx.classData.mods, {
    weightMode: ctx.weightMode,
    side: opts.side,
    minModLevel: opts.minModLevel,
    capMode: opts.capMode ?? 'rare',
  });
  if (pool.candidates.length === 0) return 0.1;

  const matchingTargets = desiredMods.filter(
    (m) => !m.fractured && !m.desecrated && !m.conqueror && (!opts.side || m.side === opts.side),
  );

  if (matchingTargets.length > 0) {
    let sumProb = 0;
    for (const c of pool.candidates) {
      const hitsTarget = matchingTargets.some(
        (t) =>
          c.mod.id === t.modId ||
          (c.mod.family === t.family && c.mod.reqLevel >= t.reqLevel),
      );
      if (hitsTarget) sumProb += c.probability;
    }
    if (sumProb > 0) {
      return Math.min(0.95, Math.max(0.01, sumProb));
    }
  }

  // Fallback when target has only special/no explicit mods: probability of hitting top-2 tiers
  const topTierProb = pool.candidates.reduce(
    (acc, c) => (c.tier <= Math.min(2, c.totalTiers) ? acc + c.probability : acc),
    0,
  );
  return Math.min(0.95, Math.max(0.02, topTierProb || 0.15));
}

function estimateLiveBenchUpgradeProb(
  item: Item,
  base: BaseItem,
  ctx: AdvisorDataContext,
  opts: {
    side?: AffixSide;
    minModLevel?: number;
    ignoreRollUid?: string;
    allowFullSideIfRemovable?: boolean;
    removableSides?: { prefix: boolean; suffix: boolean };
    victimSuccessRate?: number;
  } = {},
): number {
  const pool = computeModPool(item, base, ctx.classData.mods, {
    weightMode: ctx.weightMode,
    side: opts.side,
    minModLevel: opts.minModLevel,
    ignoreRollUid: opts.ignoreRollUid,
    allowFullSideIfRemovable: opts.allowFullSideIfRemovable,
    removableSides: opts.removableSides,
    capMode: 'rare',
  });
  if (pool.candidates.length === 0) return 0.1;

  const highTierProb = pool.candidates.reduce((acc, c) => {
    const cutoff = Math.min(2, Math.max(1, Math.ceil(c.totalTiers * 0.25)));
    return c.tier <= cutoff ? acc + c.probability : acc;
  }, 0);
  const combined = (highTierProb || 0.15) * (opts.victimSuccessRate ?? 1);
  return Math.min(0.95, Math.max(0.01, combined));
}

/**
 * Mode 1: Generates 2–3 distinct, deterministic crafting routes from scratch for a target item.
 */
export function planCraftFromScratch(
  targetItem: Item,
  base: BaseItem,
  ctx: AdvisorDataContext,
  lang: 'en' | 'es',
  prices?: AdvisorPriceConfig,
): { diagnosis: ItemDiagnosis; routes: CraftRoute[] } {
  const diag = diagnoseItem(targetItem, base, ctx);
  const { manifest, phase2 } = ctx;
  const routes: CraftRoute[] = [];

  const totalTargetMods = diag.prefixes.length + diag.suffixes.length;
  const baseName = base.name[lang];
  const allTargetMods = [...diag.prefixes, ...diag.suffixes];
  const cleanAtOptimal = createItemFromBase(
    base,
    diag.optimalIlvl,
    targetItem.patch,
    targetItem.affixLimits,
    ctx.classData.implicitMods,
  );
  const magicHitProb = estimateTargetPoolHitProb(cleanAtOptimal, base, ctx, allTargetMods, {
    capMode: 'magic',
  });
  const exaltGreaterHitProb = estimateTargetPoolHitProb(cleanAtOptimal, base, ctx, allTargetMods, {
    minModLevel: 35,
    capMode: 'rare',
  });
  const exaltStdHitProb = estimateTargetPoolHitProb(cleanAtOptimal, base, ctx, allTargetMods, {
    capMode: 'rare',
  });

  // ── ROUTE 1: RECOMMENDED / BALANCED ──
  {
    const steps: CraftRouteStep[] = [];
    const pushStep = (s: Omit<CraftRouteStep, 'stepNumber'>) => {
      steps.push({ ...s, stepNumber: steps.length + 1 });
    };

    // Step 1: Optimal base (+ Fractured anchor if present)
    if (diag.fracturedMod) {
      pushStep({
        id: 'rec-base-fractured',
        titleKey: 'advisor.step.baseFractured.title',
        titleParams: { base: baseName, ilvl: diag.optimalIlvl },
        whyKey: diag.ilvlOverleveled
          ? 'advisor.step.baseFractured.whyTight'
          : 'advisor.step.baseFractured.why',
        whyParams: {
          mod: diag.fracturedMod.text[lang],
          ilvl: diag.optimalIlvl,
          tiers: diag.eliminatedTiersCount,
        },
        tools: compactTools([orbChip(manifest, 'fracturing')]),
      });
    } else {
      pushStep({
        id: 'rec-base-clean',
        titleKey: 'advisor.step.baseClean.title',
        titleParams: { base: baseName, ilvl: diag.optimalIlvl },
        whyKey: diag.ilvlOverleveled
          ? 'advisor.step.baseClean.whyTight'
          : 'advisor.step.baseClean.why',
        whyParams: {
          ilvl: diag.optimalIlvl,
          currentIlvl: diag.currentIlvl,
          tiers: diag.eliminatedTiersCount,
        },
        tools: [],
      });
    }

    // Step 2: Anchor hardest mod with Essence or Magic -> Regal progression
    if (diag.bestEssenceAnchor) {
      const { mod, essence } = diag.bestEssenceAnchor;
      const isUpgradeMagic = essence.mode === 'upgrade_magic';
      const essChip = essenceChip(essence);
      const stepTools = compactTools([
        isUpgradeMagic ? orbChip(manifest, 'transmutation') : null,
        isUpgradeMagic ? orbChip(manifest, 'augmentation') : null,
        essChip,
      ]);
      const costTools = compactTools([
        isUpgradeMagic ? orbChip(manifest, 'transmutation') : essChip,
        isUpgradeMagic ? orbChip(manifest, 'augmentation') : null,
      ]);
      pushStep({
        id: 'rec-essence-anchor',
        titleKey: 'advisor.step.essenceAnchor.title',
        titleParams: { essence: essence.name[lang] },
        whyKey: isUpgradeMagic
          ? 'advisor.step.essenceAnchor.whyMagic'
          : 'advisor.step.essenceAnchor.whyRare',
        whyParams: { mod: mod.text[lang], essence: essence.name[lang] },
        riskKey: !isUpgradeMagic ? 'advisor.risk.rareEssenceRemove' : undefined,
        riskTone: !isUpgradeMagic ? 'warn' : undefined,
        tools: stepTools,
        bailout: {
          conditionKey: 'advisor.bailout.essenceCondition',
          conditionParams: { essence: essence.name[lang] },
          adviceKey: 'advisor.bailout.advice',
        },
        costEstimate:
          costTools.length > 0
            ? evaluateStepBreakEven(costTools, isUpgradeMagic ? magicHitProb : exaltStdHitProb, prices)
            : undefined,
      });
    } else if (totalTargetMods > 0) {
      const regalChip = orbChip(manifest, 'regal');
      const magicTools = compactTools([
        orbChip(manifest, 'transmutation'),
        orbChip(manifest, 'augmentation'),
        regalChip,
      ]);
      pushStep({
        id: 'rec-magic-regal',
        titleKey: 'advisor.step.magicRegal.title',
        whyKey: 'advisor.step.magicRegal.why',
        tools: magicTools,
        bailout: {
          conditionKey: 'advisor.bailout.magicCondition',
          adviceKey: 'advisor.bailout.advice',
        },
        costEstimate: regalChip
          ? evaluateStepBreakEven([regalChip], magicHitProb, prices)
          : undefined,
      });
    }

    // Step 3: Fill core affixes (reserving an open slot for Well of Souls if target has Desecrated)
    if (totalTargetMods >= 3) {
      const exaltChip = orbChip(manifest, 'exalted_greater') ?? orbChip(manifest, 'exalted');
      const exaltCost = exaltChip
        ? evaluateStepBreakEven([exaltChip], exaltGreaterHitProb, prices)
        : undefined;
      if (diag.desecratedMod) {
        pushStep({
          id: 'rec-fill-reserve-desecrated',
          titleKey: 'advisor.step.fillReserve.title',
          titleParams: { side: sideLabel(diag.desecratedMod.side, lang) },
          whyKey: 'advisor.step.fillReserve.why',
          whyParams: { side: sideLabel(diag.desecratedMod.side, lang) },
          tools: compactTools([exaltChip]),
          costEstimate: exaltCost,
        });
      } else {
        pushStep({
          id: 'rec-fill-exalted',
          titleKey: 'advisor.step.fillExalted.title',
          whyKey: 'advisor.step.fillExalted.why',
          tools: compactTools([exaltChip]),
          costEstimate: exaltCost,
        });
      }
    }

    // Step 4: Well of Souls (Desecrated) while slot is open
    if (diag.desecratedMod && diag.compatibleBone) {
      pushStep({
        id: 'rec-well-of-souls',
        titleKey: 'advisor.step.wellOfSouls.title',
        titleParams: { bone: diag.compatibleBone.name[lang] },
        whyKey: 'advisor.step.wellOfSouls.why',
        whyParams: {
          bone: diag.compatibleBone.name[lang],
          mod: diag.desecratedMod.text[lang],
          side: sideLabel(diag.desecratedMod.side, lang),
        },
        tools: compactTools([leagueChip(diag.compatibleBone)]),
      });
    }

    // Step 5: Conquerors of Wraeclast (CoW)
    if (diag.conquerorMods.length > 0 && (diag.compatibleCowBloodvial || diag.compatibleCowForgemark)) {
      const cowTool =
        diag.conquerorMods.some((m) => m.side === 'suffix') && diag.compatibleCowBloodvial
          ? diag.compatibleCowBloodvial
          : diag.compatibleCowForgemark ?? diag.compatibleCowBloodvial;
      pushStep({
        id: 'rec-cow',
        titleKey: 'advisor.step.cow.title',
        titleParams: { item: cowTool!.name[lang] },
        whyKey: 'advisor.step.cow.why',
        whyParams: { mod: diag.conquerorMods[0].text[lang] },
        riskKey: 'advisor.risk.cowReplace',
        riskTone: 'warn',
        tools: compactTools([leagueChip(cowTool)]),
      });
    }

    // Step 6: Quality & Rune Sockets (always before Vaal)
    if (diag.qualityCurrency || diag.artificerCurrency) {
      pushStep({
        id: 'rec-finish-quality',
        titleKey: 'advisor.step.finishQuality.title',
        whyKey: 'advisor.step.finishQuality.why',
        whyParams: { maxQ: diag.maxNormalQuality, maxS: diag.maxNormalSockets },
        tools: compactTools([
          qualityChip(diag.qualityCurrency),
          qualityChip(diag.artificerCurrency),
        ]),
      });
    }

    // Step 7: Vaal Orb STRICTLY LAST if target requires corruption
    if (diag.requiresVaalFinal) {
      pushStep({
        id: 'rec-vaal-final',
        titleKey: 'advisor.step.vaalFinal.title',
        whyKey: 'advisor.step.vaalFinal.why',
        whyParams: { goal: vaalGoalLabel(diag, lang) },
        riskKey: 'advisor.risk.vaalTerminal',
        riskTone: 'danger',
        tools: compactTools([orbChip(manifest, 'vaal')]),
      });
    }

    routes.push({
      id: 'recommended',
      titleKey: 'advisor.route.recommended.title',
      badgeKey: 'advisor.route.recommended.badge',
      summaryKey: 'advisor.route.recommended.summary',
      summaryParams: { ilvl: diag.optimalIlvl },
      steps,
      practiceItem: buildPracticeStartingItem(targetItem, diag, ctx, Boolean(diag.fracturedMod)),
    });
  }

  // ── ROUTE 2: BUDGET / BEGINNER ──
  {
    const steps: CraftRouteStep[] = [];
    const pushStep = (s: Omit<CraftRouteStep, 'stepNumber'>) => {
      steps.push({ ...s, stepNumber: steps.length + 1 });
    };

    pushStep({
      id: 'bud-base',
      titleKey: 'advisor.step.budgetBase.title',
      titleParams: { base: baseName, ilvl: diag.optimalIlvl },
      whyKey: 'advisor.step.budgetBase.why',
      whyParams: { ilvl: diag.optimalIlvl },
      tools: [],
    });

    const basicEssence = diag.bestEssenceAnchor?.mod.matchingEssences.find(
      (e) => e.tier === 'lesser' || e.tier === 'regular',
    );
    if (basicEssence) {
      const essChip = essenceChip(basicEssence);
      pushStep({
        id: 'bud-magic-essence',
        titleKey: 'advisor.step.budgetEssence.title',
        titleParams: { essence: basicEssence.name[lang] },
        whyKey: 'advisor.step.budgetEssence.why',
        whyParams: { mod: diag.bestEssenceAnchor!.mod.text[lang] },
        tools: compactTools([
          orbChip(manifest, 'transmutation'),
          orbChip(manifest, 'augmentation'),
          essChip,
        ]),
        bailout: {
          conditionKey: 'advisor.bailout.essenceCondition',
          conditionParams: { essence: basicEssence.name[lang] },
          adviceKey: 'advisor.bailout.advice',
        },
        costEstimate: essChip ? evaluateStepBreakEven([essChip], magicHitProb, prices) : undefined,
      });
    } else {
      const regalChip = orbChip(manifest, 'regal');
      pushStep({
        id: 'bud-transmute-regal',
        titleKey: 'advisor.step.budgetCore.title',
        whyKey: 'advisor.step.budgetCore.why',
        tools: compactTools([
          orbChip(manifest, 'transmutation'),
          orbChip(manifest, 'augmentation'),
          regalChip,
        ]),
        bailout: {
          conditionKey: 'advisor.bailout.magicCondition',
          adviceKey: 'advisor.bailout.advice',
        },
        costEstimate: regalChip ? evaluateStepBreakEven([regalChip], magicHitProb, prices) : undefined,
      });
    }

    const stdExaltChip = orbChip(manifest, 'exalted');
    pushStep({
      id: 'bud-exalted',
      titleKey: 'advisor.step.budgetExalt.title',
      whyKey: 'advisor.step.budgetExalt.why',
      riskKey: 'advisor.risk.budgetRng',
      riskTone: 'warn',
      tools: compactTools([stdExaltChip]),
      bailout: {
        conditionKey: 'advisor.bailout.exaltCondition',
        adviceKey: 'advisor.bailout.advice',
      },
      costEstimate: stdExaltChip
        ? evaluateStepBreakEven([stdExaltChip], exaltStdHitProb, prices)
        : undefined,
    });

    if (diag.desecratedMod && diag.compatibleBone) {
      pushStep({
        id: 'bud-well',
        titleKey: 'advisor.step.wellOfSouls.title',
        titleParams: { bone: diag.compatibleBone.name[lang] },
        whyKey: 'advisor.step.wellOfSouls.why',
        whyParams: {
          bone: diag.compatibleBone.name[lang],
          mod: diag.desecratedMod.text[lang],
          side: sideLabel(diag.desecratedMod.side, lang),
        },
        tools: compactTools([leagueChip(diag.compatibleBone)]),
      });
    }

    if (diag.qualityCurrency || diag.artificerCurrency) {
      pushStep({
        id: 'bud-finish',
        titleKey: 'advisor.step.finishQuality.title',
        whyKey: 'advisor.step.finishQuality.why',
        whyParams: { maxQ: diag.maxNormalQuality, maxS: diag.maxNormalSockets },
        tools: compactTools([
          qualityChip(diag.qualityCurrency),
          qualityChip(diag.artificerCurrency),
        ]),
      });
    }

    if (diag.requiresVaalFinal) {
      pushStep({
        id: 'bud-vaal',
        titleKey: 'advisor.step.vaalFinal.title',
        whyKey: 'advisor.step.vaalFinal.why',
        whyParams: { goal: vaalGoalLabel(diag, lang) },
        riskKey: 'advisor.risk.vaalTerminal',
        riskTone: 'danger',
        tools: compactTools([orbChip(manifest, 'vaal')]),
      });
    }

    routes.push({
      id: 'budget',
      titleKey: 'advisor.route.budget.title',
      badgeKey: 'advisor.route.budget.badge',
      summaryKey: 'advisor.route.budget.summary',
      steps,
      practiceItem: buildPracticeStartingItem(targetItem, diag, ctx, false),
    });
  }

  // ── ROUTE 3: DETERMINISTIC / ENDGAME (when item has ≥ 3 mods or special mechanics) ──
  const qualifiesForEndgame =
    totalTargetMods >= 3 ||
    Boolean(diag.fracturedMod) ||
    Boolean(diag.desecratedMod) ||
    diag.conquerorMods.length > 0 ||
    diag.requiresVaalFinal;

  if (qualifiesForEndgame && phase2) {
    const steps: CraftRouteStep[] = [];
    const pushStep = (s: Omit<CraftRouteStep, 'stepNumber'>) => {
      steps.push({ ...s, stepNumber: steps.length + 1 });
    };

    // Anchor: Fractured base or Perfect/Greater Essence
    const topEssence = diag.bestEssenceAnchor?.mod.matchingEssences.find(
      (e) => e.tier === 'perfect' || e.tier === 'greater',
    );
    const topEssChip = essenceChip(topEssence);
    pushStep({
      id: 'end-anchor',
      titleKey: 'advisor.step.endgameAnchor.title',
      titleParams: { base: baseName, ilvl: diag.optimalIlvl },
      whyKey: diag.fracturedMod
        ? 'advisor.step.endgameAnchor.whyFractured'
        : 'advisor.step.endgameAnchor.whyClean',
      whyParams: {
        mod: diag.fracturedMod?.text[lang] ?? diag.bestEssenceAnchor?.mod.text[lang] ?? baseName,
      },
      tools: compactTools([
        diag.fracturedMod ? orbChip(manifest, 'fracturing') : null,
        topEssChip,
        topEssence?.mode === 'reroll_rare' ? omenChip(phase2, 'sinistral_crystallisation') : null,
      ]),
      bailout: !diag.fracturedMod
        ? {
            conditionKey: topEssence
              ? 'advisor.bailout.essenceCondition'
              : 'advisor.bailout.magicCondition',
            conditionParams: topEssence ? { essence: topEssence.name[lang] } : undefined,
            adviceKey: 'advisor.bailout.advice',
          }
        : undefined,
    });

    // Directed Exaltation on strongest side first
    const strongerSide: AffixSide =
      diag.prefixes.length >= diag.suffixes.length ? 'prefix' : 'suffix';
    const exaltOmenKey: OmenKey =
      strongerSide === 'prefix' ? 'sinistral_exaltation' : 'dextral_exaltation';
    const exaltOmen = omenChip(phase2, exaltOmenKey);
    const endExaltOrb =
      orbChip(manifest, 'exalted_perfect') ??
      orbChip(manifest, 'exalted_greater') ??
      orbChip(manifest, 'exalted');
    const directedExaltProb = estimateTargetPoolHitProb(cleanAtOptimal, base, ctx, allTargetMods, {
      side: strongerSide,
      minModLevel: endExaltOrb?.id === 'orb:exalted_perfect' ? 50 : 35,
      capMode: 'rare',
    });
    const endExaltTools = compactTools([exaltOmen, endExaltOrb]);
    pushStep({
      id: 'end-directed-exalt',
      titleKey: 'advisor.step.endgameExalt.title',
      titleParams: { side: sideLabel(strongerSide, lang) },
      whyKey: 'advisor.step.endgameExalt.why',
      whyParams: { side: sideLabel(strongerSide, lang) },
      tools: endExaltTools,
      costEstimate:
        endExaltTools.length > 0
          ? evaluateStepBreakEven(endExaltTools, directedExaltProb, prices)
          : undefined,
    });

    // Whittling / Erasure cleanup for low-ilvl dead mods
    const whittlingOmen = omenChip(phase2, 'whittling');
    const erasureOmen = omenChip(
      phase2,
      strongerSide === 'prefix' ? 'dextral_erasure' : 'sinistral_erasure',
    );
    const chaosOrb = orbChip(manifest, 'chaos');
    const whittlingCostTools = compactTools([whittlingOmen, chaosOrb]);
    pushStep({
      id: 'end-whittling',
      titleKey: 'advisor.step.endgameWhittling.title',
      whyKey: 'advisor.step.endgameWhittling.why',
      riskKey: 'advisor.risk.whittlingTie',
      riskTone: 'warn',
      tools: compactTools([whittlingOmen, erasureOmen, chaosOrb]),
      costEstimate:
        whittlingCostTools.length > 0
          ? evaluateStepBreakEven(whittlingCostTools, exaltStdHitProb, prices)
          : undefined,
    });

    // Well of Souls with Abyssal Echoes / Necromancy Omen
    if (diag.desecratedMod && diag.compatibleBone) {
      const necroOmen: OmenKey =
        diag.desecratedMod.side === 'prefix' ? 'sinistral_necromancy' : 'dextral_necromancy';
      pushStep({
        id: 'end-well',
        titleKey: 'advisor.step.endgameWell.title',
        titleParams: { bone: diag.compatibleBone.name[lang] },
        whyKey: 'advisor.step.endgameWell.why',
        whyParams: {
          bone: diag.compatibleBone.name[lang],
          side: sideLabel(diag.desecratedMod.side, lang),
        },
        tools: compactTools([
          omenChip(phase2, necroOmen),
          omenChip(phase2, 'abyssal_echoes'),
          leagueChip(diag.compatibleBone),
        ]),
      });
    }

    // CoW if applicable
    if (diag.conquerorMods.length > 0 && (diag.compatibleCowBloodvial || diag.compatibleCowForgemark)) {
      const cowTool = diag.compatibleCowBloodvial ?? diag.compatibleCowForgemark;
      pushStep({
        id: 'end-cow',
        titleKey: 'advisor.step.cow.title',
        titleParams: { item: cowTool!.name[lang] },
        whyKey: 'advisor.step.cow.why',
        whyParams: { mod: diag.conquerorMods[0].text[lang] },
        riskKey: 'advisor.risk.cowReplace',
        riskTone: 'warn',
        tools: compactTools([leagueChip(cowTool)]),
      });
    }

    // Quality + Sockets + Divine polish
    if (diag.qualityCurrency || diag.artificerCurrency) {
      pushStep({
        id: 'end-finish',
        titleKey: 'advisor.step.endgameFinish.title',
        whyKey: 'advisor.step.endgameFinish.why',
        tools: compactTools([
          qualityChip(diag.qualityCurrency),
          qualityChip(diag.artificerCurrency),
          orbChip(manifest, 'divine'),
        ]),
      });
    }

    // Vaal + Omen of Corruption STRICTLY LAST when corruption goal exists
    if (diag.requiresVaalFinal) {
      pushStep({
        id: 'end-vaal',
        titleKey: 'advisor.step.endgameVaal.title',
        whyKey: 'advisor.step.endgameVaal.why',
        whyParams: { goal: vaalGoalLabel(diag, lang) },
        riskKey: 'advisor.risk.vaalTerminal',
        riskTone: 'danger',
        tools: compactTools([
          omenChip(phase2, 'corruption'),
          orbChip(manifest, 'vaal'),
        ]),
      });
    }

    routes.push({
      id: 'endgame',
      titleKey: 'advisor.route.endgame.title',
      badgeKey: 'advisor.route.endgame.badge',
      summaryKey: 'advisor.route.endgame.summary',
      steps,
      practiceItem: buildPracticeStartingItem(targetItem, diag, ctx, Boolean(diag.fracturedMod)),
    });
  }

  return { diagnosis: diag, routes };
}

/**
 * Mode 2: Analyzes the live bench item + user Keep/Replace preferences and returns
 * prioritized deterministic next steps with break-even cost estimates and direct actions.
 */
export function analyzeNextSteps(
  item: Item,
  base: BaseItem,
  ctx: AdvisorDataContext,
  lang: 'en' | 'es',
  options?: { keepUids?: Set<string>; replaceUids?: Set<string>; prices?: AdvisorPriceConfig },
): { diagnosis: ItemDiagnosis; steps: NextStepRecommendation[] } {
  const diag = diagnoseItem(item, base, ctx);
  const lookup = buildCombinedLookup(ctx);
  const { manifest, phase2 } = ctx;
  const prices = options?.prices;
  const steps: NextStepRecommendation[] = [];

  // 0. Terminal lock check (Corrupted / Mirrored)
  if (item.corrupted || item.mirrored) {
    steps.push({
      id: 'next-locked',
      priority: 100,
      kind: 'locked',
      titleKey: item.corrupted ? 'advisor.next.corrupted.title' : 'advisor.next.mirrored.title',
      whyKey: item.corrupted ? 'advisor.next.corrupted.why' : 'advisor.next.mirrored.why',
      riskKey: 'advisor.next.lockedBadge',
      riskTone: 'danger',
      tools: [],
    });
    return { diagnosis: diag, steps };
  }

  const allAnalyzed = [...diag.prefixes, ...diag.suffixes];
  const keepSet =
    options?.keepUids ?? new Set(allAnalyzed.filter((m) => m.favorite || m.fractured).map((m) => m.uid));
  const replaceSet = options?.replaceUids ?? new Set<string>();

  // 1. Safe zero-RNG upgrades: Quality & Sockets
  if (diag.missingQuality > 0 && diag.qualityCurrency) {
    steps.push({
      id: 'next-quality',
      priority: 95,
      kind: 'quality',
      titleKey: 'advisor.next.quality.title',
      titleParams: {
        current: diag.currentQuality,
        max: diag.maxNormalQuality,
        currency: diag.qualityCurrency.name[lang],
      },
      whyKey: 'advisor.next.quality.why',
      tools: compactTools([qualityChip(diag.qualityCurrency)]),
      pickup: {
        tool: { kind: 'quality', key: diag.qualityCurrency.key },
        tab: 'sockets',
      },
    });
  }

  if (diag.missingSockets > 0 && diag.artificerCurrency) {
    steps.push({
      id: 'next-sockets',
      priority: 92,
      kind: 'socket',
      titleKey: 'advisor.next.sockets.title',
      titleParams: { current: diag.currentSockets, max: diag.maxNormalSockets },
      whyKey: 'advisor.next.sockets.why',
      tools: compactTools([qualityChip(diag.artificerCurrency)]),
      pickup: {
        tool: { kind: 'quality', key: diag.artificerCurrency.key },
        tab: 'sockets',
      },
    });
  }

  // 2. Normal / Magic early progression
  if (item.rarity === 'normal') {
    steps.push({
      id: 'next-normal-transmute',
      priority: 90,
      kind: 'upgrade',
      titleKey: 'advisor.next.normal.title',
      whyKey: 'advisor.next.normal.why',
      tools: compactTools([orbChip(manifest, 'transmutation'), orbChip(manifest, 'alchemy')]),
      pickup: {
        tool: { kind: 'orb', key: 'transmutation' },
        tab: 'orbs',
      },
    });
    return { diagnosis: diag, steps: steps.sort((a, b) => b.priority - a.priority) };
  }

  if (item.rarity === 'magic') {
    const totalMagic = diag.prefixes.length + diag.suffixes.length;
    if (totalMagic < 2) {
      steps.push({
        id: 'next-magic-aug',
        priority: 89,
        kind: 'upgrade',
        titleKey: 'advisor.next.magicAug.title',
        whyKey: 'advisor.next.magicAug.why',
        tools: compactTools([orbChip(manifest, 'augmentation')]),
        pickup: {
          tool: { kind: 'orb', key: 'augmentation' },
          tab: 'orbs',
        },
      });
    } else {
      steps.push({
        id: 'next-magic-regal',
        priority: 89,
        kind: 'upgrade',
        titleKey: 'advisor.next.magicRegal.title',
        whyKey: 'advisor.next.magicRegal.why',
        tools: compactTools([orbChip(manifest, 'regal')]),
        pickup: {
          tool: { kind: 'orb', key: 'regal' },
          tab: 'orbs',
        },
      });
    }
    return { diagnosis: diag, steps: steps.sort((a, b) => b.priority - a.priority) };
  }

  // 3. Rare item surgery: Omen of Whittling + Chaos Orb for lowest-ilvl unwanted mod
  const whittlingRes = resolveChaosRemovalTargets(item, lookup.mods, ['whittling']);
  if (whittlingRes.targets.length > 0 && phase2) {
    const whittlingVictims = whittlingRes.targets
      .map((t) => allAnalyzed.find((m) => m.uid === t.roll.uid))
      .filter((m): m is AnalyzedMod => Boolean(m));

    const unwantedVictim = whittlingVictims.find((v) => replaceSet.has(v.uid));
    const safeImplicitVictim =
      !unwantedVictim && whittlingRes.isUniqueGuaranteed
        ? whittlingVictims.find((v) => !keepSet.has(v.uid) && !v.fractured)
        : undefined;
    const victim = unwantedVictim ?? safeImplicitVictim;

    if (victim && !keepSet.has(victim.uid)) {
      const guaranteed = whittlingRes.isUniqueGuaranteed;
      const whittlingTools = compactTools([omenChip(phase2, 'whittling'), orbChip(manifest, 'chaos')]);
      const whittlingProb = estimateLiveBenchUpgradeProb(item, base, ctx, {
        ignoreRollUid: victim.uid,
        allowFullSideIfRemovable: true,
        victimSuccessRate: guaranteed ? 1 : 1 / Math.max(1, whittlingVictims.length),
      });
      steps.push({
        id: 'next-whittling',
        priority: unwantedVictim ? 96 : 84,
        kind: 'whittling',
        titleKey: guaranteed
          ? 'advisor.next.whittlingExact.title'
          : 'advisor.next.whittlingTie.title',
        titleParams: { mod: victim.text[lang], ilvl: victim.reqLevel },
        whyKey: guaranteed
          ? 'advisor.next.whittlingExact.why'
          : 'advisor.next.whittlingTie.why',
        whyParams: {
          mod: victim.text[lang],
          ilvl: victim.reqLevel,
          count: whittlingVictims.length,
        },
        riskKey: !guaranteed ? 'advisor.risk.whittlingTie' : undefined,
        riskTone: !guaranteed ? 'warn' : undefined,
        tools: whittlingTools,
        costEstimate:
          whittlingTools.length > 0
            ? evaluateStepBreakEven(whittlingTools, whittlingProb, prices)
            : undefined,
        pickup: {
          tool: { kind: 'orb', key: 'chaos' },
          tab: 'orbs',
          omenKeys: ['whittling'],
        },
      });
    }
  }

  // 4. Unwanted mods concentrated on one side while the other side has kept mods -> Sinistral/Dextral Erasure
  const replaceMods = allAnalyzed.filter((m) => replaceSet.has(m.uid) && !m.fractured);
  if (replaceMods.length > 0 && phase2) {
    const allReplacePrefixes = replaceMods.every((m) => m.side === 'prefix');
    const allReplaceSuffixes = replaceMods.every((m) => m.side === 'suffix');
    const keptSuffixes = diag.suffixes.some((m) => keepSet.has(m.uid));
    const keptPrefixes = diag.prefixes.some((m) => keepSet.has(m.uid));

    if (allReplacePrefixes && keptSuffixes && !steps.some((s) => s.kind === 'whittling')) {
      const removablePrefCount = diag.prefixes.filter((m) => !m.fractured).length;
      const sinTools = compactTools([omenChip(phase2, 'sinistral_erasure'), orbChip(manifest, 'chaos')]);
      const sinProb = estimateLiveBenchUpgradeProb(item, base, ctx, {
        allowFullSideIfRemovable: true,
        removableSides: { prefix: true, suffix: false },
        victimSuccessRate: replaceMods.length / Math.max(1, removablePrefCount),
      });
      steps.push({
        id: 'next-sinistral-erasure',
        priority: 86,
        kind: 'directed-clean',
        titleKey: 'advisor.next.directedClean.title',
        titleParams: { side: sideLabel('prefix', lang) },
        whyKey: 'advisor.next.directedClean.why',
        whyParams: {
          targetSide: sideLabel('prefix', lang),
          safeSide: sideLabel('suffix', lang),
        },
        riskKey: 'advisor.risk.sideReroll',
        riskTone: 'warn',
        tools: sinTools,
        costEstimate:
          sinTools.length > 0 ? evaluateStepBreakEven(sinTools, sinProb, prices) : undefined,
        pickup: {
          tool: { kind: 'orb', key: 'chaos' },
          tab: 'orbs',
          omenKeys: ['sinistral_erasure'],
        },
      });
    } else if (allReplaceSuffixes && keptPrefixes && !steps.some((s) => s.kind === 'whittling')) {
      const removableSuffCount = diag.suffixes.filter((m) => !m.fractured).length;
      const dexTools = compactTools([omenChip(phase2, 'dextral_erasure'), orbChip(manifest, 'chaos')]);
      const dexProb = estimateLiveBenchUpgradeProb(item, base, ctx, {
        allowFullSideIfRemovable: true,
        removableSides: { prefix: false, suffix: true },
        victimSuccessRate: replaceMods.length / Math.max(1, removableSuffCount),
      });
      steps.push({
        id: 'next-dextral-erasure',
        priority: 86,
        kind: 'directed-clean',
        titleKey: 'advisor.next.directedClean.title',
        titleParams: { side: sideLabel('suffix', lang) },
        whyKey: 'advisor.next.directedClean.why',
        whyParams: {
          targetSide: sideLabel('suffix', lang),
          safeSide: sideLabel('prefix', lang),
        },
        riskKey: 'advisor.risk.sideReroll',
        riskTone: 'warn',
        tools: dexTools,
        costEstimate:
          dexTools.length > 0 ? evaluateStepBreakEven(dexTools, dexProb, prices) : undefined,
        pickup: {
          tool: { kind: 'orb', key: 'chaos' },
          tab: 'orbs',
          omenKeys: ['dextral_erasure'],
        },
      });
    }
  }

  // 5. Well of Souls on open side when no Desecrated mod exists yet
  if (!diag.desecratedMod && (diag.openPrefixes > 0 || diag.openSuffixes > 0) && diag.compatibleBone) {
    const openSideNames = [
      diag.openPrefixes > 0 ? sideLabel('prefix', lang) : '',
      diag.openSuffixes > 0 ? sideLabel('suffix', lang) : '',
    ]
      .filter(Boolean)
      .join(' / ');
    steps.push({
      id: 'next-well-of-souls',
      priority: 88,
      kind: 'well-of-souls',
      titleKey: 'advisor.next.wellOfSouls.title',
      titleParams: { bone: diag.compatibleBone.name[lang] },
      whyKey: 'advisor.next.wellOfSouls.why',
      whyParams: { sides: openSideNames },
      tools: compactTools([leagueChip(diag.compatibleBone)]),
      pickup: {
        tool: { kind: 'league', key: diag.compatibleBone.key },
        tab: 'leagues',
      },
    });
  }

  // 6. Directed Exaltation when one side is full of good mods & the other side is open
  if (diag.openPrefixes === 0 && diag.openSuffixes > 0 && phase2) {
    const dexExaltOrb = orbChip(manifest, 'exalted_greater') ?? orbChip(manifest, 'exalted');
    const dexExaltTools = compactTools([omenChip(phase2, 'dextral_exaltation'), dexExaltOrb]);
    const dexProb = estimateLiveBenchUpgradeProb(item, base, ctx, {
      side: 'suffix',
      minModLevel: dexExaltOrb?.id === 'orb:exalted_greater' ? 35 : 0,
    });
    steps.push({
      id: 'next-dextral-exalt',
      priority: 82,
      kind: 'directed-exalt',
      titleKey: 'advisor.next.directedExalt.title',
      titleParams: { side: sideLabel('suffix', lang) },
      whyKey: 'advisor.next.directedExalt.why',
      whyParams: {
        openSide: sideLabel('suffix', lang),
        fullSide: sideLabel('prefix', lang),
      },
      tools: dexExaltTools,
      costEstimate:
        dexExaltTools.length > 0 ? evaluateStepBreakEven(dexExaltTools, dexProb, prices) : undefined,
      pickup: {
        tool: { kind: 'orb', key: 'exalted' },
        tab: 'orbs',
        omenKeys: ['dextral_exaltation'],
      },
    });
  } else if (diag.openSuffixes === 0 && diag.openPrefixes > 0 && phase2) {
    const sinExaltOrb = orbChip(manifest, 'exalted_greater') ?? orbChip(manifest, 'exalted');
    const sinExaltTools = compactTools([omenChip(phase2, 'sinistral_exaltation'), sinExaltOrb]);
    const sinProb = estimateLiveBenchUpgradeProb(item, base, ctx, {
      side: 'prefix',
      minModLevel: sinExaltOrb?.id === 'orb:exalted_greater' ? 35 : 0,
    });
    steps.push({
      id: 'next-sinistral-exalt',
      priority: 82,
      kind: 'directed-exalt',
      titleKey: 'advisor.next.directedExalt.title',
      titleParams: { side: sideLabel('prefix', lang) },
      whyKey: 'advisor.next.directedExalt.why',
      whyParams: {
        openSide: sideLabel('prefix', lang),
        fullSide: sideLabel('suffix', lang),
      },
      tools: sinExaltTools,
      costEstimate:
        sinExaltTools.length > 0 ? evaluateStepBreakEven(sinExaltTools, sinProb, prices) : undefined,
      pickup: {
        tool: { kind: 'orb', key: 'exalted' },
        tab: 'orbs',
        omenKeys: ['sinistral_exaltation'],
      },
    });
  } else if (diag.openPrefixes > 0 || diag.openSuffixes > 0) {
    const exaltChip = orbChip(manifest, 'exalted');
    const openProb = estimateLiveBenchUpgradeProb(item, base, ctx);
    steps.push({
      id: 'next-exalt-open',
      priority: 76,
      kind: 'exalt',
      titleKey: 'advisor.next.exaltOpen.title',
      whyKey: 'advisor.next.exaltOpen.why',
      whyParams: { openP: diag.openPrefixes, openS: diag.openSuffixes },
      tools: compactTools([exaltChip]),
      costEstimate: exaltChip ? evaluateStepBreakEven([exaltChip], openProb, prices) : undefined,
      pickup: {
        tool: { kind: 'orb', key: 'exalted' },
        tab: 'orbs',
      },
    });
  }

  // 7. Conquerors Bloodvial on unwanted non-fractured suffix
  const unwantedSuffix = diag.suffixes.find((m) => replaceSet.has(m.uid) && !m.fractured);
  if (unwantedSuffix && diag.compatibleCowBloodvial) {
    steps.push({
      id: 'next-cow-bloodvial',
      priority: 80,
      kind: 'cow',
      titleKey: 'advisor.next.cowBloodvial.title',
      titleParams: { item: diag.compatibleCowBloodvial.name[lang], mod: unwantedSuffix.text[lang] },
      whyKey: 'advisor.next.cowBloodvial.why',
      whyParams: { mod: unwantedSuffix.text[lang] },
      riskKey: 'advisor.risk.cowReplace',
      riskTone: 'warn',
      tools: compactTools([leagueChip(diag.compatibleCowBloodvial)]),
      pickup: {
        tool: { kind: 'league', key: diag.compatibleCowBloodvial.key },
        tab: 'leagues',
      },
    });
  }

  // 8. Divine Orb numeric polish when item has ≥ 3 mods and no pending unwanted replacement
  const hasMutableRoll = allAnalyzed.some((m) => {
    if (m.fractured) return false;
    const def = lookup.mods[m.modId];
    return Boolean(def?.stats.some((s) => s.max > s.min));
  });
  if (allAnalyzed.length >= 3 && replaceMods.length === 0 && hasMutableRoll) {
    steps.push({
      id: 'next-divine',
      priority: 60,
      kind: 'divine',
      titleKey: 'advisor.next.divine.title',
      whyKey: 'advisor.next.divine.why',
      riskKey: 'advisor.risk.divineReroll',
      riskTone: 'warn',
      tools: compactTools([orbChip(manifest, 'divine')]),
      pickup: {
        tool: { kind: 'orb', key: 'divine' },
        tab: 'orbs',
      },
    });
  }

  // 9. Priority Volume Craft Verdict: Discard & restart on a fresh base when unfractured & poor mods OR rescue > basePrice
  const hasKeptFractured = Boolean(diag.fracturedMod && keepSet.has(diag.fracturedMod.uid));
  if (!hasKeptFractured) {
    const keptCount = allAnalyzed.filter((m) => keepSet.has(m.uid)).length;
    const unwantedCount = allAnalyzed.filter((m) => !keepSet.has(m.uid) && !m.fractured).length;
    const rescueExceedsBase = steps.find(
      (s) =>
        (s.kind === 'whittling' || s.kind === 'directed-clean') &&
        s.costEstimate?.verdict === 'volume-craft',
    );
    const badModRatioTrigger =
      keptCount <= 1 &&
      (replaceMods.length >= 2 || (allAnalyzed.length >= 3 && unwantedCount >= 2));

    if (badModRatioTrigger || rescueExceedsBase) {
      const freshBase = createItemFromBase(
        base,
        item.ilvl,
        item.patch,
        item.affixLimits,
        ctx.classData.implicitMods,
      );
      const primaryRescue =
        rescueExceedsBase ??
        steps.find((s) => s.kind === 'whittling' || s.kind === 'directed-clean');
      steps.push({
        id: 'next-volume-craft',
        priority: 99,
        kind: 'volume-craft',
        titleKey: 'advisor.next.volumeCraft.title',
        whyKey: rescueExceedsBase
          ? 'advisor.next.volumeCraft.whyBreakEven'
          : 'advisor.next.volumeCraft.whyBadMods',
        whyParams: rescueExceedsBase
          ? {
              total: formatAdvisorNumber(rescueExceedsBase.costEstimate?.expectedTotalCost ?? 0),
              base: formatAdvisorNumber(rescueExceedsBase.costEstimate?.basePrice ?? 0),
              unit: advisorUnitLabel(rescueExceedsBase.costEstimate?.priceUnit ?? 'div'),
            }
          : {
              kept: keptCount,
              unwanted: Math.max(replaceMods.length, unwantedCount),
            },
        tools: [],
        costEstimate: primaryRescue?.costEstimate,
        freshBaseAction: { item: freshBase },
      });
    }
  }

  return {
    diagnosis: diag,
    steps: steps.sort((a, b) => b.priority - a.priority),
  };
}

/**
 * Collects unique currencies/omens/essences used across active routes or next steps
 * so the optional League Prices bar displays only directly relevant items.
 */
export function collectRelevantPriceTools(
  routes: CraftRoute[],
  nextSteps: NextStepRecommendation[],
): AdvisorToolChip[] {
  const seen = new Set<string>();
  const out: AdvisorToolChip[] = [];
  const push = (chip: AdvisorToolChip) => {
    if (seen.has(chip.id)) return;
    seen.add(chip.id);
    out.push(chip);
  };
  for (const rt of routes) {
    for (const st of rt.steps) {
      if (st.costEstimate) {
        for (const t of st.costEstimate.perAttemptTools) push(t);
      }
    }
  }
  for (const ns of nextSteps) {
    if (ns.costEstimate) {
      for (const t of ns.costEstimate.perAttemptTools) push(t);
    }
  }
  for (const rt of routes) {
    for (const st of rt.steps) {
      for (const t of st.tools) {
        if (t.kind !== 'quality') push(t);
      }
    }
  }
  for (const ns of nextSteps) {
    for (const t of ns.tools) {
      if (t.kind !== 'quality') push(t);
    }
  }
  return out;
}
