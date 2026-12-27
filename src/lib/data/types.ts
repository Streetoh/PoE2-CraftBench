import type { TranslationKey } from '../../i18n/locales/en';

export type LocalizedText = {
  en: string;
  es: string;
};

export type AffixSide = 'prefix' | 'suffix';
export type ModSide = AffixSide | 'corrupted' | 'implicit';
export type Rarity = 'normal' | 'magic' | 'rare';
export type WeightMode = 'estimated' | 'uniform';

export type CurrencyTier = 'base' | 'greater' | 'perfect';
export type CurrencyGroup = 'upgrade' | 'add' | 'reroll' | 'special';

export type OmenGroup =
  | 'exalted'
  | 'chaos'
  | 'annulment'
  | 'regal'
  | 'alchemy'
  | 'essence'
  | 'special'
  | 'abyssal';

export type OmenKey =
  | 'sinistral_exaltation'
  | 'dextral_exaltation'
  | 'greater_exaltation'
  | 'homogenising_exaltation'
  | 'catalysing_exaltation'
  | 'whittling'
  | 'sinistral_erasure'
  | 'dextral_erasure'
  | 'sinistral_annulment'
  | 'dextral_annulment'
  | 'greater_annulment'
  | 'omen_of_light'
  | 'sinistral_coronation'
  | 'dextral_coronation'
  | 'homogenising_coronation'
  | 'sinistral_alchemy'
  | 'dextral_alchemy'
  | 'sinistral_crystallisation'
  | 'dextral_crystallisation'
  | 'blessed'
  | 'corruption'
  | 'sinistral_necromancy'
  | 'dextral_necromancy'
  | 'abyssal_echoes'
  | 'sovereign'
  | 'liege'
  | 'blackblooded';

export interface OmenMeta {
  id: string;
  key: OmenKey;
  group: OmenGroup;
  name: LocalizedText;
  description: LocalizedText;
  icon: string;
  remoteIcon?: string;
}

export type EssenceTier = 'lesser' | 'regular' | 'greater' | 'perfect' | 'corrupted';

export interface EssenceMeta {
  id: string;
  key: string;
  familyKey: string;
  tier: EssenceTier;
  mode: 'upgrade_magic' | 'reroll_rare';
  name: LocalizedText;
  description: LocalizedText;
  icon: string;
  remoteIcon?: string;
}

export type CatalystType =
  | 'life'
  | 'mana'
  | 'defences'
  | 'physical'
  | 'fire'
  | 'cold'
  | 'lightning'
  | 'chaos'
  | 'attack'
  | 'caster'
  | 'speed'
  | 'attribute'
  | 'minion';

export type QualityCurrencyKind =
  | 'armour'
  | 'martial_weapon'
  | 'caster_weapon'
  | 'artificer'
  | 'jewellery_catalyst'
  | 'jewel_catalyst';

export interface QualityCurrencyMeta {
  id: string;
  key: string;
  kind: QualityCurrencyKind;
  catalystType?: CatalystType;
  name: LocalizedText;
  description: LocalizedText;
  icon: string;
  remoteIcon?: string;
}

export interface AugmentStatEntry {
  id: string;
  value: number;
  local: boolean;
}

export interface AugmentEffect {
  categoryKey: string;
  targets: string[];
  text: { en: string[]; es: string[] };
  stats: AugmentStatEntry[];
}

export interface AugmentMeta {
  id: string;
  kind: 'rune' | 'soulcore';
  reqLevel: number;
  name: LocalizedText;
  icon: string;
  remoteIcon?: string;
  effects: AugmentEffect[];
}

export type LeagueItemAction = 'desecrate' | 'forgemark' | 'upgrade_tier' | 'bloodvial';

export interface LeagueItemMeta {
  id: string;
  key: string;
  league: 'abyssal' | 'conquerors';
  action: LeagueItemAction;
  targetSlot: string;
  minModLevel: number;
  bossTag?: string;
  name: LocalizedText;
  description: LocalizedText;
  icon: string;
  remoteIcon?: string;
}

