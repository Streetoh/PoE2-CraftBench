import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../lib/__fixtures__/body-armour-fixture.json';
import fullModsRaw from '../../public/data/1.0.1.2.2/mods/body-armour.json';
import type { BaseItem, ModDef } from '../lib/data/types';
import { useBench } from './useBench';

const base = fixture.base as BaseItem;
const mods = fullModsRaw.mods as Record<string, ModDef>;

describe('useBench store', () => {
  beforeEach(() => {
    useBench.setState({
      item: null,
      history: [],
      cursor: -1,
      spent: {},
      rngState: 1337,
      mirrors: [],
    });
  });

  it('tracks undo/redo and session currency spent', () => {
    const store = useBench.getState();
    store.selectBase(base, fixture.patch, { prefix: 3, suffix: 3 }, {});
    expect(useBench.getState().item?.rarity).toBe('normal');

    useBench.getState().applyOrb('alchemy', { base, mods });
    expect(useBench.getState().item?.rarity).toBe('rare');
    expect(useBench.getState().spent.alchemy).toBe(1);

    useBench.getState().undo();
    expect(useBench.getState().item?.rarity).toBe('normal');

    useBench.getState().redo();
    expect(useBench.getState().item?.rarity).toBe('rare');
  });

  it('supports Architect Mode injection, max-1 fracture, and favorite toggles', () => {
    const store = useBench.getState();
    store.selectBase(base, fixture.patch, { prefix: 3, suffix: 3 }, {});
    const pMods = Object.values(mods).filter((m) => m.side === 'prefix');
    store.architectInjectMod('prefix', pMods[0]);
    store.architectInjectMod('prefix', pMods[1]);

    const item = useBench.getState().item!;
    expect(item.prefixes.length).toBe(2);

    expect(store.toggleFracture(item.prefixes[0].uid)).toBe(true);
    // Second fracture must fail (max 1)
    expect(store.toggleFracture(item.prefixes[1].uid)).toBe(false);

    store.toggleFavorite(item.prefixes[1].uid);
    expect(useBench.getState().item!.prefixes[1].favorite).toBe(true);
  });

  it('records structured history entries and jumps cleanly to earlier steps synced with Undo/Redo', () => {
    const store = useBench.getState();
    store.selectBase(base, fixture.patch, { prefix: 3, suffix: 3 }, {});
    expect(useBench.getState().historyEntries.length).toBe(1);
    expect(useBench.getState().historyEntries[0].kind).toBe('base');

    useBench.getState().applyOrb('alchemy', { base, mods });
    useBench.getState().applyOrb('exalted', { base, mods });
    useBench.getState().applyOrb('chaos', { base, mods });

    const s1 = useBench.getState();
    expect(s1.historyEntries.length).toBe(4);
    expect(s1.historyEntries[1].currencyKey).toBe('alchemy');
    expect(s1.historyEntries[1].added.length).toBe(4);
    expect(s1.historyEntries[2].currencyKey).toBe('exalted');
    expect(s1.historyEntries[2].added.length).toBe(1);
    expect(s1.historyEntries[3].currencyKey).toBe('chaos');
    expect(s1.historyEntries[3].removed.length).toBe(1);
    expect(s1.historyEntries[3].added.length).toBe(1);

    // Jump back to step #1 (after Alchemy, 4 mods)
    useBench.getState().jumpToHistoryStep(1);
    expect(useBench.getState().cursor).toBe(1);
    expect(
      useBench.getState().item!.prefixes.length + useBench.getState().item!.suffixes.length,
    ).toBe(4);

    // Redo advances to step #2 (after Exalted, 5 mods)
    useBench.getState().redo();
    expect(useBench.getState().cursor).toBe(2);
    expect(
      useBench.getState().item!.prefixes.length + useBench.getState().item!.suffixes.length,
    ).toBe(5);
  });

  it('saves and loads mirrored read-only copies', () => {
    const store = useBench.getState();
    store.selectBase(base, fixture.patch, { prefix: 3, suffix: 3 }, {});
    store.applyOrb('mirror', { base, mods });
    const mirrors = useBench.getState().mirrors;
    expect(mirrors.length).toBe(1);
    expect(mirrors[0].mirrored).toBe(true);

    store.loadMirror(mirrors[0].uid);
    expect(useBench.getState().item?.mirrored).toBe(true);

    store.deleteMirror(mirrors[0].uid);
    expect(useBench.getState().mirrors.length).toBe(0);
  });

  it('consumes unpinned Omens into spent, keeps pinned Omens active, and manages Checkpoints', () => {
    const store = useBench.getState();
    store.selectBase(base, fixture.patch, { prefix: 3, suffix: 3 }, {});
    useBench.getState().applyOrb('alchemy', { base, mods });

    // Unpinned Omen should be consumed after applying Exalted
    useBench.getState().toggleOmen('sinistral_exaltation');
    expect(useBench.getState().activeOmens).toContain('sinistral_exaltation');
    useBench.getState().applyOrb('exalted', { base, mods });
    expect(useBench.getState().activeOmens).not.toContain('sinistral_exaltation');
    expect(useBench.getState().spent['omen:sinistral_exaltation']).toBe(1);

    // Pinned Omen stays active across crafts
    useBench.getState().togglePinOmen('whittling');
    expect(useBench.getState().activeOmens).toContain('whittling');
    expect(useBench.getState().pinnedOmens).toContain('whittling');
    useBench.getState().applyOrb('chaos', { base, mods });
    expect(useBench.getState().activeOmens).toContain('whittling');
    expect(useBench.getState().spent['omen:whittling']).toBe(1);

    // Checkpoints save, duplicate, rename, restore, delete
    useBench.getState().saveCheckpoint('Before Vaal');
    const cps = useBench.getState().checkpoints;
    expect(cps.length).toBe(1);
    const cpId = cps[0].id;

    useBench.getState().duplicateCheckpoint(cpId);
    expect(useBench.getState().checkpoints.length).toBe(2);

    useBench.getState().renameCheckpoint(cpId, 'Renamed Base');
    expect(useBench.getState().checkpoints.find((c) => c.id === cpId)?.name).toBe('Renamed Base');

    useBench.getState().applyOrb('vaal', { base, mods });
    expect(useBench.getState().item?.corrupted).toBe(true);

    useBench.getState().restoreCheckpoint(cpId);
    expect(useBench.getState().item?.corrupted).toBe(false);

    useBench.getState().deleteCheckpoint(cpId);
    expect(useBench.getState().checkpoints.length).toBe(1);
  });

  it('clears the central item and resets clearedByUser when a new base is selected', () => {
    const store = useBench.getState();
    store.selectBase(base, fixture.patch, { prefix: 3, suffix: 3 }, {});
    expect(useBench.getState().item).not.toBeNull();
    expect(useBench.getState().clearedByUser).toBe(false);

    useBench.getState().clearItem();
    expect(useBench.getState().item).toBeNull();
    expect(useBench.getState().history).toHaveLength(0);
    expect(useBench.getState().cursor).toBe(-1);
    expect(useBench.getState().clearedByUser).toBe(true);

    useBench.getState().selectBase(base, fixture.patch, { prefix: 3, suffix: 3 }, {});
    expect(useBench.getState().item).not.toBeNull();
    expect(useBench.getState().clearedByUser).toBe(false);
  });

  it('generates PoE2-style rare names on Alchemy/Regal, allows editing item.name, and restores snapshots after tutorial', () => {
    const store = useBench.getState();
    store.selectBase(base, fixture.patch, { prefix: 3, suffix: 3 }, {});
    expect(useBench.getState().item?.name).toBeUndefined();

    useBench.getState().applyOrb('alchemy', { base, mods });
    const rareItem = useBench.getState().item!;
    expect(rareItem.rarity).toBe('rare');
    expect(rareItem.name).toBeTruthy();
    expect(rareItem.name!.split(' ').length).toBeGreaterThanOrEqual(2);

    useBench.getState().setItemName('Dread Cloak');
    expect(useBench.getState().item?.name).toBe('Dread Cloak');

    const snap = useBench.getState().captureTutorialSnapshot();
    useBench.getState().selectBase(base, fixture.patch, { prefix: 3, suffix: 3 }, {});
    useBench.getState().setUsableOnly(true);
    expect(useBench.getState().item?.rarity).toBe('normal');

    useBench.getState().restoreTutorialSnapshot(snap);
    expect(useBench.getState().item?.rarity).toBe('rare');
    expect(useBench.getState().item?.name).toBe('Dread Cloak');
    expect(useBench.getState().settings.usableOnly).toBe(false);
  });
});
