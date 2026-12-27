import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import type {
  AffixSide,
  BaseItem,
  BenchTool,
  Checkpoint,
  CraftLogEvent,
  CurrencyKey,
  HistoryEntry,
  Item,
  ModDef,
  OmenKey,
  WeightMode,
} from '../lib/data/types';
import {
  applyCurrency,
  cloneItem,
  createItemFromBase,
  nextUid,
  type CraftContext,
  type CraftHistoryPayload,
} from '../lib/engine/currency';
import { applyEssence } from '../lib/engine/essences';
import {
  applyQualityCurrency,
  canApplyQualityCurrency,
  socketAugment,
  unsocketAugment as engineUnsocketAugment,
} from '../lib/engine/augments-quality';
import {
  applyBone,
  applyConquerorItem,
  chooseDesecrationOption,
  rerollPendingDesecration,
} from '../lib/engine/leagues';
import { toggleOmenSelection } from '../lib/engine/omens';
import { generateDeterministicRareName } from '../lib/engine/rare-names';
import { createSeedFromTime, type RngState } from '../lib/engine/rng';
import { normalizeLangMode, type LangMode } from '../i18n/translate';

const MAX_HISTORY = 200;
const MAX_MIRRORS = 20;
const MAX_CHECKPOINTS = 30;

export type ItemCardViewMode = 'advanced' | 'simple';

export interface BenchSettings {
  langMode: LangMode;
  themeId: string;
  performanceMode: boolean;
  weightMode: WeightMode;
  itemCardViewMode: ItemCardViewMode;
  usableOnly: boolean;
}

export interface ApplyOrbOutcome {
  events: CraftLogEvent[];
  addedUids: string[];
  changedUids: string[];
  applied?: boolean;
  openedWellOfSouls?: boolean;
}

export interface BenchTutorialSnapshot {
  item: Item | null;
  clearedByUser: boolean;
  history: Item[];
  historyEntries: HistoryEntry[];
  cursor: number;
  spent: Partial<Record<string, number>>;
  activeOmens: OmenKey[];
  usableOnly: boolean;
}

export interface BenchState {
  version: number;
  settings: BenchSettings;
  item: Item | null;
  clearedByUser: boolean;
  history: Item[];
  historyEntries: HistoryEntry[];
  cursor: number;
  spent: Partial<Record<string, number>>;
  rngState: RngState;
  mirrors: Item[];
  activeOmens: OmenKey[];
  pinnedOmens: OmenKey[];
  checkpoints: Checkpoint[];

  selectBase: (
    base: BaseItem,
    patch: string,
    affixLimits: { prefix: number; suffix: number },
    implicitMods: Record<string, ModDef>,
  ) => void;
  clearItem: () => void;
  setIlvl: (ilvl: number) => void;
  setQuality: (quality: number) => void;
  setItemName: (name: string) => void;
  captureTutorialSnapshot: () => BenchTutorialSnapshot;
  restoreTutorialSnapshot: (snap: BenchTutorialSnapshot) => void;
  applyOrb: (currencyKey: CurrencyKey, ctx: CraftContext) => ApplyOrbOutcome;
  applyTool: (
    tool: BenchTool,
    ctx: CraftContext,
    opts?: { targetUid?: string; socketIndex?: number },
  ) => ApplyOrbOutcome;
  unsocketAt: (socketIndex: number, ctx: CraftContext) => void;
  rerollDesecration: (ctx: CraftContext) => void;
  chooseDesecration: (optionIndex: number, ctx: CraftContext) => ApplyOrbOutcome;
  undo: () => void;
  redo: () => void;
  jumpToHistoryStep: (index: number) => void;
  resetSession: () => void;

  // Omens
  toggleOmen: (key: OmenKey) => void;
  activateOmens: (keys: OmenKey[]) => void;
  togglePinOmen: (key: OmenKey) => void;
  clearActiveOmens: () => void;

  // Checkpoints
  saveCheckpoint: (name: string) => void;
  restoreCheckpoint: (id: string) => void;
  duplicateCheckpoint: (id: string) => void;
  renameCheckpoint: (id: string, name: string) => void;
  deleteCheckpoint: (id: string) => void;

