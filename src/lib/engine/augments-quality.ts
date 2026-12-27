import type {
  AugmentEffect,
  AugmentMeta,
  BaseItem,
  Item,
  QualityCurrencyMeta,
  ReasonKey,
} from '../data/types';
import { cloneItem } from './currency';

const ARMOUR_CLASSES = new Set([
  'body-armour',
  'helmet',
  'gloves',
  'boots',
  'tower-shield',
  'targe',
  'crest-shield',
  'buckler',
  'focus',
]);

const CASTER_WEAPON_CLASSES = new Set(['wand', 'staff', 'sceptre']);
const MARTIAL_WEAPON_CLASSES = new Set([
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
const JEWELLERY_CATALYST_CLASSES = new Set(['ring', 'amulet']);

export function getMaxQuality(item: Item): number {
  const hasBreachEssence = [...item.prefixes, ...item.suffixes].some(
    (r) => r.modId === 'EssenceBreach',
  );
  return hasBreachEssence ? 40 : 20;
}

export function getQualityStep(item: Item): number {
  if (item.rarity === 'normal') return 5;
  if (item.rarity === 'magic') return 2;
  return 1;
}

/**
 * Matches the applicable AugmentEffect from RePoE augments.json for a specific base item.
 */
export function matchAugmentEffectForBase(
  augment: AugmentMeta,
  base: BaseItem,
): AugmentEffect | null {
  const slug = base.classSlug;
  const isArmour = ARMOUR_CLASSES.has(slug) && slug !== 'focus';
  const isShield =
    slug === 'tower-shield' || slug === 'targe' || slug === 'crest-shield' || slug === 'buckler';
  const isCaster = CASTER_WEAPON_CLASSES.has(slug);
  const isMartial = MARTIAL_WEAPON_CLASSES.has(slug);

  const exactPriority: string[] = [];
  if (slug === 'body-armour') exactPriority.push('Body Armour');
  if (slug === 'helmet') exactPriority.push('Helmet');
  if (slug === 'gloves') exactPriority.push('Gloves');
  if (slug === 'boots') exactPriority.push('Boots');
  if (slug === 'focus') exactPriority.push('Focus');
  if (slug === 'buckler') exactPriority.push('Buckler', 'Buckler or Targe');
  if (slug === 'targe') exactPriority.push('Buckler or Targe');
  if (slug === 'tower-shield' || slug === 'crest-shield') exactPriority.push('Non-parrying Shields');
  if (isShield) exactPriority.push('Shield');
  if (slug === 'bow') exactPriority.push('Bow', 'Crossbow Bow or Spear');
  if (slug === 'crossbow') exactPriority.push('Crossbow', 'Crossbow Bow or Spear');
  if (slug === 'spear') exactPriority.push('Spear', 'Quarterstaff or Spear', 'Crossbow Bow or Spear');
  if (slug === 'warstaff') exactPriority.push('Quarterstaff', 'Quarterstaff or Spear', 'One Hand Mace or Quarterstaff');
  if (slug === 'one-hand-mace') exactPriority.push('One Hand Mace', 'One Hand Mace or Quarterstaff', 'Maces or Talisman');
  if (slug === 'two-hand-mace') exactPriority.push('Two Hand Mace', 'Maces or Talisman');
  if (slug === 'one-hand-sword') exactPriority.push('One Hand Sword', 'Sword');
  if (slug === 'two-hand-sword') exactPriority.push('Sword');
  if (slug === 'dagger') exactPriority.push('Dagger');
  if (slug === 'talisman') exactPriority.push('Talisman', 'Maces or Talisman');
  if (slug === 'wand') exactPriority.push('Wand', 'Wand or Staff');
  if (slug === 'staff') exactPriority.push('Staff', 'Wand or Staff');
  if (slug === 'sceptre') exactPriority.push('Sceptre');

  if (isArmour) exactPriority.push('Armour');
  if (isMartial) exactPriority.push('Martial Weapon', 'Martial Weapon Wand or Staff', 'Martial Or Caster Weapon');
  if (isCaster) exactPriority.push('Caster Weapon', 'Wand or Staff', 'Martial Weapon Wand or Staff', 'Martial Or Caster Weapon');
  exactPriority.push('All');

  for (const key of exactPriority) {
    const found = augment.effects.find((ef) => ef.categoryKey === key);
    if (found) return found;
  }
  return null;
}

export function canApplyQualityCurrency(
  item: Item,
  qMeta: QualityCurrencyMeta,
  base: BaseItem,
): { ok: true } | { ok: false; reason: ReasonKey } {
  if (item.corrupted) return { ok: false, reason: 'reason.corrupted' };
  if (item.mirrored) return { ok: false, reason: 'reason.mirrored' };

  const slug = base.classSlug;
  const maxQ = getMaxQuality(item);

  switch (qMeta.kind) {
    case 'armour':
      if (!ARMOUR_CLASSES.has(slug) || slug === 'focus') {
        return { ok: false, reason: 'reason.wrongItemClass' };
      }
      if (item.quality >= maxQ) return { ok: false, reason: 'reason.maxQuality' };
      return { ok: true };

    case 'martial_weapon':
      if (!MARTIAL_WEAPON_CLASSES.has(slug)) {
        return { ok: false, reason: 'reason.wrongItemClass' };
      }
      if (item.quality >= maxQ) return { ok: false, reason: 'reason.maxQuality' };
      return { ok: true };

    case 'caster_weapon':
      if (!CASTER_WEAPON_CLASSES.has(slug)) {
        return { ok: false, reason: 'reason.wrongItemClass' };
      }
      if (item.quality >= maxQ) return { ok: false, reason: 'reason.maxQuality' };
      return { ok: true };

    case 'jewellery_catalyst':
      if (!JEWELLERY_CATALYST_CLASSES.has(slug)) {
        return { ok: false, reason: 'reason.wrongItemClass' };
      }
      if (item.catalystType === qMeta.catalystType && item.quality >= maxQ) {
        return { ok: false, reason: 'reason.maxQuality' };
      }
      return { ok: true };

    case 'jewel_catalyst':
      if (slug !== 'jewel') {
        return { ok: false, reason: 'reason.wrongItemClass' };
      }
      if (item.catalystType === qMeta.catalystType && item.quality >= maxQ) {
        return { ok: false, reason: 'reason.maxQuality' };
      }
      return { ok: true };

    case 'artificer': {
      if (base.maxSockets <= 0) {
        return { ok: false, reason: 'reason.noSocketsAllowed' };
      }
      if (item.sockets >= base.maxSockets) {
        return { ok: false, reason: 'reason.maxSockets' };
      }
      return { ok: true };
    }
  }
}

export function applyQualityCurrency(
  sourceItem: Item,
  qMeta: QualityCurrencyMeta,
  base: BaseItem,
): Item {
  const check = canApplyQualityCurrency(sourceItem, qMeta, base);
  if (!check.ok) return sourceItem;
  const item = cloneItem(sourceItem);

  if (qMeta.kind === 'artificer') {
    item.sockets = Math.min(base.maxSockets, item.sockets + 1);
    while (item.socketedAugments.length < item.sockets) {
      item.socketedAugments.push(null);
    }
    return item;
  }

  const maxQ = getMaxQuality(item);
  const step = getQualityStep(item);

  if (qMeta.kind === 'jewellery_catalyst' || qMeta.kind === 'jewel_catalyst') {
    if (item.catalystType !== qMeta.catalystType) {
      item.catalystType = qMeta.catalystType;
      item.quality = Math.min(maxQ, step);
    } else {
      item.quality = Math.min(maxQ, item.quality + step);
    }
    return item;
  }

  item.quality = Math.min(maxQ, item.quality + step);
  return item;
}

export function canSocketAugment(
  item: Item,
  augment: AugmentMeta,
  base: BaseItem,
  socketIndex?: number,
): { ok: true; effect: AugmentEffect; targetIndex: number } | { ok: false; reason: ReasonKey } {
  if (item.corrupted) return { ok: false, reason: 'reason.corrupted' };
  if (item.mirrored) return { ok: false, reason: 'reason.mirrored' };
  if (item.sockets <= 0) return { ok: false, reason: 'reason.noSocketsAllowed' };

  const effect = matchAugmentEffectForBase(augment, base);
  if (!effect) return { ok: false, reason: 'reason.augmentIncompatible' };

  if (socketIndex !== undefined) {
    if (socketIndex < 0 || socketIndex >= item.sockets) {
      return { ok: false, reason: 'reason.noSocketsAllowed' };
    }
    return { ok: true, effect, targetIndex: socketIndex };
  }

  // Default to first empty socket, or socket 0 if replacing
  const emptyIdx = item.socketedAugments.slice(0, item.sockets).findIndex((s) => !s);
  return { ok: true, effect, targetIndex: emptyIdx !== -1 ? emptyIdx : 0 };
}

export function socketAugment(
  sourceItem: Item,
  augment: AugmentMeta,
  base: BaseItem,
  socketIndex?: number,
): { item: Item; targetIndex: number; effect: AugmentEffect | null } {
  const check = canSocketAugment(sourceItem, augment, base, socketIndex);
  if (!check.ok) return { item: sourceItem, targetIndex: -1, effect: null };
  const item = cloneItem(sourceItem);
  while (item.socketedAugments.length < item.sockets) item.socketedAugments.push(null);
  item.socketedAugments[check.targetIndex] = augment.id;
  return { item, targetIndex: check.targetIndex, effect: check.effect };
}

export function unsocketAugment(sourceItem: Item, socketIndex: number): Item {
  if (sourceItem.corrupted || sourceItem.mirrored) return sourceItem;
  if (socketIndex < 0 || socketIndex >= sourceItem.sockets) return sourceItem;
  const item = cloneItem(sourceItem);
  while (item.socketedAugments.length < item.sockets) item.socketedAugments.push(null);
  item.socketedAugments[socketIndex] = null;
  return item;
}
