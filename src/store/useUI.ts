import { create } from 'zustand';
import type { TranslationKey } from '../i18n/locales/en';
import type {
  AdvisorTabId,
  CraftRoute,
  CraftRouteStep,
  RouteDeviationResult,
} from '../lib/craft-advisor';
import type { AffixSide, BenchTool, CurrencyKey, EssenceTier, Item } from '../lib/data/types';
import type { VaalHoverOutcome, VaalOutcomeId } from '../lib/preview/vaal-preview';
import type { FeedbackCategory } from '../lib/feedback';
import type { ImportVerificationReport } from '../lib/io/item-parser';
import {
  INITIAL_ADVISOR_TUTORIAL_STATE,
  readAdvisorTutorialSeen,
  reduceAdvisorTutorial,
  writeAdvisorTutorialSeen,
  type AdvisorTutorialEvent,
  type AdvisorTutorialState,
} from '../features/tutorial/advisorTutorialMachine';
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

export interface TrayJumpRequest {
  nonce: number;
  tab: AdvisorTabId;
  subTier?: EssenceTier;
  targetId: string;
}

export interface PracticePlanState {
  routeId: 'recommended' | 'budget' | 'endgame';
  routeTitleKey: TranslationKey;
  targetName: string;
  optimalIlvl: number;
  targetItem: Item;
  originalRoute: CraftRoute;
  steps: CraftRouteStep[];
  checkedIds: Record<string, boolean>;
  collapsed: boolean;
  attemptCount: number;
  practiceItemTemplate: Item;
  adapted: boolean;
  deviation: RouteDeviationResult | null;
}

export interface UIState {
  trayTab: TrayTabId;
  heldTool: BenchTool | null;
  draggingTool: BenchTool | null;
  hoveredTool: BenchTool | null;
  hoveredModUid: string | null;
  hoveredVaalOutcome: VaalHoverOutcome;
  vaalResultPulse: { outcome: VaalOutcomeId; nonce: number } | null;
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
  craftAdvisorOpen: boolean;
  craftAdvisorMode: 'target' | 'next';
  practicePlan: PracticePlanState | null;
  trayJumpRequest: TrayJumpRequest | null;
  wellOfSoulsOpen: boolean;
  pendingTargetTool: BenchTool | null;
  architectSlot: ArchitectSlotTarget | null;
  applyFlashNonce: number;
  swUpdateReady: boolean;
  altHeld: boolean;
  modHighlights: Record<string, ModHighlightKind>;
  tutorial: TutorialState;
  advisorTutorial: AdvisorTutorialState;
  pendingRestoreSnapshot: BenchTutorialSnapshot | null;

  setTrayTab: (tab: TrayTabId) => void;
  setHeldTool: (tool: BenchTool | null) => void;
  setDraggingTool: (tool: BenchTool | null) => void;
  setHoveredTool: (tool: BenchTool | null) => void;
  setHoveredModUid: (uid: string | null) => void;
  setHoveredVaalOutcome: (outcome: VaalHoverOutcome) => void;
  triggerVaalResultPulse: (outcome: VaalOutcomeId) => void;
  clearVaalResultPulse: () => void;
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
  setCraftAdvisorOpen: (open: boolean, mode?: 'target' | 'next') => void;
  startPracticePlan: (
    plan: Omit<PracticePlanState, 'checkedIds' | 'collapsed' | 'attemptCount' | 'adapted' | 'deviation'>,
  ) => void;
  togglePracticeStep: (stepId: string) => void;
  markPracticeStepsDone: (stepIds: string[]) => void;
  resetPracticeAttempt: () => void;
  setPracticeCollapsed: (collapsed: boolean) => void;
  setPracticeDeviation: (deviation: RouteDeviationResult | null) => void;
  applyAdaptedPracticeRoute: (steps: CraftRouteStep[], checkedIds: Record<string, boolean>) => void;
  clearPracticePlan: () => void;
  requestTrayJump: (req: Omit<TrayJumpRequest, 'nonce'>) => void;
  clearTrayJumpRequest: () => void;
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
  dispatchAdvisorTutorial: (event: AdvisorTutorialEvent) => void;
  consumePendingRestore: () => BenchTutorialSnapshot | null;
}