  // Import
  importParsedItem: (item: Item, label?: string) => void;
  importProjectState: (item: Item, spent?: Partial<Record<string, number>>, checkpoints?: Checkpoint[]) => void;

  // Architect Mode actions
  architectInjectMod: (side: AffixSide, modDef: ModDef, tier?: number, values?: number[]) => void;
  architectRemoveMod: (uid: string) => void;
  toggleFracture: (uid: string) => boolean;
  toggleFavorite: (uid: string) => void;

  // Mirrors
  loadMirror: (uid: string) => void;
  deleteMirror: (uid: string) => void;

  // Settings
  setLangMode: (langMode: LangMode) => void;
  setThemeId: (themeId: string) => void;
  setPerformanceMode: (on: boolean) => void;
  setWeightMode: (mode: WeightMode) => void;
  setItemCardViewMode: (mode: ItemCardViewMode) => void;
  setUsableOnly: (on: boolean) => void;
}

function makeBaseEntry(item: Item): HistoryEntry {
  return {
    step: 0,
    kind: 'base',
    added: [],
    removed: [],
    rerolled: [],
    baseName: item.baseName,
    ilvlValue: item.ilvl,
  };
}

function pushSnapshot(
  history: Item[],
  historyEntries: HistoryEntry[],
  cursor: number,
  nextItem: Item,
  payload: CraftHistoryPayload,
): { history: Item[]; historyEntries: HistoryEntry[]; cursor: number } {
  const truncatedItems = history.slice(0, cursor + 1);
  const alignedEntries =
    historyEntries.length === history.length
      ? historyEntries.slice(0, cursor + 1)
      : truncatedItems.map((it, idx) =>
          historyEntries[idx] ?? {
            ...makeBaseEntry(it),
            step: idx,
          },
        );

  const prevStep = alignedEntries.length > 0 ? alignedEntries[alignedEntries.length - 1].step : 0;
  truncatedItems.push(cloneItem(nextItem));
  alignedEntries.push({ ...payload, step: prevStep + 1 });

  if (truncatedItems.length > MAX_HISTORY) {
    truncatedItems.shift();
    alignedEntries.shift();
  }
  return {
    history: truncatedItems,
    historyEntries: alignedEntries,
    cursor: truncatedItems.length - 1,
  };
}

function consumeOmens(
  activeOmens: OmenKey[],
  pinnedOmens: OmenKey[],
  consumed: OmenKey[],
  spent: Partial<Record<string, number>>,
): { nextActive: OmenKey[]; nextSpent: Partial<Record<string, number>> } {
  if (consumed.length === 0) return { nextActive: activeOmens, nextSpent: spent };
  const nextSpent = { ...spent };
  for (const ok of consumed) {
    const k = `omen:${ok}`;
    nextSpent[k] = (nextSpent[k] ?? 0) + 1;
  }
  const pinnedSet = new Set(pinnedOmens);
  const consumedSet = new Set(consumed);
  const nextActive = activeOmens.filter((k) => !consumedSet.has(k) || pinnedSet.has(k));
  return { nextActive, nextSpent };
}

const memoryFallback: Record<string, string> = {};
const safeStorage: StateStorage = {
  getItem: (name) => {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(name) : (memoryFallback[name] ?? null);
    } catch {
      return memoryFallback[name] ?? null;
    }
  },
  setItem: (name, value) => {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(name, value);
      else memoryFallback[name] = value;
    } catch {
      memoryFallback[name] = value;
    }
  },
  removeItem: (name) => {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(name);
      else delete memoryFallback[name];
    } catch {
      delete memoryFallback[name];
    }
  },
};

export const DEFAULT_SETTINGS: BenchSettings = {
  langMode: 'en',
  themeId: 'vaal-doryani',
  performanceMode: false,
  weightMode: 'estimated',
  itemCardViewMode: 'advanced',
  usableOnly: false,
};

