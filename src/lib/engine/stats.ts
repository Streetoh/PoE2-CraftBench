import type { AugmentMeta, BaseItem, Item, ModDef } from '../data/types';
import { matchAugmentEffectForBase } from './augments-quality';

export interface StatValue {
  value: number;
  modified: boolean;
}

export interface DamageRange {
  min: number;
  max: number;
  modified: boolean;
}

export interface ResistSummary {
  fire: number;
  cold: number;
  lightning: number;
  chaos: number;
}

export interface DisplayStats {
  armour?: StatValue;
  evasion?: StatValue;
  energyShield?: StatValue;
  ward?: StatValue;
  block?: StatValue;
  physDamage?: DamageRange;
  fireDamage?: DamageRange;
  coldDamage?: DamageRange;
  lightningDamage?: DamageRange;
  chaosDamage?: DamageRange;
  aps?: StatValue;
  critChance?: StatValue;
  pdps?: number;
  edps?: number;
  cdps?: number;
  totalDps?: number;
  resistances: ResistSummary;
  quality: number;
}

function sumStats(
  item: Item,
  base: BaseItem,
  allMods: Record<string, ModDef>,
  augmentsById?: Map<string, AugmentMeta>,
): { local: Map<string, number>; all: Map<string, number> } {
  const local = new Map<string, number>();
  const all = new Map<string, number>();
  let runeEffectPct = 0;

  const rolls = [...item.implicits, ...item.corruptedImplicits, ...item.prefixes, ...item.suffixes];
  for (const r of rolls) {
    const def = allMods[r.modId];
    if (!def) continue;
    for (let i = 0; i < def.stats.length; i++) {
      const id = def.stats[i].id;
      const v = r.values[i] ?? 0;
      all.set(id, (all.get(id) ?? 0) + v);
      if (id.startsWith('local_')) {
        local.set(id, (local.get(id) ?? 0) + v);
      }
      if (id === 'local_rune_effect_+%') {
        runeEffectPct += v;
      }
    }
  }

  // Include socketed Runes & Soul Cores scaled by rune effect modifiers
  if (augmentsById && Array.isArray(item.socketedAugments)) {
    const mult = 1 + runeEffectPct / 100;
    for (const augId of item.socketedAugments.slice(0, item.sockets)) {
      if (!augId) continue;
      const aug = augmentsById.get(augId);
      if (!aug) continue;
      const eff = matchAugmentEffectForBase(aug, base);
      if (!eff) continue;
      for (const s of eff.stats) {
        const val = Math.round(s.value * mult);
        all.set(s.id, (all.get(s.id) ?? 0) + val);
        if (s.local || s.id.startsWith('local_')) {
          local.set(s.id, (local.get(s.id) ?? 0) + val);
        }
      }
    }
  }

  return { local, all };
}

function g(map: Map<string, number>, key: string): number {
  return map.get(key) ?? 0;
}

/**
 * Recomputes PoE 2 item defences / weapon DPS / resistances live from base properties,
 * quality, local_* modifiers, and socketed Runes/Soul Cores.
 */
