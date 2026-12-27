import { create } from 'zustand';
import type { AffixSide, BenchTool, CurrencyKey } from '../lib/data/types';
import type { ImportVerificationReport } from '../lib/io/item-parser';

export interface ArchitectSlotTarget {
  side: AffixSide;
  index: number;
}

export type ModHighlightKind = 'new' | 'changed';

export interface UIState {
  heldTool: BenchTool | null;
  draggingTool: BenchTool | null;
  hoveredTool: BenchTool | null;
  isOverAltar: boolean;
  appearanceOpen: boolean;
  basePickerOpen: boolean;
  historyOpen: boolean;
  historyDrawerTab: 'history' | 'checkpoints';
  comparisonOpen: boolean;
  importExportOpen: boolean;
  importPrefillText: string;
  importUnresolvedLines: string[];
  importVerification: ImportVerificationReport | null;
  wellOfSoulsOpen: boolean;
  pendingTargetTool: BenchTool | null;
  architectSlot: ArchitectSlotTarget | null;
  applyFlashNonce: number;
  swUpdateReady: boolean;
  altHeld: boolean;
  modHighlights: Record<string, ModHighlightKind>;

  setHeldTool: (tool: BenchTool | null) => void;
  setDraggingTool: (tool: BenchTool | null) => void;
  setHoveredTool: (tool: BenchTool | null) => void;
  // Convenience orb setters (keep Phase 1 API intact)
  setHeldCurrency: (key: CurrencyKey | null) => void;
  setDraggingCurrency: (key: CurrencyKey | null) => void;
  setHoveredCurrency: (key: CurrencyKey | null) => void;

  setIsOverAltar: (over: boolean) => void;
  setAppearanceOpen: (open: boolean) => void;
  setBasePickerOpen: (open: boolean) => void;
  setHistoryOpen: (open: boolean, tab?: 'history' | 'checkpoints') => void;
  setHistoryDrawerTab: (tab: 'history' | 'checkpoints') => void;
  setComparisonOpen: (open: boolean) => void;
  setImportExportOpen: (
    open: boolean,
    prefill?: string,
    unresolved?: string[],
    verification?: ImportVerificationReport | null,
  ) => void;
  setWellOfSoulsOpen: (open: boolean) => void;
  setPendingTargetTool: (tool: BenchTool | null) => void;
  setArchitectSlot: (slot: ArchitectSlotTarget | null) => void;
  triggerApplyFlash: () => void;
  setSwUpdateReady: (ready: boolean) => void;
  setAltHeld: (held: boolean) => void;
  addModHighlights: (uids: string[], kind: ModHighlightKind) => void;
  pruneModHighlights: (validUids: Set<string>) => void;
  dismissModHighlight: (uid: string) => void;
  clearModHighlights: () => void;
}

export const useUI = create<UIState>((set) => ({
  heldTool: null,
  draggingTool: null,
  hoveredTool: null,
  isOverAltar: false,
  appearanceOpen: false,
  basePickerOpen: false,
  historyOpen: false,
  historyDrawerTab: 'history',
  comparisonOpen: false,
  importExportOpen: false,
  importPrefillText: '',
  importUnresolvedLines: [],
  importVerification: null,
  wellOfSoulsOpen: false,
  pendingTargetTool: null,
  architectSlot: null,
  applyFlashNonce: 0,
  swUpdateReady: false,
  altHeld: false,
  modHighlights: {},

  setHeldTool: (heldTool) => set({ heldTool }),
  setDraggingTool: (draggingTool) => set({ draggingTool }),
  setHoveredTool: (hoveredTool) => set({ hoveredTool }),
  setHeldCurrency: (key) => set({ heldTool: key ? { kind: 'orb', key } : null }),
  setDraggingCurrency: (key) => set({ draggingTool: key ? { kind: 'orb', key } : null }),
  setHoveredCurrency: (key) => set({ hoveredTool: key ? { kind: 'orb', key } : null }),

  setIsOverAltar: (isOverAltar) => set({ isOverAltar }),
  setAppearanceOpen: (appearanceOpen) => set({ appearanceOpen }),
  setBasePickerOpen: (basePickerOpen) => set({ basePickerOpen }),
  setHistoryOpen: (historyOpen, tab) =>
    set((s) => ({ historyOpen, historyDrawerTab: tab ?? s.historyDrawerTab })),
  setHistoryDrawerTab: (historyDrawerTab) => set({ historyDrawerTab }),
  setComparisonOpen: (comparisonOpen) => set({ comparisonOpen }),
  setImportExportOpen: (importExportOpen, prefill, unresolved, verification) =>
    set({
      importExportOpen,
      importPrefillText: prefill ?? '',
      importUnresolvedLines: unresolved ?? [],
      importVerification: verification ?? null,
    }),
  setWellOfSoulsOpen: (wellOfSoulsOpen) => set({ wellOfSoulsOpen }),
  setPendingTargetTool: (pendingTargetTool) => set({ pendingTargetTool }),
  setArchitectSlot: (architectSlot) => set({ architectSlot }),
  triggerApplyFlash: () => set((s) => ({ applyFlashNonce: s.applyFlashNonce + 1 })),
  setSwUpdateReady: (swUpdateReady) => set({ swUpdateReady }),
  setAltHeld: (altHeld) => set((s) => (s.altHeld === altHeld ? s : { altHeld })),

  addModHighlights: (uids, kind) =>
    set((s) => {
      if (uids.length === 0) return s;
      const next = { ...s.modHighlights };
      for (const uid of uids) next[uid] = kind;
      return { modHighlights: next };
    }),

  pruneModHighlights: (validUids) =>
    set((s) => {
      const keys = Object.keys(s.modHighlights);
      if (keys.length === 0) return s;
      let changed = false;
      const next: Record<string, ModHighlightKind> = {};
      for (const k of keys) {
        if (validUids.has(k)) next[k] = s.modHighlights[k];
        else changed = true;
      }
      return changed ? { modHighlights: next } : s;
    }),

  dismissModHighlight: (uid) =>
    set((s) => {
      if (!(uid in s.modHighlights)) return s;
      const next = { ...s.modHighlights };
      delete next[uid];
      return { modHighlights: next };
    }),

  clearModHighlights: () =>
    set((s) => (Object.keys(s.modHighlights).length > 0 ? { modHighlights: {} } : s)),
}));
