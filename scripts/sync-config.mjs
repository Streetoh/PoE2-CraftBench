// Editable configuration for RePoE PoE 2 data sync.
export const REPOE_BASE_URL = 'https://repoe-fork.github.io/poe2/';
export const GGPK_FALLBACK_URL = 'https://image.ggpk.exposed/poe2/';

// Exact Phase 1 currency metadata IDs from RePoE base_items.json
export const PHASE1_CURRENCIES = [
  { id: 'Metadata/Items/Currency/CurrencyUpgradeToMagic', key: 'transmutation', family: 'transmutation', tier: 'base', group: 'upgrade', minModLevel: 0 },
  { id: 'Metadata/Items/Currency/CurrencyUpgradeToMagic2', key: 'transmutation_greater', family: 'transmutation', tier: 'greater', group: 'upgrade', minModLevel: 55 },
  { id: 'Metadata/Items/Currency/CurrencyUpgradeToMagic3', key: 'transmutation_perfect', family: 'transmutation', tier: 'perfect', group: 'upgrade', minModLevel: 70 },

  { id: 'Metadata/Items/Currency/CurrencyAddModToMagic', key: 'augmentation', family: 'augmentation', tier: 'base', group: 'add', minModLevel: 0 },
  { id: 'Metadata/Items/Currency/CurrencyAddModToMagic2', key: 'augmentation_greater', family: 'augmentation', tier: 'greater', group: 'add', minModLevel: 55 },
  { id: 'Metadata/Items/Currency/CurrencyAddModToMagic3', key: 'augmentation_perfect', family: 'augmentation', tier: 'perfect', group: 'add', minModLevel: 70 },

  { id: 'Metadata/Items/Currency/CurrencyUpgradeMagicToRare', key: 'regal', family: 'regal', tier: 'base', group: 'upgrade', minModLevel: 0 },
  { id: 'Metadata/Items/Currency/CurrencyUpgradeMagicToRare2', key: 'regal_greater', family: 'regal', tier: 'greater', group: 'upgrade', minModLevel: 35 },
  { id: 'Metadata/Items/Currency/CurrencyUpgradeMagicToRare3', key: 'regal_perfect', family: 'regal', tier: 'perfect', group: 'upgrade', minModLevel: 50 },

  { id: 'Metadata/Items/Currency/CurrencyUpgradeToRare', key: 'alchemy', family: 'alchemy', tier: 'base', group: 'upgrade', minModLevel: 0 },

  { id: 'Metadata/Items/Currency/CurrencyAddModToRare', key: 'exalted', family: 'exalted', tier: 'base', group: 'add', minModLevel: 0 },
  { id: 'Metadata/Items/Currency/CurrencyAddModToRare2', key: 'exalted_greater', family: 'exalted', tier: 'greater', group: 'add', minModLevel: 35 },
  { id: 'Metadata/Items/Currency/CurrencyAddModToRare3', key: 'exalted_perfect', family: 'exalted', tier: 'perfect', group: 'add', minModLevel: 50 },

  { id: 'Metadata/Items/Currency/CurrencyRerollRare', key: 'chaos', family: 'chaos', tier: 'base', group: 'reroll', minModLevel: 0 },
  { id: 'Metadata/Items/Currency/CurrencyRerollRare2', key: 'chaos_greater', family: 'chaos', tier: 'greater', group: 'reroll', minModLevel: 35 },
  { id: 'Metadata/Items/Currency/CurrencyRerollRare3', key: 'chaos_perfect', family: 'chaos', tier: 'perfect', group: 'reroll', minModLevel: 50 },

  { id: 'Metadata/Items/Currency/CurrencyRemoveMod', key: 'annulment', family: 'annulment', tier: 'base', group: 'reroll', minModLevel: 0 },
  { id: 'Metadata/Items/Currency/CurrencyModValues', key: 'divine', family: 'divine', tier: 'base', group: 'reroll', minModLevel: 0 },

  { id: 'Metadata/Items/Currency/CurrencyFractureRare', key: 'fracturing', family: 'fracturing', tier: 'base', group: 'special', minModLevel: 0 },
  { id: 'Metadata/Items/Currency/CurrencyCorrupt', key: 'vaal', family: 'vaal', tier: 'base', group: 'special', minModLevel: 0 },
  { id: 'Metadata/Items/Currency/CurrencyDuplicate', key: 'mirror', family: 'mirror', tier: 'base', group: 'special', minModLevel: 0 },
];

