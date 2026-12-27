import { pickUniform, type RngState } from './rng';

const RARE_PREFIXES = [
  'Dread',
  'Horror',
  'Vortex',
  'Blight',
  'Grim',
  'Doom',
  'Soul',
  'Blood',
  'Plague',
  'Rift',
  'Maelstrom',
  'Woe',
  'Storm',
  'Brimstone',
  'Viper',
  'Gloom',
  'Shadow',
  'Tempest',
  'Cinder',
  'Onyx',
  'Miracle',
  'Sol',
  'Behemoth',
  'Kraken',
  'Morbid',
  'Cataclysm',
  'Oblivion',
  'Foe',
  'Sorrow',
  'Dusk',
  'Empyrean',
  'Rapture',
] as const;

const SUFFIXES_BY_CLASS: Record<string, readonly string[]> = {
  'body-armour': ['Cloak', 'Shroud', 'Carapace', 'Mantle', 'Shell', 'Coat', 'Pelt', 'Vest', 'Jack', 'Hide'],
  helmet: ['Crown', 'Visage', 'Crest', 'Mask', 'Horn', 'Brow', 'Cowl', 'Veil', 'Dome', 'Peak'],
  gloves: ['Grip', 'Clutches', 'Fist', 'Hold', 'Knuckle', 'Caress', 'Touch', 'Mitts', 'Claw', 'Grasp'],
  boots: ['Tread', 'Striders', 'Trail', 'Spark', 'Dash', 'Pace', 'Track', 'Slippers', 'March', 'Sole'],
  'tower-shield': ['Aegis', 'Bastion', 'Guard', 'Ward', 'Bulwark', 'Wall', 'Keep', 'Rook'],
  targe: ['Aegis', 'Guard', 'Ward', 'Crest', 'Span', 'Shield'],
  'crest-shield': ['Aegis', 'Crest', 'Ward', 'Emblem', 'Bastion', 'Guard'],
  buckler: ['Ward', 'Guard', 'Deflect', 'Shell', 'Wing', 'Edge'],
  focus: ['Eye', 'Grimoire', 'Idol', 'Effigy', 'Censer', 'Orb', 'Prism', 'Focus'],
  ring: ['Band', 'Coil', 'Loop', 'Circle', 'Knot', 'Gyre', 'Hold', 'Turn', 'Whorl', 'Spiral'],
  amulet: ['Talisman', 'Torc', 'Locket', 'Choker', 'Pendant', 'Medallion', 'Collar', 'Charm', 'Clasp'],
  belt: ['Buckle', 'Cord', 'Lash', 'Strap', 'Girdle', 'Clasp', 'Bind', 'Tether', 'Lock'],
  quiver: ['Dart', 'Sting', 'Barb', 'Feather', 'Flight', 'Arrow', 'Spike', 'Quill'],
  jewel: ['Prism', 'Shard', 'Stone', 'Eye', 'Heart', 'Lustre', 'Glimmer', 'Spark'],
  'one-hand-sword': ['Edge', 'Fang', 'Beak', 'Bane', 'Slicer', 'Skewer', 'Blade', 'Stinger'],
  'two-hand-sword': ['Beak', 'Edge', 'Cleaver', 'Bane', 'Render', 'Sever', 'Skewer', 'Brand'],
  'one-hand-axe': ['Cleaver', 'Reaver', 'Hewer', 'Bite', 'Butcher', 'Edge', 'Ripsaw'],
  'two-hand-axe': ['Cleaver', 'Reaver', 'Butcher', 'Sunder', 'Bane', 'Hewer', 'Mangler'],
  'one-hand-mace': ['Crusher', 'Breaker', 'Bane', 'Star', 'Shatterer', 'Knell', 'Maul'],
  'two-hand-mace': ['Crusher', 'Breaker', 'Maul', 'Shatterer', 'Hammer', 'Quake', 'Bludgeon'],
  spear: ['Skewer', 'Pike', 'Spike', 'Lance', 'Thorn', 'Impaler', 'Barb'],
  claw: ['Talon', 'Ripper', 'Tear', 'Fang', 'Scratch', 'Gouger', 'Render'],
  dagger: ['Stinger', 'Fang', 'Etcher', 'Bite', 'Skewer', 'Needle', 'Spike'],
  flail: ['Scourge', 'Lash', 'Knell', 'Thrasher', 'Breaker', 'Bane'],
  wand: ['Bane', 'Spire', 'Song', 'Branch', 'Cry', 'Chant', 'Call', 'Twirl'],
  sceptre: ['Sceptre', 'Call', 'Star', 'Gavel', 'Spire', 'Crest', 'Chant'],
  staff: ['Spire', 'Branch', 'Pillar', 'Gnarl', 'Call', 'Bane', 'Song'],
  warstaff: ['Pillar', 'Spire', 'Breaker', 'Gnarl', 'Sweep', 'Bane', 'Strike'],
  bow: ['Thirst', 'Bane', 'Wind', 'Sting', 'Volley', 'Twine', 'Reach', 'Nock'],
  crossbow: ['Bolt', 'Bane', 'Volley', 'Sting', 'Launcher', 'Siege', 'Thirst'],
  talisman: ['Fury', 'Bane', 'Fang', 'Claw', 'Howl', 'Roar', 'Idol'],
};

const DEFAULT_SUFFIXES = ['Bane', 'Edge', 'Ward', 'Crest', 'Mark', 'Relic'] as const;

export function generateRareItemName(
  classSlug: string,
  rngState: RngState,
): { name: string; rngState: RngState } {
  const p = pickUniform(rngState, RARE_PREFIXES);
  const suffixes = SUFFIXES_BY_CLASS[classSlug] ?? DEFAULT_SUFFIXES;
  const s = pickUniform(p.state, suffixes);
  return {
    name: `${p.item} ${s.item}`,
    rngState: s.state,
  };
}

export function generateDeterministicRareName(classSlug: string, seed: number): string {
  const safeSeed = (seed >>> 0) || 1;
  return generateRareItemName(classSlug, safeSeed).name;
}