export interface Phase2Data {
  omens: OmenMeta[];
  essences: EssenceMeta[];
  qualityCurrencies: QualityCurrencyMeta[];
  augments: AugmentMeta[];
  leagueItems: LeagueItemMeta[];
  desecratedMods: Record<string, ModDef>;
  conquerorsMods: Record<string, ModDef>;
  essenceSpecialMods: Record<string, ModDef>;
  statsEn: StatIndex;
  statsEs: StatIndex;
}

export type BenchTool =
  | { kind: 'orb'; key: CurrencyKey }
  | { kind: 'essence'; key: string }
  | { kind: 'quality'; key: string }
  | { kind: 'augment'; id: string }
  | { kind: 'league'; key: string };

export interface PendingDesecration {
  boneKey: string;
  options: Array<{ modId: string; side: AffixSide; values: number[] }>;
  canRerollEchoes: boolean;
  echoesUsed: boolean;
  removedRecord?: HistoryModRecord;
  omensUsed: OmenKey[];
}

export interface Checkpoint {
  id: string;
  name: string;
  createdAt: number;
  item: Item;
  spent: Partial<Record<string, number>>;
}

export type CurrencyKey =
  | 'transmutation'
  | 'transmutation_greater'
  | 'transmutation_perfect'
  | 'augmentation'
  | 'augmentation_greater'
  | 'augmentation_perfect'
  | 'regal'
  | 'regal_greater'
  | 'regal_perfect'
  | 'alchemy'
  | 'exalted'
  | 'exalted_greater'
  | 'exalted_perfect'
  | 'chaos'
  | 'chaos_greater'
  | 'chaos_perfect'
  | 'annulment'
  | 'divine'
  | 'fracturing'
  | 'vaal'
  | 'mirror';

export interface CurrencyMeta {
  id: string;
  key: CurrencyKey;
  family: string;
  tier: CurrencyTier;
  group: CurrencyGroup;
  minModLevel: number;
  name: LocalizedText;
  description: LocalizedText;
  icon: string;
  remoteIcon?: string;
}

export type BaseCategory =
  | 'armour'
  | 'offhand'
  | 'jewellery'
  | 'jewels'
  | 'weapons1h'
  | 'weapons2h';

export interface AffixLimits {
  prefix: number;
  suffix: number;
}

export interface ClassMeta {
  slug: string;
  itemClass: string;
  category: BaseCategory;
  label: LocalizedText;
  sockets: number;
  affixLimits: AffixLimits;
  baseCount: number;
  modCount: number;
}

export interface Manifest {
  patch: string;
  generatedAt: string;
  source: string;
  totalBases: number;
  classes: ClassMeta[];
  currencies: CurrencyMeta[];
  tags: string[];
}

export interface BaseProps {
  armour?: { min: number; max: number };
  evasion?: { min: number; max: number };
  energy_shield?: { min: number; max: number };
  ward?: { min: number; max: number };
  block?: number;
  physical_damage_min?: number;
  physical_damage_max?: number;
  attack_time?: number;
  critical_strike_chance?: number;
  movement_speed?: number;
  range?: number;
}

export interface BaseItem {
  id: string;
  classSlug: string;
  itemClass: string;
  name: LocalizedText;
  tags: string[];
  props: BaseProps;
  implicits: string[];
  reqs: {
    level: number;
    str: number;
    dex: number;
    int: number;
  };
  dropLevel: number;
  maxSockets: number;
  icon: string;
  remoteIcon?: string;
}

export interface StatRange {
  id: string;
  min: number;
  max: number;
}

export interface SpawnWeight {
  tag: string;
  w: number;
}

export interface GenWeight {
  tag: string;
  weight: number;
}

export interface ModDef {
  id: string;
  side: ModSide;
  family: string;
  groups: string[];
  reqLevel: number;
  stats: StatRange[];
  weights: SpawnWeight[];
  genWeights: GenWeight[];
  addsTags: string[];
  modTags: string[];
  name: LocalizedText;
  text: LocalizedText;
}

