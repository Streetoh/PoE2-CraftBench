import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type {
  AugmentMeta,
  BaseItem,
  ClassData,
  Item,
  ModDef,
  ModRoll,
  Phase2Data,
} from '../lib/data/types';
import { computeDisplayStats } from '../lib/engine/stats';
import type { Preview } from '../lib/preview/risk';

const mockHighlights = vi.hoisted<Record<string, 'new' | 'changed'>>(() => ({}));
const mockAltState = vi.hoisted<{ altHeld: boolean }>(() => ({ altHeld: false }));
vi.mock('../store/useUI', () => ({
  useUI: (selector: (s: { modHighlights: Record<string, 'new' | 'changed'>; altHeld: boolean; setArchitectSlot: () => void; dismissModHighlight: () => void }) => unknown) =>
    selector({
      modHighlights: mockHighlights,
      altHeld: mockAltState.altHeld,
      setArchitectSlot: () => {},
      dismissModHighlight: () => {},
    }),
}));

import { ItemCard } from './ItemCard';
import { deriveSpecialItemProps, getHeaderOrnament, getModOrigin } from './itemCardVisuals';

function makeRoll(overrides: Partial<ModRoll> = {}): ModRoll {
  return {
    uid: 'u1',
    modId: 'ModA',
    values: [20],
    fractured: false,
    favorite: false,
    ...overrides,
  };
}

const sampleBase: BaseItem = {
  id: 'BodyTest',
  classSlug: 'body-armour',
  itemClass: 'Body Armours',
  name: { en: 'Iron Plate', es: 'Placa de hierro' },
  tags: ['str_armour', 'body_armour', 'armour', 'default'],
  props: { armour: { min: 100, max: 120 } },
  implicits: [],
  reqs: { level: 50, str: 80, dex: 0, int: 0 },
  dropLevel: 50,
  maxSockets: 2,
  icon: 'icons/bases/body.png',
};

const wardRune: AugmentMeta = {
  id: 'Metadata/Items/SoulCores/RuneWard1Normal',
  kind: 'rune',
  reqLevel: 20,
  name: { en: 'Ward Rune', es: 'Runa de barrera' },
  icon: 'icons/augments/ward.png',
  effects: [
    {
      categoryKey: 'Armour',
      targets: ['Armour'],
      text: {
        en: ['+20 to maximum Runic Ward'],
        es: ['+20 a la barrera rúnica máxima'],
      },
      stats: [{ id: 'local_ward', value: 20, local: true }],
    },
  ],
};

const runeEffectMod: ModDef = {
  id: 'RuneEffectMod',
  side: 'suffix',
  family: 'RuneEffect',
  groups: ['RuneEffect'],
  reqLevel: 1,
  stats: [{ id: 'local_rune_effect_+%', min: 50, max: 50 }],
  weights: [],
  genWeights: [],
  addsTags: [],
  modTags: [],
  name: { en: 'of Runes', es: 'de Runas' },
  text: { en: '50% increased effect of Socketed Runes', es: '50% efecto aumentado de Runas engarzadas' },
};

const desecratedMod: ModDef = {
  id: 'DesecratedLife',
  side: 'prefix',
  family: 'DesLife',
  groups: ['DesLife'],
  reqLevel: 40,
  stats: [{ id: 'base_maximum_life', min: 40, max: 60 }],
  weights: [],
  genWeights: [],
  addsTags: [],
  modTags: ['life'],
  name: { en: 'Profane', es: 'Profano' },
  text: { en: '+(40-60) to maximum Life', es: '+(40-60) a la vida máxima' },
};

const conquerorMod: ModDef = {
  id: 'ConqResist',
  side: 'suffix',
  family: 'ConqRes',
  groups: ['ConqRes'],
  reqLevel: 50,
  stats: [{ id: 'base_fire_damage_resistance_%', min: 20, max: 30 }],
  weights: [],
  genWeights: [],
  addsTags: [],
  modTags: ['fire_resistance'],
  name: { en: 'of Conquest', es: 'de Conquista' },
  text: { en: '+(20-30)% to Fire Resistance', es: '+(20-30)% a la resistencia al fuego' },
};

