import { describe, expect, it } from 'vitest';
import type { BaseItem, ModDef } from '../data/types';
import { createItemFromBase } from './currency';
import { computeDisplayStats } from './stats';

describe('stats & DPS computation', () => {
  it('recomputes armour with local flat, local %, and quality', () => {
    const base: BaseItem = {
      id: 'b1',
      classSlug: 'body-armour',
      itemClass: 'Body Armour',
      name: { en: 'Plate', es: 'Placa' },
      tags: ['body_armour', 'str_armour'],
      props: { armour: { min: 100, max: 100 } },
      implicits: [],
      reqs: { level: 10, str: 20, dex: 0, int: 0 },
      dropLevel: 10,
      maxSockets: 2,
      icon: '',
    };
    const mods: Record<string, ModDef> = {
      flat: {
        id: 'flat',
        side: 'prefix',
        family: 'Flat',
        groups: ['Flat'],
        reqLevel: 1,
        stats: [{ id: 'local_base_physical_damage_reduction_rating', min: 50, max: 50 }],
        weights: [],
        genWeights: [],
        addsTags: [],
        modTags: [],
        name: { en: '', es: '' },
        text: { en: '', es: '' },
      },
      pct: {
        id: 'pct',
        side: 'prefix',
        family: 'Pct',
        groups: ['Pct'],
        reqLevel: 1,
        stats: [{ id: 'local_physical_damage_reduction_rating_+%', min: 100, max: 100 }],
        weights: [],
        genWeights: [],
        addsTags: [],
        modTags: [],
        name: { en: '', es: '' },
        text: { en: '', es: '' },
      },
    };
    const item = createItemFromBase(base, 50, '1.0', { prefix: 3, suffix: 3 });
    item.quality = 20;
    item.prefixes = [
      { uid: '1', modId: 'flat', values: [50], fractured: false, favorite: false },
      { uid: '2', modId: 'pct', values: [100], fractured: false, favorite: false },
    ];
    const stats = computeDisplayStats(item, base, mods);
    // (100 + 50) * (1 + 1.0) * (1 + 0.2) = 360
    expect(stats.armour).toEqual({ value: 360, modified: true });
  });

  it('recomputes weapon pDPS, eDPS and total DPS accurately', () => {
    const base: BaseItem = {
      id: 'w1',
      classSlug: 'one-hand-sword',
      itemClass: 'One Hand Sword',
      name: { en: 'Sword', es: 'Espada' },
      tags: ['sword'],
      props: {
        physical_damage_min: 10,
        physical_damage_max: 20,
        attack_time: 1000, // 1.0 APS
        critical_strike_chance: 500, // 5%
      },
      implicits: [],
      reqs: { level: 1, str: 0, dex: 0, int: 0 },
      dropLevel: 1,
      maxSockets: 1,
      icon: '',
    };
    const mods: Record<string, ModDef> = {
      fire: {
        id: 'fire',
        side: 'prefix',
        family: 'Fire',
        groups: ['Fire'],
        reqLevel: 1,
        stats: [
          { id: 'local_minimum_added_fire_damage', min: 10, max: 10 },
          { id: 'local_maximum_added_fire_damage', min: 30, max: 30 },
        ],
        weights: [],
        genWeights: [],
        addsTags: [],
        modTags: [],
        name: { en: '', es: '' },
        text: { en: '', es: '' },
      },
      as: {
        id: 'as',
        side: 'suffix',
        family: 'AS',
        groups: ['AS'],
        reqLevel: 1,
        stats: [{ id: 'local_attack_speed_+%', min: 20, max: 20 }],
        weights: [],
        genWeights: [],
        addsTags: [],
        modTags: [],
        name: { en: '', es: '' },
        text: { en: '', es: '' },
      },
    };
    const item = createItemFromBase(base, 50, '1.0', { prefix: 3, suffix: 3 });
    item.prefixes = [{ uid: 'f', modId: 'fire', values: [10, 30], fractured: false, favorite: false }];
    item.suffixes = [{ uid: 'a', modId: 'as', values: [20], fractured: false, favorite: false }];
    const stats = computeDisplayStats(item, base, mods);
    expect(stats.aps?.value).toBe(1.2);
    expect(stats.pdps).toBe(18); // ((10+20)/2)*1.2 = 18
    expect(stats.edps).toBe(24); // ((10+30)/2)*1.2 = 24
    expect(stats.totalDps).toBe(42);
  });
});