export const useUI = create<UIState>((set, get) => ({
  trayTab: 'orbs',
  heldTool: null,
  draggingTool: null,
  hoveredTool: null,
  hoveredModUid: null,
  hoveredVaalOutcome: null,
  vaalResultPulse: null,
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
  craftAdvisorOpen: false,
  craftAdvisorMode: 'target',
  practicePlan: null,
  trayJumpRequest: null,
  wellOfSoulsOpen: false,
  pendingTargetTool: null,
  architectSlot: null,
  applyFlashNonce: 0,
  swUpdateReady: false,
  altHeld: false,
  modHighlights: {},
  tutorial: { ...INITIAL_TUTORIAL_STATE },
  advisorTutorial: { ...INITIAL_ADVISOR_TUTORIAL_STATE },
  pendingRestoreSnapshot: null,

  setTrayTab: (trayTab) => set({ trayTab }),
  setHeldTool: (heldTool) =>
    set({
      heldTool,
      ...(heldTool ? {} : { hoveredModUid: null, hoveredVaalOutcome: null }),
    }),
  setDraggingTool: (draggingTool) =>
    set({
      draggingTool,
      ...(draggingTool ? {} : { hoveredModUid: null, hoveredVaalOutcome: null }),
    }),
  setHoveredTool: (hoveredTool) => set({ hoveredTool }),
  setHoveredModUid: (hoveredModUid) => set({ hoveredModUid }),
  setHoveredVaalOutcome: (hoveredVaalOutcome) => set({ hoveredVaalOutcome }),
  triggerVaalResultPulse: (outcome) =>
    set((s) => ({
      vaalResultPulse: { outcome, nonce: (s.vaalResultPulse?.nonce ?? 0) + 1 },
    })),
  clearVaalResultPulse: () => set({ vaalResultPulse: null }),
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
  setCraftAdvisorOpen: (craftAdvisorOpen, mode) => {
    set((s) => ({
      craftAdvisorOpen,
      craftAdvisorMode: mode ?? s.craftAdvisorMode,
    }));
    get().dispatchTutorial({
      type: craftAdvisorOpen ? 'ADVISOR_OPENED' : 'ADVISOR_CLOSED',
    });
    if (craftAdvisorOpen) {
      const mainTutorialActive = get().tutorial.phase !== 'idle';
      get().dispatchAdvisorTutorial({
        type: 'MODAL_OPENED',
        mainTutorialActive,
        alreadySeen: readAdvisorTutorialSeen(),
      });
    } else {
      get().dispatchAdvisorTutorial({ type: 'MODAL_CLOSED' });
    }
  },
  startPracticePlan: (plan) => {
    const initialChecked: Record<string, boolean> = {};
    // Step 1 is already satisfied because practicing loads the recommended starting base onto the altar
    if (plan.steps[0] && plan.steps[0].stepKind === 'base') {
      initialChecked[plan.steps[0].id] = true;
    }
    set({
      practicePlan: {
        ...plan,
        checkedIds: initialChecked,
        attemptCount: 1,
        adapted: false,
        deviation: null,
        collapsed: typeof window !== 'undefined' && window.innerWidth < 1620,
      },
      trayJumpRequest: null,
    });
  },
  togglePracticeStep: (stepId) =>
    set((s) => {
      if (!s.practicePlan) return s;
      const next = { ...s.practicePlan.checkedIds, [stepId]: !s.practicePlan.checkedIds[stepId] };
      return { practicePlan: { ...s.practicePlan, checkedIds: next } };
    }),
  markPracticeStepsDone: (stepIds) =>
    set((s) => {
      if (!s.practicePlan || stepIds.length === 0) return s;
      const next = { ...s.practicePlan.checkedIds };
      let changed = false;
      for (const id of stepIds) {
        if (!next[id]) {
          next[id] = true;
          changed = true;
        }
      }
      return changed ? { practicePlan: { ...s.practicePlan, checkedIds: next } } : s;
    }),
  resetPracticeAttempt: () =>
    set((s) => {
      if (!s.practicePlan) return s;
      const origSteps = s.practicePlan.originalRoute.steps;
      const keepStep1: Record<string, boolean> = {};
      if (origSteps[0]) {
        keepStep1[origSteps[0].id] = true;
      }
      return {
        practicePlan: {
          ...s.practicePlan,
          steps: origSteps,
          checkedIds: keepStep1,
          attemptCount: s.practicePlan.attemptCount + 1,
          adapted: false,
          deviation: null,
        },
        trayJumpRequest: null,
      };
    }),
  setPracticeCollapsed: (collapsed) =>
    set((s) => (s.practicePlan ? { practicePlan: { ...s.practicePlan, collapsed } } : s)),
  setPracticeDeviation: (deviation) =>
    set((s) => (s.practicePlan ? { practicePlan: { ...s.practicePlan, deviation } } : s)),
  applyAdaptedPracticeRoute: (steps, checkedIds) =>
    set((s) =>
      s.practicePlan
        ? {
            practicePlan: {
              ...s.practicePlan,
              steps,
              checkedIds,
              adapted: true,
              deviation: null,
            },
          }
        : s,
    ),
  clearPracticePlan: () => set({ practicePlan: null, trayJumpRequest: null }),
  requestTrayJump: (req) =>
    set({
      trayTab: req.tab,
      trayJumpRequest: { ...req, nonce: Date.now() + Math.random() },
    }),
  clearTrayJumpRequest: () => set({ trayJumpRequest: null }),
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
      ...(res.closeCraftAdvisor
        ? { craftAdvisorOpen: false, advisorTutorial: { ...INITIAL_ADVISOR_TUTORIAL_STATE } }
        : {}),
      ...(res.releaseHeldTool ? { heldTool: null, draggingTool: null, isOverAltar: false } : {}),
      ...(res.setComparisonMode ? { comparisonMode: res.setComparisonMode } : {}),
    }));
  },

  dispatchAdvisorTutorial: (event) => {
    const cur = get().advisorTutorial;
    const res = reduceAdvisorTutorial(cur, event);
    if (res.markSeen) writeAdvisorTutorialSeen();
    set({ advisorTutorial: res.state });
  },

  consumePendingRestore: () => {
    const snap = get().pendingRestoreSnapshot;
    if (snap) set({ pendingRestoreSnapshot: null });
    return snap;
  },
}));