const baseClassData: ClassData = {
  classMeta: {
    slug: 'body-armour',
    itemClass: 'Body Armours',
    category: 'armour',
    label: { en: 'Body Armour', es: 'Armadura corporal' },
    sockets: 2,
    affixLimits: { prefix: 3, suffix: 3 },
    baseCount: 1,
    modCount: 3,
  },
  bases: [sampleBase],
  implicitMods: {},
  mods: {
    DesecratedLife: desecratedMod,
    ConqResist: conquerorMod,
    RuneEffectMod: runeEffectMod,
  },
  statsEn: {},
  statsEs: {},
};

const samplePhase2: Phase2Data = {
  omens: [],
  essences: [],
  qualityCurrencies: [],
  augments: [wardRune],
  leagueItems: [],
  desecratedMods: { DesecratedLife: desecratedMod },
  conquerorsMods: { ConqResist: conquerorMod },
  essenceSpecialMods: {},
  statsEn: {},
  statsEs: {},
};

function makeItem(overrides: Partial<Item> = {}): Item {
  return {
    uid: 'item-1',
    baseId: sampleBase.id,
    classSlug: sampleBase.classSlug,
    ilvl: 82,
    rarity: 'rare',
    corrupted: false,
    mirrored: false,
    quality: 0,
    sockets: 2,
    socketedAugments: [null, null],
    affixLimits: { prefix: 3, suffix: 3 },
    implicits: [],
    corruptedImplicits: [],
    prefixes: [],
    suffixes: [],
    patch: '1.0.1.2.2',
    ...overrides,
  };
}

