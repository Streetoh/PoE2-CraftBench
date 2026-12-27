import type { TranslationKey } from '../../i18n/locales/en';
import type { BaseItem } from './types';

export type BaseStatKind =
  | 'armour'
  | 'evasion'
  | 'energyShield'
  | 'ward'
  | 'block'
  | 'physDamage'
  | 'crit'
  | 'aps';

export interface BaseStatBadge {
  kind: BaseStatKind;
  labelKey: TranslationKey;
  value: string;
}

/**
 * Pure extractor for full, human-readable, color-coded stat badges in BaseSelector.
 * Never returns cryptic abbreviations like AR, EV, ES, WD, or BLK.
 */
export function buildBaseStatBadges(base: BaseItem): BaseStatBadge[] {
  const badges: BaseStatBadge[] = [];
  const { props } = base;

  if (props.armour?.max && props.armour.max > 0) {
    badges.push({
      kind: 'armour',
      labelKey: 'basePicker.stat.armour',
      value: String(props.armour.max),
    });
  }
  if (props.evasion?.max && props.evasion.max > 0) {
    badges.push({
      kind: 'evasion',
      labelKey: 'basePicker.stat.evasion',
      value: String(props.evasion.max),
    });
  }
  if (props.energy_shield?.max && props.energy_shield.max > 0) {
    badges.push({
      kind: 'energyShield',
      labelKey: 'basePicker.stat.energyShield',
      value: String(props.energy_shield.max),
    });
  }
  if (props.ward?.max && props.ward.max > 0) {
    badges.push({
      kind: 'ward',
      labelKey: 'basePicker.stat.ward',
      value: String(props.ward.max),
    });
  }
  if (props.block && props.block > 0) {
    badges.push({
      kind: 'block',
      labelKey: 'basePicker.stat.block',
      value: `${props.block}%`,
    });
  }
  if (props.physical_damage_max && props.physical_damage_max > 0) {
    badges.push({
      kind: 'physDamage',
      labelKey: 'basePicker.stat.physDamage',
      value: `${props.physical_damage_min ?? 0}–${props.physical_damage_max}`,
    });
  }
  if (props.critical_strike_chance && props.critical_strike_chance > 0) {
    badges.push({
      kind: 'crit',
      labelKey: 'basePicker.stat.crit',
      value: `${(props.critical_strike_chance / 100).toFixed(2)}%`,
    });
  }
  if (props.attack_time && props.attack_time > 0) {
    badges.push({
      kind: 'aps',
      labelKey: 'basePicker.stat.aps',
      value: (1000 / props.attack_time).toFixed(2),
    });
  }

  return badges;
}