// Craftable equipment classes (Issue #4 sockets baked in).
export const CLASS_CONFIG = [
  // Armour
  { itemClass: 'Body Armour', slug: 'body-armour', category: 'armour', labelEn: 'Body Armour', labelEs: 'Armadura corporal', sockets: 2, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Helmet', slug: 'helmet', category: 'armour', labelEn: 'Helmet', labelEs: 'Casco', sockets: 1, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Gloves', slug: 'gloves', category: 'armour', labelEn: 'Gloves', labelEs: 'Guantes', sockets: 1, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Boots', slug: 'boots', category: 'armour', labelEn: 'Boots', labelEs: 'Botas', sockets: 1, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  // Shields & Focus
  { itemClass: 'TowerShield', slug: 'tower-shield', category: 'offhand', labelEn: 'Tower Shield', labelEs: 'Escudo torre', sockets: 1, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Targe', slug: 'targe', category: 'offhand', labelEn: 'Targe', labelEs: 'Targa', sockets: 1, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'CrestShield', slug: 'crest-shield', category: 'offhand', labelEn: 'Crest Shield', labelEs: 'Escudo blasonado', sockets: 1, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Buckler', slug: 'buckler', category: 'offhand', labelEn: 'Buckler', labelEs: 'Broquel', sockets: 1, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Focus', slug: 'focus', category: 'offhand', labelEn: 'Focus', labelEs: 'Foco', sockets: 1, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  // Jewellery & Quiver (0 sockets per Issue #4)
  { itemClass: 'Amulet', slug: 'amulet', category: 'jewellery', labelEn: 'Amulet', labelEs: 'Amuleto', sockets: 0, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Ring', slug: 'ring', category: 'jewellery', labelEn: 'Ring', labelEs: 'Anillo', sockets: 0, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Belt', slug: 'belt', category: 'jewellery', labelEn: 'Belt', labelEs: 'Cinturón', sockets: 0, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Quiver', slug: 'quiver', category: 'jewellery', labelEn: 'Quiver', labelEs: 'Carcaj', sockets: 0, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  // Jewels (domain: 'misc', 0 sockets, 2P/2S)
  { itemClass: 'Jewel', slug: 'jewel', category: 'jewels', labelEn: 'Jewel', labelEs: 'Joya', sockets: 0, domain: 'misc', affixLimits: { prefix: 2, suffix: 2 } },
  // 1H Weapons (1 socket)
  { itemClass: 'One Hand Sword', slug: 'one-hand-sword', category: 'weapons1h', labelEn: 'One Hand Sword', labelEs: 'Espada de 1M', sockets: 1, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'One Hand Axe', slug: 'one-hand-axe', category: 'weapons1h', labelEn: 'One Hand Axe', labelEs: 'Hacha de 1M', sockets: 1, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'One Hand Mace', slug: 'one-hand-mace', category: 'weapons1h', labelEn: 'One Hand Mace', labelEs: 'Maza de 1M', sockets: 1, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Spear', slug: 'spear', category: 'weapons1h', labelEn: 'Spear', labelEs: 'Lanza', sockets: 1, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Claw', slug: 'claw', category: 'weapons1h', labelEn: 'Claw', labelEs: 'Garra', sockets: 1, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Dagger', slug: 'dagger', category: 'weapons1h', labelEn: 'Dagger', labelEs: 'Daga', sockets: 1, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Flail', slug: 'flail', category: 'weapons1h', labelEn: 'Flail', labelEs: 'Mangual', sockets: 1, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Wand', slug: 'wand', category: 'weapons1h', labelEn: 'Wand', labelEs: 'Varita', sockets: 1, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Sceptre', slug: 'sceptre', category: 'weapons1h', labelEn: 'Sceptre', labelEs: 'Cetro', sockets: 1, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  // 2H Weapons (2 sockets)
  { itemClass: 'Two Hand Sword', slug: 'two-hand-sword', category: 'weapons2h', labelEn: 'Two Hand Sword', labelEs: 'Espada de 2M', sockets: 2, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Two Hand Axe', slug: 'two-hand-axe', category: 'weapons2h', labelEn: 'Two Hand Axe', labelEs: 'Hacha de 2M', sockets: 2, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Two Hand Mace', slug: 'two-hand-mace', category: 'weapons2h', labelEn: 'Two Hand Mace', labelEs: 'Maza de 2M', sockets: 2, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Warstaff', slug: 'warstaff', category: 'weapons2h', labelEn: 'Quarterstaff', labelEs: 'Bastón marcial', sockets: 2, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Staff', slug: 'staff', category: 'weapons2h', labelEn: 'Staff', labelEs: 'Bastón', sockets: 2, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Bow', slug: 'bow', category: 'weapons2h', labelEn: 'Bow', labelEs: 'Arco', sockets: 2, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Crossbow', slug: 'crossbow', category: 'weapons2h', labelEn: 'Crossbow', labelEs: 'Ballesta', sockets: 2, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
  { itemClass: 'Talisman', slug: 'talisman', category: 'weapons2h', labelEn: 'Talisman', labelEs: 'Talismán', sockets: 2, domain: 'item', affixLimits: { prefix: 3, suffix: 3 } },
];

export const EXCLUDE_BASE_REGEX = /Unique|Demigod|Verisium|Royale|Tutorial|OLD|Test|Incursion|Breach|Diamond|TimeLost|Radius/i;

// Phase 2 — Exact 27 Crafting Omens verified in RePoE PoE2 1.0.1.2.2
export const PHASE2_OMENS = [
  // Exalted
  { id: 'Metadata/Items/Currency/OmenOnExaltAddPrefixes', key: 'sinistral_exaltation', group: 'exalted' },
  { id: 'Metadata/Items/Currency/OmenOnExaltAddSuffixes', key: 'dextral_exaltation', group: 'exalted' },
  { id: 'Metadata/Items/Currency/OmenOnExaltAddTwoMods', key: 'greater_exaltation', group: 'exalted' },
  { id: 'Metadata/Items/Currency/OmenOnExaltAddExistingModType', key: 'homogenising_exaltation', group: 'exalted' },
  { id: 'Metadata/Items/Currency/OmenOnExaltConsumeQuality', key: 'catalysing_exaltation', group: 'exalted' },
  // Chaos
  { id: 'Metadata/Items/Currency/OmenOnChaosLowestLevelMod', key: 'whittling', group: 'chaos' },
  { id: 'Metadata/Items/Currency/OmenOnChaosPrefix', key: 'sinistral_erasure', group: 'chaos' },
  { id: 'Metadata/Items/Currency/OmenOnChaosSuffix', key: 'dextral_erasure', group: 'chaos' },
  // Annulment
  { id: 'Metadata/Items/Currency/OmenOnAnnulRemovePrefixes', key: 'sinistral_annulment', group: 'annulment' },
  { id: 'Metadata/Items/Currency/OmenOnAnnulRemoveSuffixes', key: 'dextral_annulment', group: 'annulment' },
  { id: 'Metadata/Items/Currency/OmenOnAnnulRemoveTwoMods', key: 'greater_annulment', group: 'annulment' },
  { id: 'Metadata/Items/Currency/OmenOnAnnulRemoveAbyssMod', key: 'omen_of_light', group: 'annulment' },
  // Regal
  { id: 'Metadata/Items/Currency/OmenOnRegalPrefix', key: 'sinistral_coronation', group: 'regal' },
  { id: 'Metadata/Items/Currency/OmenOnRegalSuffix', key: 'dextral_coronation', group: 'regal' },
  { id: 'Metadata/Items/Currency/OmenOnRegalAddExistingModType', key: 'homogenising_coronation', group: 'regal' },
  // Alchemy
  { id: 'Metadata/Items/Currency/OmenOnAlchemyMaximumPrefixes', key: 'sinistral_alchemy', group: 'alchemy' },
  { id: 'Metadata/Items/Currency/OmenOnAlchemyMaximumSuffixes', key: 'dextral_alchemy', group: 'alchemy' },
  // Essences
  { id: 'Metadata/Items/Currency/OmenOnPerfectEssencePrefix', key: 'sinistral_crystallisation', group: 'essence' },
  { id: 'Metadata/Items/Currency/OmenOnPerfectEssenceSuffix', key: 'dextral_crystallisation', group: 'essence' },
  // Divine / Vaal
  { id: 'Metadata/Items/Currency/OmenOnDivineRerollImplicits', key: 'blessed', group: 'special' },
  { id: 'Metadata/Items/Currency/OmenOnVaalRemoveDoNothingOutcome', key: 'corruption', group: 'special' },
  // Abyssal / Desecration
  { id: 'Metadata/Items/Currency/OmenOnAbyssAddPrefixes', key: 'sinistral_necromancy', group: 'abyssal' },
  { id: 'Metadata/Items/Currency/OmenOnAbyssAddSuffixes', key: 'dextral_necromancy', group: 'abyssal' },
  { id: 'Metadata/Items/Currency/OmenOnAbyssRerollOptions', key: 'abyssal_echoes', group: 'abyssal' },
  { id: 'Metadata/Items/Currency/OmenOnAbyssGuarenteeLichTypeMod1', key: 'sovereign', group: 'abyssal' },
  { id: 'Metadata/Items/Currency/OmenOnAbyssGuarenteeLichTypeMod2', key: 'liege', group: 'abyssal' },
  { id: 'Metadata/Items/Currency/OmenOnAbyssGuarenteeLichTypeMod3', key: 'blackblooded', group: 'abyssal' },
];

// Phase 2 — Quality, Artificer & Catalysts
export const PHASE2_QUALITY_CURRENCIES = [
  { id: 'Metadata/Items/Currency/CurrencyArmourQuality', key: 'armourers_scrap', kind: 'armour' },
  { id: 'Metadata/Items/Currency/CurrencyWeaponQuality', key: 'blacksmiths_whetstone', kind: 'martial_weapon' },
  { id: 'Metadata/Items/Currency/CurrencyMagicQuality', key: 'arcanists_etcher', kind: 'caster_weapon' },
  { id: 'Metadata/Items/Currency/CurrencyAddEquipmentSocket', key: 'artificers_orb', kind: 'artificer' },
  // Jewellery Catalysts
  { id: 'Metadata/Items/Currency/CurrencyJewelleryQualityLife', key: 'cat_life', kind: 'jewellery_catalyst', catalystType: 'life' },
  { id: 'Metadata/Items/Currency/CurrencyJewelleryQualityMana', key: 'cat_mana', kind: 'jewellery_catalyst', catalystType: 'mana' },
  { id: 'Metadata/Items/Currency/CurrencyJewelleryQualityDefences', key: 'cat_defences', kind: 'jewellery_catalyst', catalystType: 'defences' },
  { id: 'Metadata/Items/Currency/CurrencyJewelleryQualityPhysical', key: 'cat_physical', kind: 'jewellery_catalyst', catalystType: 'physical' },
  { id: 'Metadata/Items/Currency/CurrencyJewelleryQualityFire', key: 'cat_fire', kind: 'jewellery_catalyst', catalystType: 'fire' },
  { id: 'Metadata/Items/Currency/CurrencyJewelleryQualityCold', key: 'cat_cold', kind: 'jewellery_catalyst', catalystType: 'cold' },
  { id: 'Metadata/Items/Currency/CurrencyJewelleryQualityLightning', key: 'cat_lightning', kind: 'jewellery_catalyst', catalystType: 'lightning' },
  { id: 'Metadata/Items/Currency/CurrencyJewelleryQualityChaos', key: 'cat_chaos', kind: 'jewellery_catalyst', catalystType: 'chaos' },
  { id: 'Metadata/Items/Currency/CurrencyJewelleryQualityAttack', key: 'cat_attack', kind: 'jewellery_catalyst', catalystType: 'attack' },
  { id: 'Metadata/Items/Currency/CurrencyJewelleryQualityCaster', key: 'cat_caster', kind: 'jewellery_catalyst', catalystType: 'caster' },
  { id: 'Metadata/Items/Currency/CurrencyJewelleryQualitySpeed', key: 'cat_speed', kind: 'jewellery_catalyst', catalystType: 'speed' },
  { id: 'Metadata/Items/Currency/CurrencyJewelleryQualityAttribute', key: 'cat_attribute', kind: 'jewellery_catalyst', catalystType: 'attribute' },
  { id: 'Metadata/Items/Currency/CurrencyJewelleryQualityMinion', key: 'cat_minion', kind: 'jewellery_catalyst', catalystType: 'minion' },
  // Refined Jewel Catalysts
  { id: 'Metadata/Items/Currency/CurrencyJewelQualityLife', key: 'jcat_life', kind: 'jewel_catalyst', catalystType: 'life' },
  { id: 'Metadata/Items/Currency/CurrencyJewelQualityMana', key: 'jcat_mana', kind: 'jewel_catalyst', catalystType: 'mana' },
  { id: 'Metadata/Items/Currency/CurrencyJewelQualityDefences', key: 'jcat_defences', kind: 'jewel_catalyst', catalystType: 'defences' },
  { id: 'Metadata/Items/Currency/CurrencyJewelQualityPhysical', key: 'jcat_physical', kind: 'jewel_catalyst', catalystType: 'physical' },
  { id: 'Metadata/Items/Currency/CurrencyJewelQualityFire', key: 'jcat_fire', kind: 'jewel_catalyst', catalystType: 'fire' },
  { id: 'Metadata/Items/Currency/CurrencyJewelQualityCold', key: 'jcat_cold', kind: 'jewel_catalyst', catalystType: 'cold' },
  { id: 'Metadata/Items/Currency/CurrencyJewelQualityLightning', key: 'jcat_lightning', kind: 'jewel_catalyst', catalystType: 'lightning' },
  { id: 'Metadata/Items/Currency/CurrencyJewelQualityChaos', key: 'jcat_chaos', kind: 'jewel_catalyst', catalystType: 'chaos' },
  { id: 'Metadata/Items/Currency/CurrencyJewelQualityAttack', key: 'jcat_attack', kind: 'jewel_catalyst', catalystType: 'attack' },
  { id: 'Metadata/Items/Currency/CurrencyJewelQualityCaster', key: 'jcat_caster', kind: 'jewel_catalyst', catalystType: 'caster' },
  { id: 'Metadata/Items/Currency/CurrencyJewelQualitySpeed', key: 'jcat_speed', kind: 'jewel_catalyst', catalystType: 'speed' },
  { id: 'Metadata/Items/Currency/CurrencyJewelQualityAttribute', key: 'jcat_attribute', kind: 'jewel_catalyst', catalystType: 'attribute' },
  { id: 'Metadata/Items/Currency/CurrencyJewelQualityMinion', key: 'jcat_minion', kind: 'jewel_catalyst', catalystType: 'minion' },
];

// Phase 2 — Rise of the Abyssal (0.3.0) Bones (11 equipment bones; Waystone excluded)
export const PHASE2_ABYSSAL_BONES = [
  { id: 'Metadata/Items/Currency/AbyssalBenchTicketWeaponLow', key: 'gnawed_jawbone', targetSlot: 'weapon', minModLevel: 0 },
  { id: 'Metadata/Items/Currency/AbyssalBenchTicketWeapon', key: 'preserved_jawbone', targetSlot: 'weapon', minModLevel: 35 },
  { id: 'Metadata/Items/Currency/AbyssalBenchTicketWeaponHigh', key: 'ancient_jawbone', targetSlot: 'weapon', minModLevel: 65 },
  { id: 'Metadata/Items/Currency/AbyssalBenchTicketArmourLow', key: 'gnawed_rib', targetSlot: 'armour', minModLevel: 0 },
  { id: 'Metadata/Items/Currency/AbyssalBenchTicketArmour', key: 'preserved_rib', targetSlot: 'armour', minModLevel: 35 },
  { id: 'Metadata/Items/Currency/AbyssalBenchTicketArmourHigh', key: 'ancient_rib', targetSlot: 'armour', minModLevel: 65 },
  { id: 'Metadata/Items/Currency/AbyssalBenchTicketJewelleryLow', key: 'gnawed_collarbone', targetSlot: 'jewellery', minModLevel: 0 },
  { id: 'Metadata/Items/Currency/AbyssalBenchTicketJewellery', key: 'preserved_collarbone', targetSlot: 'jewellery', minModLevel: 35 },
  { id: 'Metadata/Items/Currency/AbyssalBenchTicketJewelleryHigh', key: 'ancient_collarbone', targetSlot: 'jewellery', minModLevel: 65 },
  { id: 'Metadata/Items/Currency/AbyssalBenchTicketJewel', key: 'preserved_cranium', targetSlot: 'jewel', minModLevel: 0 },
  { id: 'Metadata/Items/Currency/AbyssalBenchTicketBreach', key: 'altered_collarbone', targetSlot: 'jewellery', minModLevel: 50 },
];

// Phase 2 — Conquerors of Wraeclast (1.0) Reforging Bench (17 released equipment items; Quest dup & empty Bloodstone of Sevira excluded)
export const PHASE2_CONQUERORS_ITEMS = [
  { id: 'Metadata/Items/Currency/ConquerorsReforgeWeaponLow', key: 'crimson_iron', action: 'forgemark', targetSlot: 'weapon', minModLevel: 0 },
  { id: 'Metadata/Items/Currency/ConquerorsReforgeWeapon', key: 'sanguine_iron', action: 'forgemark', targetSlot: 'weapon', minModLevel: 35 },
  { id: 'Metadata/Items/Currency/ConquerorsReforgeWeaponHigh', key: 'sovereign_iron', action: 'forgemark', targetSlot: 'weapon', minModLevel: 50 },
  { id: 'Metadata/Items/Currency/ConquerorsReforgeWeaponModTier', key: 'sanguar_resin', action: 'upgrade_tier', targetSlot: 'weapon', minModLevel: 0 },
  { id: 'Metadata/Items/Currency/ConquerorsReforgeArmourLow', key: 'scarlet_hide', action: 'forgemark', targetSlot: 'armour_belt', minModLevel: 0 },
  { id: 'Metadata/Items/Currency/ConquerorsReforgeArmour', key: 'incurable_hide', action: 'forgemark', targetSlot: 'armour_belt', minModLevel: 35 },
  { id: 'Metadata/Items/Currency/ConquerorsReforgeArmourHigh', key: 'undying_hide', action: 'forgemark', targetSlot: 'armour_belt', minModLevel: 50 },
  { id: 'Metadata/Items/Currency/ConquerorsReforgeArmourModTier', key: 'sanguar_thread', action: 'upgrade_tier', targetSlot: 'armour_belt', minModLevel: 0 },
  { id: 'Metadata/Items/Currency/ConquerorsReforgeJewelleryLow', key: 'vermilion_gold', action: 'forgemark', targetSlot: 'ring_amulet', minModLevel: 0 },
  { id: 'Metadata/Items/Currency/ConquerorsReforgeJewellery', key: 'auric_gold', action: 'forgemark', targetSlot: 'ring_amulet', minModLevel: 35 },
  { id: 'Metadata/Items/Currency/ConquerorsReforgeJewelleryHigh', key: 'eternal_gold', action: 'forgemark', targetSlot: 'ring_amulet', minModLevel: 50 },
  { id: 'Metadata/Items/Currency/ConquerorsReforgeJewelleryModTier', key: 'sanguar_oil', action: 'upgrade_tier', targetSlot: 'ring_amulet', minModLevel: 0 },
  { id: 'Metadata/Items/Currency/ConquerorsReforgeJewel', key: 'raw_bloodstone', action: 'forgemark', targetSlot: 'jewel', minModLevel: 0 },
  { id: 'Metadata/Items/Currency/ConquerorsReforgeKarui', key: 'bloodvial_komaki', action: 'bloodvial', targetSlot: 'weapon_only', minModLevel: 0, bossTag: 'Karui' },
  { id: 'Metadata/Items/Currency/ConquerorsReforgeEzomyte', key: 'bloodvial_eldra', action: 'bloodvial', targetSlot: 'armour_only', minModLevel: 0, bossTag: 'Ezomyte' },
  { id: 'Metadata/Items/Currency/ConquerorsReforgeMaraketh', key: 'bloodvial_rithva', action: 'bloodvial', targetSlot: 'ring_amulet', minModLevel: 0, bossTag: 'Maraketh' },
  { id: 'Metadata/Items/Currency/ConquerorsReforgeVampireJewellery', key: 'bloodvial_sevira', action: 'bloodvial', targetSlot: 'amulet_belt', minModLevel: 0, bossTag: 'Vampire' },
];