describe('itemCardVisuals pure helpers', () => {
  it('resolves modifier origin bars with strict priority order', () => {
    expect(getModOrigin(makeRoll({ desecrated: true, conqueror: true }))).toBe('desecrated');
    expect(getModOrigin(makeRoll({ conqueror: true, fractured: true }))).toBe('conqueror');
    expect(getModOrigin(makeRoll({ fractured: true, essence: true }))).toBe('fractured');
    expect(getModOrigin(makeRoll({ essence: true }))).toBe('essence');
    expect(getModOrigin(makeRoll())).toBe('none');
  });

  it('resolves ornamental header variant with priority conqueror > desecrated > runeforged > catalyst > none', () => {
    expect(getHeaderOrnament(makeItem())).toBe('none');
    expect(getHeaderOrnament(makeItem({ catalystType: 'life', quality: 10 }))).toBe('catalyst');
    expect(
      getHeaderOrnament(makeItem({ socketedAugments: [wardRune.id, null], catalystType: 'life' })),
    ).toBe('runeforged');
    expect(
      getHeaderOrnament(
        makeItem({
          socketedAugments: [wardRune.id, null],
          prefixes: [makeRoll({ desecrated: true })],
        }),
      ),
    ).toBe('desecrated');
    expect(
      getHeaderOrnament(
        makeItem({
          prefixes: [makeRoll({ desecrated: true })],
          suffixes: [makeRoll({ conqueror: true })],
        }),
      ),
    ).toBe('conqueror');
    // Empty slots do not trigger runeforged
    expect(getHeaderOrnament(makeItem({ sockets: 2, socketedAugments: [null, null] }))).toBe('none');
  });

  it('derives Runic Ward (scaled by rune effect & quality) when base has no native ward', () => {
    const item = makeItem({
      quality: 20,
      socketedAugments: [wardRune.id, null],
      suffixes: [makeRoll({ uid: 're', modId: 'RuneEffectMod', values: [50] })],
    });
    const allMods = { ...baseClassData.mods };
    const augMap = new Map([[wardRune.id, wardRune]]);
    const stats = computeDisplayStats(item, sampleBase, allMods, augMap);
    const special = deriveSpecialItemProps(item, sampleBase, allMods, augMap, stats);
    // 20 * 1.5 = 30 flat ward, then * 1.2 quality = 36
    expect(special.runicWard).toEqual({ value: 36, modified: true });
    expect(special.runeEffectPct).toBe(50);
  });

  it('renders ItemCard with origin attributes, header ornament, Runic Ward, and priority over origin tint', () => {
    mockHighlights.d1 = 'new';
    mockHighlights.c1 = 'changed';

    const item = makeItem({
      socketedAugments: [wardRune.id, null],
      prefixes: [
        makeRoll({ uid: 'd1', modId: 'DesecratedLife', values: [50], desecrated: true }),
        makeRoll({ uid: 'f1', modId: 'DesecratedLife', values: [45], fractured: true }),
      ],
      suffixes: [
        makeRoll({ uid: 'c1', modId: 'ConqResist', values: [25], conqueror: true }),
        makeRoll({ uid: 'e1', modId: 'RuneEffectMod', values: [50], essence: true }),
      ],
    });

    const riskPreview: Preview = {
      legal: true,
      lines: {
        c1: { kind: 'remove', p: 0.5, guaranteed: false },
      },
      openSlots: [],
      favorites: [],
      eligibleFamilyIds: new Set(),
      eligibleModIds: new Set(),
    };

    try {
      const html = renderToStaticMarkup(
        createElement(ItemCard, {
          item,
          base: sampleBase,
          classData: baseClassData,
          corruptedData: null,
          phase2Data: samplePhase2,
          preview: riskPreview,
          isOverAltar: true,
          reduced: false,
          onCardClick: () => {},
          onPointerEnterAltar: () => {},
          onPointerLeaveAltar: () => {},
          flashNonce: 0,
        }),
      );

      expect(html).toContain('data-header-ornament="conqueror"');
      expect(html).toContain('data-mod-origin="desecrated"');
      expect(html).toContain('data-mod-origin="conqueror"');
      expect(html).toContain('data-mod-origin="fractured"');
      expect(html).toContain('data-mod-origin="essence"');
      expect(html).toContain('data-special-prop="runic-ward"');
      expect(html).toContain('data-special-prop="rune-effect"');
      // New highlight wins on d1 (no preview on d1) and suppresses origin tint class
      expect(html).toContain('data-mod-uid="d1" data-mod-origin="desecrated" data-newly-added="true"');
      // Risk preview overrides changed highlight on c1 while keeping its origin bar attribute
      expect(html).toContain('data-mod-uid="c1" data-mod-origin="conqueror" data-newly-added="false" data-divine-changed="false"');
      expect(html).toContain('50% RISK');
    } finally {
      delete mockHighlights.d1;
      delete mockHighlights.c1;
    }
  });

  it('distinguishes CoW/Forgemark locked mods from standard Fractured mods and renders imported item.reqs over base.reqs', () => {
    const item = makeItem({
      reqs: { level: 45, str: 78, dex: 56, int: 0 },
      suffixes: [
        makeRoll({
          uid: 'cow-fm',
          modId: 'ConqResist',
          values: [25],
          conqueror: true,
          fractured: true,
          forgemark: true,
        }),
      ],
    });

    const html = renderToStaticMarkup(
      createElement(ItemCard, {
        item,
        base: sampleBase,
        classData: baseClassData,
        corruptedData: null,
        phase2Data: samplePhase2,
        preview: null,
        isOverAltar: false,
        reduced: false,
        onCardClick: () => {},
        onPointerEnterAltar: () => {},
        onPointerLeaveAltar: () => {},
        flashNonce: 0,
      }),
    );

    // Imported requirements (45 / 78 Str / 56 Dex) override base.reqs (50 / 80 Str)
    expect(html).toContain('data-card-reqs="true"');
    expect(html).toContain('45');
    expect(html).toContain('78');
    expect(html).toContain('56');
    expect(html).not.toContain('80 Str');

    // CoW/Forgemark locked mod keeps red conqueror origin, gold locked text class, CoW · Forgemark chip, and CoW label (NOT amber Fractured)
    expect(html).toContain('data-mod-origin="conqueror"');
    expect(html).toContain('data-cow-locked="true"');
    expect(html).toContain('CoW · Forgemark');
    expect(html).toContain('>CoW<');
    expect(html).not.toContain('>Fractured<');
  });

  it('renders a 2-line Rare header (Dread Cloak + Dastard Armour) and 1-line headers for Normal/Magic items', () => {
    const dastardBase: BaseItem = {
      ...sampleBase,
      id: 'Metadata/Items/Armours/BodyArmours/FourBodyStrDex2Endgame',
      name: { en: 'Dastard Armour', es: 'Armadura de cobarde' },
    };
    const rareItem = makeItem({
      name: 'Dread Cloak',
      baseId: dastardBase.id,
      rarity: 'rare',
    });
    const rareHtml = renderToStaticMarkup(
      createElement(ItemCard, {
        item: rareItem,
        base: dastardBase,
        classData: baseClassData,
        corruptedData: null,
        phase2Data: samplePhase2,
        preview: null,
        isOverAltar: false,
        reduced: false,
        onCardClick: () => {},
        onPointerEnterAltar: () => {},
        onPointerLeaveAltar: () => {},
        flashNonce: 0,
      }),
    );

    expect(rareHtml).toContain('data-rare-two-line-header="true"');
    expect(rareHtml).toContain('data-item-rare-name="true"');
    expect(rareHtml).toContain('Dread Cloak');
    expect(rareHtml).toContain('data-item-base-name="true"');
    expect(rareHtml).toContain('Dastard Armour');

    const normalItem = makeItem({
      name: 'Should Not Render',
      baseId: dastardBase.id,
      rarity: 'normal',
    });
    const normalHtml = renderToStaticMarkup(
      createElement(ItemCard, {
        item: normalItem,
        base: dastardBase,
        classData: baseClassData,
        corruptedData: null,
        phase2Data: samplePhase2,
        preview: null,
        isOverAltar: false,
        reduced: false,
        onCardClick: () => {},
        onPointerEnterAltar: () => {},
        onPointerLeaveAltar: () => {},
        flashNonce: 0,
      }),
    );

    expect(normalHtml).not.toContain('data-rare-two-line-header="true"');
    expect(normalHtml).not.toContain('Should Not Render');
    expect(normalHtml).toContain('Dastard Armour');
  });

  it('renders clean Simple view (no Item Level, no side labels, no empty slots, no ranges) and peeks Advanced when Alt is held', () => {
    const item = makeItem({
      ilvl: 67,
      prefixes: [makeRoll({ uid: 'p1', modId: 'DesecratedLife', values: [52] })],
      suffixes: [makeRoll({ uid: 's1', modId: 'ConqResist', values: [25], fractured: true })],
    });

    try {
      mockAltState.altHeld = false;

      const simpleHtml = renderToStaticMarkup(
        createElement(ItemCard, {
          item,
          base: sampleBase,
          classData: baseClassData,
          corruptedData: null,
          phase2Data: samplePhase2,
          preview: null,
          isOverAltar: false,
          reduced: false,
          viewModeOverride: 'simple',
          onCardClick: () => {},
          onPointerEnterAltar: () => {},
          onPointerLeaveAltar: () => {},
          flashNonce: 0,
        }),
      );

      expect(simpleHtml).toContain('data-card-view-mode="simple"');
      expect(simpleHtml).toContain('data-alt-peek="false"');
      expect(simpleHtml).toContain('data-simple-block="explicits"');
      expect(simpleHtml).not.toContain('Item Level 67');
      expect(simpleHtml).not.toContain('PREFIX');
      expect(simpleHtml).not.toContain('SUFFIX');
      expect(simpleHtml).not.toContain('Empty Prefix');
      expect(simpleHtml).not.toContain('(40-60)');
      expect(simpleHtml).toContain('data-simple-tone="fractured"');

      // Holding Alt in Simple mode temporarily switches to Advanced view
      mockAltState.altHeld = true;
      const altHtml = renderToStaticMarkup(
        createElement(ItemCard, {
          item,
          base: sampleBase,
          classData: baseClassData,
          corruptedData: null,
          phase2Data: samplePhase2,
          preview: null,
          isOverAltar: false,
          reduced: false,
          viewModeOverride: 'simple',
          onCardClick: () => {},
          onPointerEnterAltar: () => {},
          onPointerLeaveAltar: () => {},
          flashNonce: 0,
        }),
      );

      expect(altHtml).toContain('data-card-view-mode="advanced"');
      expect(altHtml).toContain('data-alt-peek="true"');
      expect(altHtml).toContain('Item Level 67');
      expect(altHtml).toContain('PREFIX');
      expect(altHtml).toContain('(40-60)');
    } finally {
      mockAltState.altHeld = false;
    }
  });
});