export interface StatCondition {
  min?: number;
  max?: number;
}

export interface StatVariant {
  condition: StatCondition[];
  format: string[];
  index_handlers: string[][];
  string: string;
}

export interface StatDescEntry {
  ids: string[];
  variants: StatVariant[];
}

export type StatIndex = Record<string, StatDescEntry>;

export interface ClassData {
  classMeta: ClassMeta;
  bases: BaseItem[];
  implicitMods: Record<string, ModDef>;
  mods: Record<string, ModDef>;
  statsEn: StatIndex;
  statsEs: StatIndex;
}

export interface CorruptedData {
  mods: Record<string, ModDef>;
  statsEn: StatIndex;
  statsEs: StatIndex;
}

export interface ModRoll {
  uid: string;
  modId: string;
  values: number[];
  fractured: boolean;
  favorite: boolean;
  desecrated?: boolean;
  conqueror?: boolean;
  forgemark?: boolean;
  essence?: boolean;
}

export interface ItemRequirements {
  level: number;
  str: number;
  dex: number;
  int: number;
}

export interface Item {
  uid: string;
  name?: string;
  baseId: string;
  baseName?: LocalizedText;
  classSlug: string;
  ilvl: number;
  rarity: Rarity;
  corrupted: boolean;
  mirrored: boolean;
  quality: number;
  catalystType?: CatalystType;
  runicWard?: number;
  reqs?: ItemRequirements;
  sockets: number;
  socketedAugments: Array<string | null>;
  customAugmentLines?: Array<string | null>;
  pendingDesecration?: PendingDesecration | null;
  affixLimits: AffixLimits;
  implicits: ModRoll[];
  corruptedImplicits: ModRoll[];
  prefixes: ModRoll[];
  suffixes: ModRoll[];
  patch: string;
}

export interface HistoryModRecord {
  modId: string;
  side: ModSide;
  values: number[];
  tier?: number;
}

export interface HistoryRerollRecord {
  modId: string;
  beforeValues: number[];
  afterValues: number[];
}

export interface HistoryEntry {
  step: number;
  kind:
    | 'base'
    | 'currency'
    | 'essence'
    | 'quality-orb'
    | 'artificer'
    | 'socket-augment'
    | 'unsocket-augment'
    | 'desecrate-reveal'
    | 'forgemark'
    | 'upgrade-tier'
    | 'bloodvial'
    | 'import'
    | 'checkpoint-restore'
    | 'architect-inject'
    | 'architect-remove'
    | 'architect-fracture'
    | 'quality'
    | 'ilvl'
    | 'mirror-load';
  currencyKey?: CurrencyKey;
  toolIcon?: string;
  toolRemoteIcon?: string;
  toolName?: LocalizedText;
  omensUsed?: OmenKey[];
  augmentName?: LocalizedText;
  socketIndex?: number;
  catalystType?: CatalystType;
  checkpointName?: string;
  added: HistoryModRecord[];
  removed: HistoryModRecord[];
  rerolled: HistoryRerollRecord[];
  fractured?: HistoryModRecord & { locked: boolean };
  corruptedOutcome?: 'nothing' | 'implicit' | 'reroll' | 'exceed-socket' | 'exceed-quality';
  qualityValue?: number;
  ilvlValue?: number;
  baseName?: LocalizedText;
}

export interface CraftLogEvent {
  type:
    | 'added'
    | 'removed'
    | 'replaced'
    | 'rerolled'
    | 'fractured'
    | 'alchemy'
    | 'corrupted-nothing'
    | 'corrupted-implicit'
    | 'corrupted-reroll'
    | 'corrupted-exceed-socket'
    | 'corrupted-exceed-quality'
    | 'mirrored';
  currencyKey: CurrencyKey;
  modId?: string;
  removedModId?: string;
  count?: number;
}

export type ReasonKey = Extract<TranslationKey, `reason.${string}`>;