export function computeDisplayStats(
  item: Item,
  base: BaseItem,
  allMods: Record<string, ModDef>,
  augmentsById?: Map<string, AugmentMeta>,
): DisplayStats {
  const { local, all } = sumStats(item, base, allMods, augmentsById);
  const q = item.quality || 0;
  const resistances: ResistSummary = {
    fire: g(all, 'base_fire_damage_resistance_%') + g(all, 'base_resist_all_elements_%') + g(all, 'fire_and_chaos_damage_resistance_%') + g(all, 'fire_and_cold_damage_resistance_%') + g(all, 'fire_and_lightning_damage_resistance_%'),
    cold: g(all, 'base_cold_damage_resistance_%') + g(all, 'base_resist_all_elements_%') + g(all, 'cold_and_chaos_damage_resistance_%') + g(all, 'fire_and_cold_damage_resistance_%') + g(all, 'cold_and_lightning_damage_resistance_%'),
    lightning: g(all, 'base_lightning_damage_resistance_%') + g(all, 'base_resist_all_elements_%') + g(all, 'lightning_and_chaos_damage_resistance_%') + g(all, 'fire_and_lightning_damage_resistance_%') + g(all, 'cold_and_lightning_damage_resistance_%'),
    chaos: g(all, 'base_chaos_damage_resistance_%') + g(all, 'fire_and_chaos_damage_resistance_%') + g(all, 'cold_and_chaos_damage_resistance_%') + g(all, 'lightning_and_chaos_damage_resistance_%'),
  };
  const result: DisplayStats = { quality: q, resistances };

  // Armour / Evasion / ES / Ward (quality multiplies base + flat, additive with increased %)
  const baseAr = base.props.armour?.max ?? 0;
  const flatAr = g(local, 'local_base_physical_damage_reduction_rating');
  if (baseAr > 0 || flatAr > 0) {
    const inc =
      g(local, 'local_physical_damage_reduction_rating_+%') +
      g(local, 'local_armour_and_evasion_+%') +
      g(local, 'local_armour_and_energy_shield_+%') +
      g(local, 'local_armour_and_evasion_and_energy_shield_+%');
    const val = Math.round((baseAr + flatAr) * (1 + inc / 100) * (1 + q / 100));
    result.armour = { value: val, modified: flatAr !== 0 || inc !== 0 || q > 0 };
  }

  const baseEv = base.props.evasion?.max ?? 0;
  const flatEv = g(local, 'local_base_evasion_rating');
  if (baseEv > 0 || flatEv > 0) {
    const inc =
      g(local, 'local_evasion_rating_+%') +
      g(local, 'local_armour_and_evasion_+%') +
      g(local, 'local_evasion_and_energy_shield_+%') +
      g(local, 'local_armour_and_evasion_and_energy_shield_+%');
    const val = Math.round((baseEv + flatEv) * (1 + inc / 100) * (1 + q / 100));
    result.evasion = { value: val, modified: flatEv !== 0 || inc !== 0 || q > 0 };
  }

  const baseEs = base.props.energy_shield?.max ?? 0;
  const flatEs = g(local, 'local_energy_shield');
  if (baseEs > 0 || flatEs > 0) {
    const inc =
      g(local, 'local_energy_shield_+%') +
      g(local, 'local_armour_and_energy_shield_+%') +
      g(local, 'local_evasion_and_energy_shield_+%') +
      g(local, 'local_armour_and_evasion_and_energy_shield_+%');
    const val = Math.round((baseEs + flatEs) * (1 + inc / 100) * (1 + q / 100));
    result.energyShield = { value: val, modified: flatEs !== 0 || inc !== 0 || q > 0 };
  }

  const baseWard = base.props.ward?.max ?? 0;
  if (baseWard > 0) {
    const inc = g(local, 'local_ward_+%');
    const val = Math.round(baseWard * (1 + inc / 100) * (1 + q / 100));
    result.ward = { value: val, modified: inc !== 0 || q > 0 };
  }

  if (base.props.block !== undefined && base.props.block > 0) {
    const incBlock = g(local, 'local_block_chance_+%');
    const addBlock = g(local, 'local_additional_block_chance_%');
    const val = Math.round(base.props.block * (1 + incBlock / 100) + addBlock);
    result.block = { value: val, modified: incBlock !== 0 || addBlock !== 0 };
  }

  // Weapon Damage & DPS
  if (base.props.attack_time && base.props.attack_time > 0) {
    const baseAps = 1000 / base.props.attack_time;
    const incAs = g(local, 'local_attack_speed_+%');
    const aps = Number((baseAps * (1 + incAs / 100)).toFixed(2));
    result.aps = { value: aps, modified: incAs !== 0 };

    const baseCrit = (base.props.critical_strike_chance ?? 500) / 100;
    const flatCrit = g(local, 'local_critical_strike_chance') / 100;
    const incCrit = g(local, 'local_critical_strike_chance_+%');
    const crit = Number(((baseCrit + flatCrit) * (1 + incCrit / 100)).toFixed(2));
    result.critChance = { value: crit, modified: flatCrit !== 0 || incCrit !== 0 };

    const physMinBase = base.props.physical_damage_min ?? 0;
    const physMaxBase = base.props.physical_damage_max ?? 0;
    const addPhysMin = g(local, 'local_minimum_added_physical_damage');
    const addPhysMax = g(local, 'local_maximum_added_physical_damage');
    const incPhys = g(local, 'local_physical_damage_+%');

    const physMin = Math.round((physMinBase + addPhysMin) * (1 + incPhys / 100) * (1 + q / 100));
    const physMax = Math.round((physMaxBase + addPhysMax) * (1 + incPhys / 100) * (1 + q / 100));
    if (physMax > 0) {
      result.physDamage = {
        min: physMin,
        max: physMax,
        modified: addPhysMin !== 0 || addPhysMax !== 0 || incPhys !== 0 || q > 0,
      };
    }

    const addFireMin = g(local, 'local_minimum_added_fire_damage');
    const addFireMax = g(local, 'local_maximum_added_fire_damage');
    if (addFireMax > 0) {
      result.fireDamage = { min: addFireMin, max: addFireMax, modified: true };
    }

    const addColdMin = g(local, 'local_minimum_added_cold_damage');
    const addColdMax = g(local, 'local_maximum_added_cold_damage');
    if (addColdMax > 0) {
      result.coldDamage = { min: addColdMin, max: addColdMax, modified: true };
    }

    const addLightMin = g(local, 'local_minimum_added_lightning_damage');
    const addLightMax = g(local, 'local_maximum_added_lightning_damage');
    if (addLightMax > 0) {
      result.lightningDamage = { min: addLightMin, max: addLightMax, modified: true };
    }

    const addChaosMin = g(local, 'local_minimum_added_chaos_damage');
    const addChaosMax = g(local, 'local_maximum_added_chaos_damage');
    if (addChaosMax > 0) {
      result.chaosDamage = { min: addChaosMin, max: addChaosMax, modified: true };
    }

    const pdps = ((physMin + physMax) / 2) * aps;
    const edps =
      (((addFireMin + addFireMax) / 2) +
        ((addColdMin + addColdMax) / 2) +
        ((addLightMin + addLightMax) / 2)) *
      aps;
    const cdps = ((addChaosMin + addChaosMax) / 2) * aps;

    result.pdps = Number(pdps.toFixed(1));
    result.edps = Number(edps.toFixed(1));
    result.cdps = Number(cdps.toFixed(1));
    result.totalDps = Number((pdps + edps + cdps).toFixed(1));
  }

  return result;
}
