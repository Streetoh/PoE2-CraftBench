import type { CurrencyKey } from '../data/types';

/**
 * Editable Greater/Perfect minimum modifier level thresholds (Issue #2).
 * Source: PoE 2 community data; adjust here if GGG updates thresholds in a patch.
 */
export const CURRENCY_MIN_MOD_LEVEL: Record<CurrencyKey, number> = {
  transmutation: 0,
  transmutation_greater: 55,
  transmutation_perfect: 70,

  augmentation: 0,
  augmentation_greater: 55,
  augmentation_perfect: 70,

  regal: 0,
  regal_greater: 35,
  regal_perfect: 50,

  alchemy: 0,

  exalted: 0,
  exalted_greater: 35,
  exalted_perfect: 50,

  chaos: 0,
  chaos_greater: 35,
  chaos_perfect: 50,

  annulment: 0,
  divine: 0,
  fracturing: 0,
  vaal: 0,
  mirror: 0,
};

/**
 * Sockets by item class (Issue #4 — independent PoE 2 rune sockets, never linked).
 */
export const SOCKETS_BY_CLASS: Record<string, number> = {
  // 0 sockets
  ring: 0,
  amulet: 0,
  belt: 0,
  quiver: 0,
  jewel: 0,
  // 2 sockets
  'body-armour': 2,
  'two-hand-sword': 2,
  'two-hand-axe': 2,
  'two-hand-mace': 2,
  warstaff: 2,
  staff: 2,
  bow: 2,
  crossbow: 2,
  talisman: 2,
  // 1 socket
  helmet: 1,
  gloves: 1,
  boots: 1,
  'tower-shield': 1,
  targe: 1,
  'crest-shield': 1,
  buckler: 1,
  focus: 1,
  'one-hand-sword': 1,
  'one-hand-axe': 1,
  'one-hand-mace': 1,
  spear: 1,
  claw: 1,
  dagger: 1,
  flail: 1,
  wand: 1,
  sceptre: 1,
};

export const VAAL_EXCEED_QUALITY_CLASSES = new Set(['wand', 'staff', 'sceptre']);

export const VAAL_EXCEED_SOCKET_CLASSES = new Set([
  'body-armour',
  'helmet',
  'gloves',
  'boots',
  'tower-shield',
  'targe',
  'crest-shield',
  'buckler',
  'focus',
  'one-hand-sword',
  'one-hand-axe',
  'one-hand-mace',
  'spear',
  'claw',
  'dagger',
  'flail',
  'two-hand-sword',
  'two-hand-axe',
  'two-hand-mace',
  'warstaff',
  'bow',
  'crossbow',
  'talisman',
]);

export interface VaalOutcomeSpec {
  id: 'nothing' | 'implicit' | 'reroll' | 'exceed';
  labelKey:
    | 'risk.vaal.outcome.nothing'
    | 'risk.vaal.outcome.implicit'
    | 'risk.vaal.outcome.reroll'
    | 'risk.vaal.outcome.exceed';
  probabilityPublished: false;
}

/**
 * 4 real PoE 2 Vaal Orb outcomes on Magic/Rare equipment (Omen of Corruption removes 'nothing').
 * Issue #1: NEVER invent Vaal Orb percentages. Show "probability unpublished".
 */
export const VAAL_OUTCOMES: readonly VaalOutcomeSpec[] = [
  { id: 'nothing', labelKey: 'risk.vaal.outcome.nothing', probabilityPublished: false },
  { id: 'implicit', labelKey: 'risk.vaal.outcome.implicit', probabilityPublished: false },
  { id: 'reroll', labelKey: 'risk.vaal.outcome.reroll', probabilityPublished: false },
  { id: 'exceed', labelKey: 'risk.vaal.outcome.exceed', probabilityPublished: false },
];

export function isAddOrb(key: CurrencyKey): boolean {
  return (
    key.startsWith('transmutation') ||
    key.startsWith('augmentation') ||
    key.startsWith('regal') ||
    key.startsWith('exalted') ||
    key === 'alchemy'
  );
}

export function isChaosOrb(key: CurrencyKey): boolean {
  return key.startsWith('chaos');
}
