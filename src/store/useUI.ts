import { create } from 'zustand';
import type { AffixSide, BenchTool, CurrencyKey } from '../lib/data/types';
import type { FeedbackCategory } from '../lib/feedback';
import type { ImportVerificationReport } from '../lib/io/item-parser';
import {
  INITIAL_TUTORIAL_STATE,
  reduceTutorial,
  writeTutorialSeen,
  type TrayTabId,
  type TutorialEvent,
  type TutorialState,
} from '../features/tutorial/tutorialMachine';
import type { BenchTutorialSnapshot } from './useBench';

export interface ArchitectSlotTarget {
  side: AffixSide;
  index: number;
}

export type ModHighlightKind = 'new' | 'changed';

export interface FeedbackPrefill {
  category?: FeedbackCategory;
  itemText?: string;
  unresolvedLines?: string[];
  diagnosticReport?: string | null;
}

export interface UIState {
  trayTab: TrayTabId;
  heldTool: BenchTool | null;
  draggingTool: BenchTool | null;
  hoveredTool: BenchTool | null;
  isOverAltar: boolean;
  appearanceOpen: boolean;
  basePickerOpen: boolean;
  historyOpen: boolean;
  historyDrawerTab: 'history' | 'checkpoints';
  comparisonOpen: boolean;
  comparisonMode: 'side-by-side' | 'curtain';
  importExportOpen: boolean;
  importPrefillText: string;
  importUnresolvedLines: string[];
  importVerification: ImportVerificationReport | null;
  feedbackOpen: boolean;
  feedbackPrefill: FeedbackPrefill | null;
  wellOfSoulsOpen: boolean;
  pendingTargetTool: BenchTool | null;
  architectSlot: ArchitectSlotTarget | null;
  applyFlashNonce: number;
  swUpdateReady: boolean;
  altHeld: boolean;
  modHighlights: Record<string, ModHighlightKind>;
  tutorial: TutorialState;
  pendingRestoreSnapshot: BenchTutorialSnapshot | null;

  setTrayTab: (tab: TrayTabId) => void;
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
  setComparisonMode: (mode: 'side-by-side' | 'curtain') => void;
  setImportExportOpen: (
    open: boolean,
    prefill?: string,
    unresolved?: string[],
    verification?: ImportVerificationReport | null,
  ) => void;
  setFeedbackOpen: (open: boolean, prefill?: FeedbackPrefill | null) => void;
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

  // Interactive tutorial actions
  dispatchTutorial: (event: TutorialEvent) => void;
  consumePendingRestore: () => BenchTutorialSnapshot | null;
}

export const useUI = create<UIState>((set, get) => ({
  trayTab: 'orbs',
  heldTool: null,
  draggingTool: null,
  hoveredTool: null,
  isOverAltar: false,
  appearanceOpen: false,
  basePickerOpen: false,
  historyOpen: false,
  historyDrawerTab: 'history',
  comparisonOpen: false,
  comparisonMode: 'side-by-side',
  importExportOpen: false,
  importPrefillText: '',
  importUnresolvedLines: [],
  importVerification: null,
  feedbackOpen: false,
  feedbackPrefill: null,
  wellOfSoulsOpen: false,
  pendingTargetTool: null,
  architectSlot: null,
  applyFlashNonce: 0,
  swUpdateReady: false,
  altHeld: false,
  modHighlights: {},
  tutorial: { ...INITIAL_TUTORIAL_STATE },
  pendingRestoreSnapshot: null,

  setTrayTab: (trayTab) => set({ trayTab }),
  setHeldTool: (heldTool) => set({ heldTool }),
  setDraggingTool: (draggingTool) => set({ draggingTool }),
  setHoveredTool: (hoveredTool) => set({ hoveredTool }),
  setHeldCurrency: (key) => set({ heldTool: key ? { kind: 'orb', key } : null }),
  setDraggingCurrency: (key) => set({ draggingTool: key ? { kind: 'orb', key } : null }),
  setHoveredCurrency: (key) => set({ hoveredTool: key ? { kind: 'orb', key } : null }),

  setIsOverAltar: (isOverAltar) => set({ isOverAltar }),
  setAppearanceOpen: (appearanceOpen) => set({ appearanceOpen }),
  setBasePickerOpen: (basePickerOpen) => {
    set({ basePickerOpen });
    get().dispatchTutorial({
      type: basePickerOpen ? 'BASE_PICKER_OPENED' : 'BASE_PICKER_CLOSED',
    });
  },
  setHistoryOpen: (historyOpen, tab) =>
    set((s) => ({ historyOpen, historyDrawerTab: tab ?? s.historyDrawerTab })),
  setHistoryDrawerTab: (historyDrawerTab) => set({ historyDrawerTab }),
  setComparisonOpen: (comparisonOpen) => {
    set({ comparisonOpen });
    get().dispatchTutorial({
      type: comparisonOpen ? 'COMPARE_OPENED' : 'COMPARE_CLOSED',
    });
  },
  setComparisonMode: (comparisonMode) => {
    set({ comparisonMode });
    get().dispatchTutorial({ type: 'COMPARE_MODE_CHANGED', mode: comparisonMode });
  },
  setImportExportOpen: (importExportOpen, prefill, unresolved, verification) => {
    set({
      importExportOpen,
      importPrefillText: prefill ?? '',
      importUnresolvedLines: unresolved ?? [],
      importVerification: verification ?? null,
    });
    get().dispatchTutorial({
      type: importExportOpen ? 'IMPORT_OPENED' : 'IMPORT_CLOSED',
    });
  },
  setFeedbackOpen: (feedbackOpen, prefill) =>
    set({
      feedbackOpen,
      feedbackPrefill: feedbackOpen ? (prefill ?? null) : null,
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

  dispatchTutorial: (event) => {
    const cur = get().tutorial;
    const res = reduceTutorial(cur, event);
    if (res.markSeen) writeTutorialSeen();
    set((s) => ({
      tutorial: res.state,
      pendingRestoreSnapshot: res.restoreSnapshot ?? s.pendingRestoreSnapshot,
      ...(res.closeBasePicker ? { basePickerOpen: false } : {}),
      ...(res.closeComparison ? { comparisonOpen: false } : {}),
      ...(res.closeImport ? { importExportOpen: false } : {}),
      ...(res.releaseHeldTool ? { heldTool: null, draggingTool: null, isOverAltar: false } : {}),
      ...(res.setComparisonMode ? { comparisonMode: res.setComparisonMode } : {}),
    }));
  },

  consumePendingRestore: () => {
    const snap = get().pendingRestoreSnapshot;
    if (snap) set({ pendingRestoreSnapshot: null });
    return snap;
  },
}));
