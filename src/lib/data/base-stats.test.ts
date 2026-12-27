import { describe, expect, it } from 'vitest';
import { translate } from '../../i18n/translate';
import type { BaseItem } from './types';
import { buildBaseStatBadges } from './base-stats';

const hybridArmour: BaseItem = {
  id: 'body_hybrid_test',
  classSlug: 'body-armour',
  itemClass: 'Body Armours',
  name: { en: 'Dastard Armour', es: 'Armadura de cobarde' },
  tags: ['str_dex_armour', 'body_armour'],
  props: {
    armour: { min: 210, max: 242 },
    evasion: { min: 190, max: 218 },
    energy_shield: { min: 45, max: 52 },
    ward: { min: 30, max: 40 },
    block: 24,
  },
  implicits: [],
  reqs: { level: 65, str: 80, dex: 80, int: 0 },
  dropLevel: 65,
  maxSockets: 2,
  icon: 'icons/bases/test.png',
};

const weaponBase: BaseItem = {
  id: 'weapon_sword_test',
  classSlug: 'one-hand-sword',
  itemClass: 'One Hand Swords',
  name: { en: 'Arming Longsword', es: 'Espada larga armada' },
  tags: ['sword', 'one_hand_weapon'],
  props: {
    physical_damage_min: 38,
    physical_damage_max: 72,
    critical_strike_chance: 650,
    attack_time: 690,
  },
  implicits: [],
  reqs: { level: 60, str: 60, dex: 60, int: 0 },
  dropLevel: 60,
  maxSockets: 1,
  icon: 'icons/bases/sword.png',
};

describe('BaseSelector full localized stat badges (zero abbreviations)', () => {
  it('outputs full localized defence names in EN and ES without AR/EV/ES/WD/BLK abbreviations', () => {
    const badges = buildBaseStatBadges(hybridArmour);
    expect(badges.map((b) => b.kind)).toEqual([
      'armour',
      'evasion',
      'energyShield',
      'ward',
      'block',
    ]);

    const renderedEn = badges.map((b) => `${translate('en', b.labelKey)} ${b.value}`);
    const renderedEs = badges.map((b) => `${translate('es', b.labelKey)} ${b.value}`);

    expect(renderedEn).toEqual([
      'Armour 242',
      'Evasion 218',
      'Energy Shield 52',
      'Ward 40',
      'Block 24%',
    ]);
    expect(renderedEs).toEqual([
      'Armadura 242',
      'Evasión 218',
      'Escudo de energía 52',
      'Resguardo 40',
      'Bloqueo 24%',
    ]);

    for (const line of [...renderedEn, ...renderedEs]) {
      expect(line).not.toMatch(/\b(AR|EV|ES|WD|BLK)\b/);
    }
  });

  it('outputs full localized weapon damage, critical chance, and attack speed badges', () => {
    const badges = buildBaseStatBadges(weaponBase);
    expect(badges.map((b) => b.kind)).toEqual(['physDamage', 'crit', 'aps']);

    const renderedEn = badges.map((b) => `${translate('en', b.labelKey)} ${b.value}`);
    const renderedEs = badges.map((b) => `${translate('es', b.labelKey)} ${b.value}`);

    expect(renderedEn).toEqual([
      'Physical Damage 38–72',
      'Critical 6.50%',
      'Attacks/s 1.45',
    ]);
    expect(renderedEs).toEqual([
      'Daño físico 38–72',
      'Crítico 6.50%',
      'Ataques/s 1.45',
    ]);
  });
});