export const useBench = create<BenchState>()(
  persist(
    (set, get) => ({
      version: 3,
      settings: { ...DEFAULT_SETTINGS },
      item: null,
      clearedByUser: false,
      history: [],
      historyEntries: [],
      cursor: -1,
      spent: {},
      rngState: createSeedFromTime(),
      mirrors: [],
      activeOmens: [],
      pinnedOmens: [],
      checkpoints: [],

      selectBase: (base, patch, affixLimits, implicitMods) => {
        const currentIlvl = get().item?.ilvl ?? Math.max(base.dropLevel, 82);
        const item = createItemFromBase(base, currentIlvl, patch, affixLimits, implicitMods);
        set({
          item,
          clearedByUser: false,
          history: [cloneItem(item)],
          historyEntries: [makeBaseEntry(item)],
          cursor: 0,
          spent: {},
        });
      },

      clearItem: () => {
        set({
          item: null,
          clearedByUser: true,
          history: [],
          historyEntries: [],
          cursor: -1,
          spent: {},
        });
      },

      setIlvl: (ilvl) => {
        const cur = get().item;
        if (!cur) return;
        const clamped = Math.max(1, Math.min(100, Math.round(ilvl)));
        if (clamped === cur.ilvl) return;
        const next = { ...cloneItem(cur), ilvl: clamped };
        const snap = pushSnapshot(get().history, get().historyEntries, get().cursor, next, {
          kind: 'ilvl',
          added: [],
          removed: [],
          rerolled: [],
          ilvlValue: clamped,
        });
        set({ item: next, ...snap });
      },

      setQuality: (quality) => {
        const cur = get().item;
        if (!cur || cur.corrupted || cur.mirrored) return;
        const clamped = Math.max(0, Math.min(40, Math.round(quality)));
        if (clamped === cur.quality) return;
        const next = { ...cloneItem(cur), quality: clamped };
        const snap = pushSnapshot(get().history, get().historyEntries, get().cursor, next, {
          kind: 'quality',
          added: [],
          removed: [],
          rerolled: [],
          qualityValue: clamped,
        });
        set({ item: next, ...snap });
      },

      setItemName: (rawName) => {
        const cur = get().item;
        if (!cur || cur.rarity !== 'rare' || cur.corrupted || cur.mirrored) return;
        const trimmed = rawName.trim();
        const next = { ...cloneItem(cur), name: trimmed || undefined };
        const { history, cursor } = get();
        const nextHistory = history.map((it, idx) => (idx === cursor ? cloneItem(next) : it));
        set({ item: next, history: nextHistory });
      },

      captureTutorialSnapshot: () => {
        const s = get();
        return {
          item: s.item ? cloneItem(s.item) : null,
          clearedByUser: s.clearedByUser,
          history: s.history.map((it) => cloneItem(it)),
          historyEntries: s.historyEntries.map((e) => ({
            ...e,
            added: e.added.map((m) => ({ ...m, values: [...m.values] })),
            removed: e.removed.map((m) => ({ ...m, values: [...m.values] })),
            rerolled: e.rerolled.map((r) => ({
              ...r,
              beforeValues: [...r.beforeValues],
              afterValues: [...r.afterValues],
            })),
          })),
          cursor: s.cursor,
          spent: { ...s.spent },
          activeOmens: [...s.activeOmens],
          usableOnly: s.settings.usableOnly,
        };
      },

      restoreTutorialSnapshot: (snap) => {
        set((s) => ({
          item: snap.item ? cloneItem(snap.item) : null,
          clearedByUser: snap.clearedByUser,
          history: snap.history.map((it) => cloneItem(it)),
          historyEntries: snap.historyEntries,
          cursor: snap.cursor,
          spent: { ...snap.spent },
          activeOmens: [...snap.activeOmens],
          settings: { ...s.settings, usableOnly: snap.usableOnly },
        }));
      },

      applyOrb: (currencyKey, ctx) => {
        const state = get();
        if (!state.item) return { events: [], addedUids: [], changedUids: [] };
        const res = applyCurrency(
          state.item,
          currencyKey,
          { ...ctx, activeOmens: state.activeOmens, weightMode: state.settings.weightMode },
          state.rngState,
        );
        if (res.log.length === 0) return { events: [], addedUids: [], changedUids: [] };

        const baseSpent: Partial<Record<string, number>> = {
          ...state.spent,
          [currencyKey]: (state.spent[currencyKey] ?? 0) + 1,
        };
        const { nextActive, nextSpent } = consumeOmens(
          state.activeOmens,
          state.pinnedOmens,
          res.consumedOmens ?? [],
          baseSpent,
        );

        const payload: CraftHistoryPayload = res.historyPayload ?? {
          kind: 'currency',
          currencyKey,
          added: [],
          removed: [],
          rerolled: [],
        };

        if (currencyKey === 'mirror' && res.mirrorCopy) {
          const mirrors = [res.mirrorCopy, ...state.mirrors].slice(0, MAX_MIRRORS);
          const snap = pushSnapshot(state.history, state.historyEntries, state.cursor, state.item, payload);
          set({ spent: nextSpent, activeOmens: nextActive, rngState: res.rngState, mirrors, ...snap });
          return { events: res.log, addedUids: [], changedUids: [], applied: true };
        }

        const snap = pushSnapshot(state.history, state.historyEntries, state.cursor, res.item, payload);
        set({
          item: res.item,
          ...snap,
          spent: nextSpent,
          activeOmens: nextActive,
          rngState: res.rngState,
        });
        return { events: res.log, addedUids: res.addedUids, changedUids: res.changedUids, applied: true };
      },

      applyTool: (tool, ctx, opts) => {
        if (tool.kind === 'orb') {
          return get().applyOrb(tool.key, ctx);
        }

        const state = get();
        if (!state.item) return { events: [], addedUids: [], changedUids: [] };

        if (tool.kind === 'essence') {
          const essence = ctx.phase2?.essences.find((e) => e.key === tool.key);
          if (!essence) return { events: [], addedUids: [], changedUids: [] };
          const res = applyEssence(
            state.item,
            essence,
            { ...ctx, activeOmens: state.activeOmens, weightMode: state.settings.weightMode },
            state.rngState,
          );
          if (!res.historyPayload) return { events: [], addedUids: [], changedUids: [] };
          const baseSpent: Partial<Record<string, number>> = {
            ...state.spent,
            [`essence:${essence.key}`]: (state.spent[`essence:${essence.key}`] ?? 0) + 1,
          };
          const { nextActive, nextSpent } = consumeOmens(
            state.activeOmens,
            state.pinnedOmens,
            res.consumedOmens ?? [],
            baseSpent,
          );
          const snap = pushSnapshot(state.history, state.historyEntries, state.cursor, res.item, res.historyPayload);
          set({ item: res.item, ...snap, spent: nextSpent, activeOmens: nextActive, rngState: res.rngState });
          return { events: [], addedUids: res.addedUids, changedUids: res.changedUids, applied: true };
        }

        if (tool.kind === 'quality') {
          const qMeta = ctx.phase2?.qualityCurrencies.find((q) => q.key === tool.key);
          if (!qMeta) return { events: [], addedUids: [], changedUids: [] };
          if (!canApplyQualityCurrency(state.item, qMeta, ctx.base).ok) {
            return { events: [], addedUids: [], changedUids: [] };
          }
          const next = applyQualityCurrency(state.item, qMeta, ctx.base);
          const nextSpent = {
            ...state.spent,
            [`quality:${qMeta.key}`]: (state.spent[`quality:${qMeta.key}`] ?? 0) + 1,
          };
          const snap = pushSnapshot(state.history, state.historyEntries, state.cursor, next, {
            kind: qMeta.kind === 'artificer' ? 'artificer' : 'quality-orb',
            toolIcon: qMeta.icon,
            toolRemoteIcon: qMeta.remoteIcon,
            toolName: qMeta.name,
            qualityValue: next.quality,
            catalystType: next.catalystType,
            added: [],
            removed: [],
            rerolled: [],
          });
          set({ item: next, ...snap, spent: nextSpent });
          return { events: [], addedUids: [], changedUids: [], applied: true };
        }

        if (tool.kind === 'augment') {
          const aug = ctx.phase2?.augments.find((a) => a.id === tool.id);
          if (!aug) return { events: [], addedUids: [], changedUids: [] };
          const res = socketAugment(state.item, aug, ctx.base, opts?.socketIndex);
          if (res.targetIndex < 0) return { events: [], addedUids: [], changedUids: [] };
          const nextSpent = {
            ...state.spent,
            [`aug:${aug.id}`]: (state.spent[`aug:${aug.id}`] ?? 0) + 1,
          };
          const snap = pushSnapshot(state.history, state.historyEntries, state.cursor, res.item, {
            kind: 'socket-augment',
            toolIcon: aug.icon,
            toolRemoteIcon: aug.remoteIcon,
            toolName: aug.name,
            augmentName: aug.name,
            socketIndex: res.targetIndex,
            added: [],
            removed: [],
            rerolled: [],
          });
          set({ item: res.item, ...snap, spent: nextSpent });
          return { events: [], addedUids: [], changedUids: [], applied: true };
        }

        // League items
        const li = ctx.phase2?.leagueItems.find((x) => x.key === tool.key);
        if (!li) return { events: [], addedUids: [], changedUids: [] };
        if (li.action === 'desecrate') {
          const res = applyBone(
            state.item,
            li,
            { ...ctx, activeOmens: state.activeOmens, weightMode: state.settings.weightMode },
            state.rngState,
          );
          if (!res.item.pendingDesecration) return { events: [], addedUids: [], changedUids: [] };
          const baseSpent: Partial<Record<string, number>> = {
            ...state.spent,
            [`league:${li.key}`]: (state.spent[`league:${li.key}`] ?? 0) + 1,
          };
          const { nextActive, nextSpent } = consumeOmens(
            state.activeOmens,
            state.pinnedOmens,
            res.consumedOmens,
            baseSpent,
          );
          set({ item: res.item, spent: nextSpent, activeOmens: nextActive, rngState: res.rngState });
          return { events: [], addedUids: [], changedUids: [], applied: true, openedWellOfSouls: true };
        }

        if (!opts?.targetUid) return { events: [], addedUids: [], changedUids: [] };
        const res = applyConquerorItem(
          state.item,
          li,
          opts.targetUid,
          { ...ctx, weightMode: state.settings.weightMode },
          state.rngState,
        );
        if (!res.historyPayload) return { events: [], addedUids: [], changedUids: [] };
        const nextSpent = {
          ...state.spent,
          [`league:${li.key}`]: (state.spent[`league:${li.key}`] ?? 0) + 1,
        };
        const snap = pushSnapshot(state.history, state.historyEntries, state.cursor, res.item, res.historyPayload);
        set({ item: res.item, ...snap, spent: nextSpent, rngState: res.rngState });
        return { events: [], addedUids: res.addedUids, changedUids: res.changedUids, applied: true };
      },

      unsocketAt: (socketIndex, ctx) => {
        const state = get();
        if (!state.item) return;
        const augId = state.item.socketedAugments[socketIndex];
        if (!augId) return;
        const aug = ctx.phase2?.augments.find((a) => a.id === augId);
        const next = engineUnsocketAugment(state.item, socketIndex);
        const snap = pushSnapshot(state.history, state.historyEntries, state.cursor, next, {
          kind: 'unsocket-augment',
          toolIcon: aug?.icon,
          toolRemoteIcon: aug?.remoteIcon,
          augmentName: aug?.name,
          socketIndex,
          added: [],
          removed: [],
          rerolled: [],
        });
        set({ item: next, ...snap });
      },

      rerollDesecration: (ctx) => {
        const state = get();
        if (!state.item?.pendingDesecration) return;
        const res = rerollPendingDesecration(state.item, ctx, state.rngState);
        set({ item: res.item, rngState: res.rngState });
      },

      chooseDesecration: (optionIndex, ctx) => {
        const state = get();
        if (!state.item?.pendingDesecration) return { events: [], addedUids: [], changedUids: [] };
        const res = chooseDesecrationOption(state.item, optionIndex, ctx);
        if (!res.historyPayload) return { events: [], addedUids: [], changedUids: [] };
        const snap = pushSnapshot(state.history, state.historyEntries, state.cursor, res.item, res.historyPayload);
        set({ item: res.item, ...snap });
        return { events: [], addedUids: res.addedUids, changedUids: [], applied: true };
      },

      undo: () => {
        const { history, cursor } = get();
        if (cursor <= 0) return;
        const nextCursor = cursor - 1;
        set({ item: cloneItem(history[nextCursor]), cursor: nextCursor });
      },

      redo: () => {
        const { history, cursor } = get();
        if (cursor >= history.length - 1) return;
        const nextCursor = cursor + 1;
        set({ item: cloneItem(history[nextCursor]), cursor: nextCursor });
      },

      jumpToHistoryStep: (index) => {
        const { history } = get();
        if (index < 0 || index >= history.length) return;
        set({ item: cloneItem(history[index]), cursor: index });
      },

      resetSession: () => {
        const cur = get().item;
        if (cur) {
          set({
            spent: {},
            history: [cloneItem(cur)],
            historyEntries: [makeBaseEntry(cur)],
            cursor: 0,
          });
        } else {
          set({ spent: {}, history: [], historyEntries: [], cursor: -1 });
        }
      },

      toggleOmen: (key) => {
        set((s) => ({ activeOmens: toggleOmenSelection(s.activeOmens, key) }));
      },

      activateOmens: (keys) => {
        if (keys.length === 0) return;
        set((s) => {
          let next = [...s.activeOmens];
          for (const key of keys) {
            if (!next.includes(key)) {
              next = toggleOmenSelection(next, key);
            }
          }
          return { activeOmens: next };
        });
      },

      togglePinOmen: (key) => {
        set((s) => {
          const isPinned = s.pinnedOmens.includes(key);
          const nextPinned = isPinned
            ? s.pinnedOmens.filter((k) => k !== key)
            : [...s.pinnedOmens, key];
          const nextActive =
            !isPinned && !s.activeOmens.includes(key)
              ? toggleOmenSelection(s.activeOmens, key)
              : s.activeOmens;
          return { pinnedOmens: nextPinned, activeOmens: nextActive };
        });
      },

      clearActiveOmens: () => set({ activeOmens: [], pinnedOmens: [] }),

      saveCheckpoint: (name) => {
        const state = get();
        if (!state.item) return;
        const trimmed = name.trim() || `${state.item.baseName?.en ?? state.item.classSlug} · ilvl ${state.item.ilvl}`;
        const cp: Checkpoint = {
          id: nextUid('cp'),
          name: trimmed,
          createdAt: Date.now(),
          item: cloneItem(state.item),
          spent: { ...state.spent },
        };
        set({ checkpoints: [cp, ...state.checkpoints].slice(0, MAX_CHECKPOINTS) });
      },

      restoreCheckpoint: (id) => {
        const state = get();
        const cp = state.checkpoints.find((c) => c.id === id);
        if (!cp) return;
        const copy = cloneItem(cp.item);
        const snap = pushSnapshot(state.history, state.historyEntries, state.cursor, copy, {
          kind: 'checkpoint-restore',
          checkpointName: cp.name,
          baseName: copy.baseName,
          added: [],
          removed: [],
          rerolled: [],
        });
        set({ item: copy, clearedByUser: false, ...snap });
      },

      duplicateCheckpoint: (id) => {
        const state = get();
        const cp = state.checkpoints.find((c) => c.id === id);
        if (!cp) return;
        const dup: Checkpoint = {
          id: nextUid('cp'),
          name: `${cp.name} (2)`,
          createdAt: Date.now(),
          item: cloneItem(cp.item),
          spent: { ...cp.spent },
        };
        set({ checkpoints: [dup, ...state.checkpoints].slice(0, MAX_CHECKPOINTS) });
      },

      renameCheckpoint: (id, name) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        set((s) => ({
          checkpoints: s.checkpoints.map((c) => (c.id === id ? { ...c, name: trimmed } : c)),
        }));
      },

      deleteCheckpoint: (id) => {
        set((s) => ({ checkpoints: s.checkpoints.filter((c) => c.id !== id) }));
      },

      importParsedItem: (rawItem, label) => {
        const item = cloneItem(rawItem);
        const state = get();
        const snap = pushSnapshot(state.history, state.historyEntries, state.cursor, item, {
          kind: 'import',
          baseName: item.baseName,
          ilvlValue: item.ilvl,
          checkpointName: label,
          added: [],
          removed: [],
          rerolled: [],
        });
        set({ item, clearedByUser: false, ...snap });
      },

      importProjectState: (rawItem, spent, checkpoints) => {
        const item = cloneItem(rawItem);
        set({
          item,
          clearedByUser: false,
          history: [cloneItem(item)],
          historyEntries: [
            {
              ...makeBaseEntry(item),
              kind: 'import',
            },
          ],
          cursor: 0,
          spent: spent ? { ...spent } : {},
          checkpoints: Array.isArray(checkpoints) ? checkpoints.slice(0, MAX_CHECKPOINTS) : get().checkpoints,
        });
      },

      architectInjectMod: (side, modDef, tier, customValues) => {
        const cur = get().item;
        if (!cur || cur.corrupted || cur.mirrored) return;
        const next = cloneItem(cur);
        const list = side === 'prefix' ? next.prefixes : next.suffixes;
        const limit = side === 'prefix' ? next.affixLimits.prefix : next.affixLimits.suffix;
        if (list.length >= limit) return;

        const values = customValues ?? modDef.stats.map((s) => Math.round((s.min + s.max) / 2));
        list.push({
          uid: nextUid('arch'),
          modId: modDef.id,
          values,
          fractured: false,
          favorite: false,
        });

        const total = next.prefixes.length + next.suffixes.length;
        if (total === 0) {
          next.rarity = 'normal';
          next.name = undefined;
        } else if (next.rarity === 'normal') {
          next.rarity = total <= 2 ? 'magic' : 'rare';
        } else if (total > 2) {
          next.rarity = 'rare';
        }
        if (next.rarity === 'rare' && !next.name) {
          next.name = generateDeterministicRareName(next.classSlug, get().rngState ^ total);
        }

        const snap = pushSnapshot(get().history, get().historyEntries, get().cursor, next, {
          kind: 'architect-inject',
          added: [{ modId: modDef.id, side, values: [...values], tier }],
          removed: [],
          rerolled: [],
        });
        set({ item: next, ...snap });
      },

      architectRemoveMod: (uid) => {
        const cur = get().item;
        if (!cur || cur.corrupted || cur.mirrored) return;
        const next = cloneItem(cur);
        const pFound = next.prefixes.find((r) => r.uid === uid);
        const sFound = next.suffixes.find((r) => r.uid === uid);
        const removedRoll = pFound ?? sFound;
        if (!removedRoll) return;
        const removedSide: AffixSide = pFound ? 'prefix' : 'suffix';

        next.prefixes = next.prefixes.filter((r) => r.uid !== uid);
        next.suffixes = next.suffixes.filter((r) => r.uid !== uid);
        const total = next.prefixes.length + next.suffixes.length;
        if (total === 0) {
          next.rarity = 'normal';
          next.name = undefined;
        }

        const snap = pushSnapshot(get().history, get().historyEntries, get().cursor, next, {
          kind: 'architect-remove',
          added: [],
          removed: [{ modId: removedRoll.modId, side: removedSide, values: [...removedRoll.values] }],
          rerolled: [],
        });
        set({ item: next, ...snap });
      },

      toggleFracture: (uid) => {
        const cur = get().item;
        if (!cur || cur.corrupted || cur.mirrored) return false;
        const next = cloneItem(cur);
        const pFound = next.prefixes.find((r) => r.uid === uid);
        const sFound = next.suffixes.find((r) => r.uid === uid);
        const target = pFound ?? sFound;
        if (!target) return false;
        const all = [...next.prefixes, ...next.suffixes];
        if (!target.fractured && all.some((r) => r.fractured)) {
          return false;
        }
        target.fractured = !target.fractured;
        const snap = pushSnapshot(get().history, get().historyEntries, get().cursor, next, {
          kind: 'architect-fracture',
          added: [],
          removed: [],
          rerolled: [],
          fractured: {
            modId: target.modId,
            side: pFound ? 'prefix' : 'suffix',
            values: [...target.values],
            locked: target.fractured,
          },
        });
        set({ item: next, ...snap });
        return true;
      },

      toggleFavorite: (uid) => {
        const cur = get().item;
        if (!cur) return;
        const next = cloneItem(cur);
        const target = [...next.prefixes, ...next.suffixes].find((r) => r.uid === uid);
        if (!target) return;
        target.favorite = !target.favorite;
        const { history, cursor } = get();
        const nextHistory = history.map((it, idx) => (idx === cursor ? cloneItem(next) : it));
        set({ item: next, history: nextHistory });
      },

      loadMirror: (uid) => {
        const found = get().mirrors.find((m) => m.uid === uid);
        if (!found) return;
        const copy = cloneItem(found);
        const snap = pushSnapshot(get().history, get().historyEntries, get().cursor, copy, {
          kind: 'mirror-load',
          added: [],
          removed: [],
          rerolled: [],
          baseName: copy.baseName,
        });
        set({ item: copy, clearedByUser: false, ...snap });
      },

      deleteMirror: (uid) => {
        set((s) => ({ mirrors: s.mirrors.filter((m) => m.uid !== uid) }));
      },

      setLangMode: (langMode) =>
        set((s) => ({ settings: { ...s.settings, langMode: normalizeLangMode(langMode) } })),
      setThemeId: (themeId) => set((s) => ({ settings: { ...s.settings, themeId } })),
      setPerformanceMode: (performanceMode) => set((s) => ({ settings: { ...s.settings, performanceMode } })),
      setWeightMode: (weightMode) => set((s) => ({ settings: { ...s.settings, weightMode } })),
      setItemCardViewMode: (itemCardViewMode) => set((s) => ({ settings: { ...s.settings, itemCardViewMode } })),
      setUsableOnly: (usableOnly) => set((s) => ({ settings: { ...s.settings, usableOnly } })),
    }),
    {
      name: 'poe2bench:v1',
      storage: createJSONStorage(() => safeStorage),
      partialize: (s) => ({
        version: s.version,
        settings: s.settings,
        item: s.item,
        clearedByUser: s.clearedByUser,
        history: s.history,
        historyEntries: s.historyEntries,
        cursor: s.cursor,
        spent: s.spent,
        rngState: s.rngState,
        mirrors: s.mirrors,
        activeOmens: s.activeOmens,
        pinnedOmens: s.pinnedOmens,
        checkpoints: s.checkpoints,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<BenchState>;
        const history = Array.isArray(p.history) ? p.history : current.history;
        const entries =
          Array.isArray(p.historyEntries) && p.historyEntries.length === history.length
            ? p.historyEntries
            : history.map((it, idx) => ({ ...makeBaseEntry(it), step: idx }));
        const normItem = (it: Item | null): Item | null => {
          if (!it) return null;
          return {
            ...it,
            socketedAugments: Array.isArray(it.socketedAugments)
              ? it.socketedAugments
              : Array(it.sockets ?? 0).fill(null),
          };
        };
        return {
          ...current,
          ...p,
          item: normItem(p.item ?? null),
          clearedByUser: Boolean(p.clearedByUser),
          settings: {
            ...DEFAULT_SETTINGS,
            ...(p.settings ?? {}),
            langMode: normalizeLangMode(p.settings?.langMode),
          },
          history: history.map((it) => normItem(it)!),
          historyEntries: entries,
          activeOmens: Array.isArray(p.activeOmens) ? p.activeOmens : [],
          pinnedOmens: Array.isArray(p.pinnedOmens) ? p.pinnedOmens : [],
          checkpoints: Array.isArray(p.checkpoints) ? p.checkpoints : [],
        };
      },
    },
  ),
);
