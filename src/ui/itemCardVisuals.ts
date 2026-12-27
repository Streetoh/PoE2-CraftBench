import type { AugmentMeta, BaseItem, Item, ModDef, ModRoll } from '../lib/data/types';
import { matchAugmentEffectForBase } from '../lib/engine/augments-quality';
import type { DisplayStats } from '../lib/engine/stats';

export type ModOriginKind = 'desecrated' | 'conqueror' | 'fractured' | 'essence' | 'none';

export type HeaderOrnamentKind = 'conqueror' | 'desecrated' | 'runeforged' | 'catalyst' | 'none';

export interface SpecialDerivedProps {
  runicWard?: { value: number; modified: boolean };
  spirit?: number;
  runeEffectPct?: number;
}

/**
 * Resolves the primary visual origin bar color for a modifier row.
 * Priority: Desecrated (emerald) -> Conqueror (crimson) -> Fractured (amber/gold) -> Essence (discreet cyan-violet).
 */
export function getModOrigin(roll: ModRoll): ModOriginKind {
  if (roll.desecrated) return 'desecrated';
  if (roll.conqueror) return 'conqueror';
  if (roll.fractured) return 'fractured';
  if (roll.essence) return 'essence';
  return 'none';
}

/**
 * Resolves the ornamental frame variant for the ItemCard header.
 * Priority: Conqueror -> Desecrated -> Runeforged (socketed Rune/Soul Core) -> Catalyst -> none.
 */
export function getHeaderOrnament(item: Item): HeaderOrnamentKind {
  const allRolls = [...item.implicits, ...item.prefixes, ...item.suffixes];
  if (allRolls.some((r) => r.conqueror)) return 'conqueror';
  if (allRolls.some((r) => r.desecrated)) return 'desecrated';
  const hasSocketedAugment = (item.socketedAugments ?? [])
    .slice(0, item.sockets)
    .some((id) => Boolean(id));
  if (hasSocketedAugment || (item.runicWard && item.runicWard > 0)) return 'runeforged';
  if (item.catalystType) return 'catalyst';
  return 'none';
}

/**
 * Derives special league/socketed item properties (Runic Ward from runes/mods, Spirit, Rune Effect)
 * for display inside the ItemCard base properties block without altering src/lib/**.
 */
export function deriveSpecialItemProps(
  item: Item,
  base: BaseItem,
  allMods: Record<string, ModDef>,
  augmentsById: Map<string, AugmentMeta>,
  displayStats: DisplayStats,
): SpecialDerivedProps {
  let runeEffectPct = 0;
  let flatWard = 0;
  let incWard = 0;
  let spirit = 0;

  const rolls = [...item.implicits, ...item.corruptedImplicits, ...item.prefixes, ...item.suffixes];
  for (const r of rolls) {
    const def = allMods[r.modId];
    if (!def) continue;
    for (let i = 0; i < def.stats.length; i++) {
      const id = def.stats[i].id;
      const v = r.values[i] ?? 0;
      if (id === 'local_rune_effect_+%') runeEffectPct += v;
      else if (id === 'local_ward') flatWard += v;
      else if (id === 'local_ward_+%') incWard += v;
      else if (id === 'base_spirit' || id === 'base_spirit_from_equipment') spirit += v;
    }
  }

  const mult = 1 + runeEffectPct / 100;
  for (const augId of (item.socketedAugments ?? []).slice(0, item.sockets)) {
    if (!augId) continue;
    const aug = augmentsById.get(augId);
    if (!aug) continue;
    const eff = matchAugmentEffectForBase(aug, base);
    if (!eff) continue;
    for (const s of eff.stats) {
      const val = Math.round(s.value * mult);
      if (s.id === 'local_ward') flatWard += val;
      else if (s.id === 'local_ward_+%') incWard += val;
      else if (s.id === 'base_spirit' || s.id === 'base_spirit_from_equipment') spirit += val;
    }
  }

  const out: SpecialDerivedProps = {};
  if (!displayStats.ward && item.runicWard && item.runicWard > 0) {
    out.runicWard = { value: item.runicWard, modified: true };
  } else if (!displayStats.ward && flatWard > 0) {
    const baseWard = base.props.ward?.max ?? 0;
    const q = item.quality || 0;
    out.runicWard = {
      value: Math.round((baseWard + flatWard) * (1 + incWard / 100) * (1 + q / 100)),
      modified: true,
    };
  }
  if (spirit > 0) out.spirit = spirit;
  if (runeEffectPct > 0) out.runeEffectPct = runeEffectPct;
  return out;
}
