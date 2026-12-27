import type { TranslationKey } from '../../i18n/locales/en';
import { translate } from '../../i18n/translate';
import type { BenchTool, LocalizedText, Rarity } from '../../lib/data/types';
import type { BenchTutorialSnapshot } from '../../store/useBench';

export const TUTORIAL_SEEN_KEY = 'poe2_bench_tutorial_seen';

export type TutorialPhase = 'idle' | 'welcome' | 'active' | 'skipped-callout';

export type TrayTabId = 'orbs' | 'omens' | 'essences' | 'sockets' | 'leagues';

export type TutorialStepId =
  | 'base-selector'
  | 'normal-to-magic'
  | 'magic-to-rare'
  | 'shift-exalted'
  | 'usable-only'
  | 'well-of-souls'
  | 'conquerors-bloodvial'
  | 'mod-pool-inspector'
  | 'simple-advanced'
  | 'before-after'
  | 'import-game'
  | 'craft-advisor'
  | 'montecarlo-appearance'
  | 'feedback-help';

export const TUTORIAL_STEPS: readonly TutorialStepId[] = [
  'base-selector',
  'normal-to-magic',
  'magic-to-rare',
  'shift-exalted',
  'usable-only',
  'well-of-souls',
  'conquerors-bloodvial',
  'mod-pool-inspector',
  'simple-advanced',
  'before-after',
  'import-game',
  'craft-advisor',
  'montecarlo-appearance',
  'feedback-help',
] as const;

export const TUTORIAL_TOTAL_STEPS = TUTORIAL_STEPS.length;

export type WellPoolTutorialStage = 'prompt' | 'viewing' | 'choose';
export type CompareTutorialSubStep = 'prompt' | 'side-by-side' | 'curtain';
export type AdvisorTutorialSubStep = 'prompt' | 'routes' | 'next-practice';

export interface TutorialModSnapshot {
  text: LocalizedText;
  statId: string | null;
  value: number | null;
  min: number | null;
  max: number | null;
}

export interface TutorialCowChange {
  oldMod: TutorialModSnapshot;
  newMod: TutorialModSnapshot;
  newModUid: string;
}

export type CowOutcomeBranch =
  | 'same-worse'
  | 'same-better'
  | 'diff-low'
  | 'diff-high'
  | 'diff-fixed';

export interface CowTutorialOutcome {
  branch: CowOutcomeBranch;
  jokeKey: TranslationKey;
  intro: string;
  joke: string;
  fullMessage: string;
}

export function classifyCowOutcome(
  oldMod: TutorialModSnapshot,
  newMod: TutorialModSnapshot,
): CowOutcomeBranch {
  if (
    oldMod.statId &&
    newMod.statId &&
    oldMod.statId === newMod.statId &&
    oldMod.value !== null &&
    newMod.value !== null
  ) {
    return newMod.value > oldMod.value ? 'same-better' : 'same-worse';
  }

  if (
    newMod.min !== null &&
    newMod.max !== null &&
    newMod.max > newMod.min &&
    newMod.value !== null
  ) {
    const ratio = (newMod.value - newMod.min) / (newMod.max - newMod.min);
    return ratio > 0.5 ? 'diff-high' : 'diff-low';
  }

  return 'diff-fixed';
}

const COW_JOKE_KEYS: Record<CowOutcomeBranch, TranslationKey> = {
  'same-worse': 'tutorial.step7b.joke.sameWorse',
  'same-better': 'tutorial.step7b.joke.sameBetter',
  'diff-low': 'tutorial.step7b.joke.diffLow',
  'diff-high': 'tutorial.step7b.joke.diffHigh',
  'diff-fixed': 'tutorial.step7b.joke.diffFixed',
};

/**
 * Pure, testable outcome narrator for Step 7B (Conquerors of Wraeclast / Bloodvial):
 * reports the exact before -> after stat change followed by a tailored humorous PoE comment.
 */
export function buildCowTutorialOutcomeMessage(
  oldMod: TutorialModSnapshot,
  newMod: TutorialModSnapshot,
  lang: 'en' | 'es',
): CowTutorialOutcome {
  const branch = classifyCowOutcome(oldMod, newMod);
  const jokeKey = COW_JOKE_KEYS[branch];
  const intro = translate(lang, 'tutorial.step7b.body', {
    oldStat: oldMod.text[lang],
    newStat: newMod.text[lang],
  });
  const joke = translate(lang, jokeKey);
  return {
    branch,
    jokeKey,
    intro,
    joke,
    fullMessage: `${intro}\n${joke}`,
  };
}

export interface TutorialState {
  phase: TutorialPhase;
  stepIndex: number;
  snapshot: BenchTutorialSnapshot | null;
  basePickerVisited: boolean;
  exaltedApplyCount: number;
  wellPoolStage: WellPoolTutorialStage;
  cowChange: TutorialCowChange | null;
  compareSubStep: CompareTutorialSubStep;
  importVisited: boolean;
  advisorSubStep: AdvisorTutorialSubStep;
}

export const INITIAL_TUTORIAL_STATE: TutorialState = {
  phase: 'idle',
  stepIndex: 0,
  snapshot: null,
  basePickerVisited: false,
  exaltedApplyCount: 0,
  wellPoolStage: 'prompt',
  cowChange: null,
  compareSubStep: 'prompt',
  importVisited: false,
  advisorSubStep: 'prompt',
};

export type TutorialEvent =
  | { type: 'OPEN_WELCOME' }
  | { type: 'START_TUTORIAL'; snapshot: BenchTutorialSnapshot }
  | { type: 'SKIP_TUTORIAL' }
  | { type: 'FINISH_TUTORIAL' }
  | { type: 'DISMISS_SKIP_CALLOUT' }
  | { type: 'NEXT_STEP' }
  | { type: 'BASE_PICKER_OPENED' }
  | { type: 'BASE_SELECTED' }
  | { type: 'BASE_PICKER_CLOSED' }
  | { type: 'ILVL_CHANGED' }
  | { type: 'TRANSMUTATION_APPLIED' }
  | { type: 'AUGMENTATION_APPLIED' }
  | { type: 'REGAL_APPLIED' }
  | { type: 'EXALTED_APPLIED'; totalExplicitCount: number }
  | { type: 'USABLE_ONLY_ENABLED' }
  | { type: 'WELL_POOL_OPENED' }
  | { type: 'WELL_POOL_CLOSED' }
  | { type: 'DESECRATED_REVEALED' }
  | { type: 'COW_APPLIED'; change: TutorialCowChange }
  | { type: 'POOL_INTERACTED' }
  | { type: 'VIEW_MODE_TOGGLED' }
  | { type: 'COMPARE_OPENED' }
  | { type: 'COMPARE_MODE_CHANGED'; mode: 'side-by-side' | 'curtain' }
  | { type: 'COMPARE_CLOSED' }
  | { type: 'IMPORT_OPENED' }
  | { type: 'IMPORT_CLOSED' }
  | { type: 'ADVISOR_OPENED' }
  | { type: 'ADVISOR_CLOSED' };

export interface TutorialTransition {
  state: TutorialState;
  restoreSnapshot: BenchTutorialSnapshot | null;
  markSeen: boolean;
  closeBasePicker?: boolean;
  closeComparison?: boolean;
  closeImport?: boolean;
  closeCraftAdvisor?: boolean;
  releaseHeldTool?: boolean;
  setComparisonMode?: 'side-by-side' | 'curtain';
}

function advanceStep(state: TutorialState): TutorialTransition {
  if (state.phase !== 'active') return { state, restoreSnapshot: null, markSeen: false };
  const nextIdx = state.stepIndex + 1;
  if (nextIdx >= TUTORIAL_TOTAL_STEPS) {
    return {
      state: { ...INITIAL_TUTORIAL_STATE, phase: 'idle' },
      restoreSnapshot: state.snapshot,
      markSeen: true,
    };
  }
  return {
    state: {
      ...state,
      stepIndex: nextIdx,
      basePickerVisited: false,
      exaltedApplyCount: 0,
      wellPoolStage: 'prompt',
      cowChange: null,
      compareSubStep: 'prompt',
      importVisited: false,
      advisorSubStep: 'prompt',
    },
    restoreSnapshot: null,
    markSeen: false,
  };
}

function advanceFrom(state: TutorialState, expectedStep: TutorialStepId): TutorialTransition {
  if (state.phase !== 'active' || TUTORIAL_STEPS[state.stepIndex] !== expectedStep) {
    return { state, restoreSnapshot: null, markSeen: false };
  }
  return advanceStep(state);
}

export function reduceTutorial(state: TutorialState, event: TutorialEvent): TutorialTransition {
  const curId = state.phase === 'active' ? TUTORIAL_STEPS[state.stepIndex] : null;

  switch (event.type) {
    case 'OPEN_WELCOME':
      return {
        state: { ...INITIAL_TUTORIAL_STATE, phase: 'welcome', snapshot: state.snapshot },
        restoreSnapshot: null,
        markSeen: false,
      };

    case 'START_TUTORIAL':
      return {
        state: {
          ...INITIAL_TUTORIAL_STATE,
          phase: 'active',
          stepIndex: 0,
          snapshot: event.snapshot,
        },
        restoreSnapshot: null,
        markSeen: false,
      };

    case 'SKIP_TUTORIAL':
      return {
        state: {
          ...INITIAL_TUTORIAL_STATE,
          phase: 'skipped-callout',
        },
        restoreSnapshot: state.snapshot,
        markSeen: true,
        closeBasePicker: true,
        closeComparison: true,
        closeImport: true,
        closeCraftAdvisor: true,
        releaseHeldTool: true,
      };

    case 'FINISH_TUTORIAL':
      return {
        state: { ...INITIAL_TUTORIAL_STATE, phase: 'idle' },
        restoreSnapshot: state.snapshot,
        markSeen: true,
        closeBasePicker: true,
        closeComparison: true,
        closeImport: true,
        closeCraftAdvisor: true,
        releaseHeldTool: true,
      };

    case 'DISMISS_SKIP_CALLOUT':
      if (state.phase !== 'skipped-callout') {
        return { state, restoreSnapshot: null, markSeen: false };
      }
      return {
        state: { ...INITIAL_TUTORIAL_STATE, phase: 'idle' },
        restoreSnapshot: null,
        markSeen: false,
      };

    case 'NEXT_STEP': {
      if (state.phase !== 'active' || !curId) {
        return { state, restoreSnapshot: null, markSeen: false };
      }

      // Step 1 (BaseSelector): Next closes BasePicker if open and advances to Step 2
      if (curId === 'base-selector') {
        const res = advanceStep(state);
        return { ...res, closeBasePicker: true };
      }

      // Step 4 (Shift+Click Exalted): Next releases Exalted cleanly
      if (curId === 'shift-exalted') {
        const res = advanceStep(state);
        return { ...res, releaseHeldTool: true };
      }

      // Step 6 (Well of Souls): Next during 6B (prompt/viewing full pool) moves cleanly to 6C (choose 1 of 3)
      if (curId === 'well-of-souls' && state.wellPoolStage !== 'choose') {
        return {
          state: { ...state, wellPoolStage: 'choose' },
          restoreSnapshot: null,
          markSeen: false,
        };
      }

      // Step 7 (Bloodvial): Next during 7B (explanation) advances to Step 8
      if (curId === 'conquerors-bloodvial') {
        const res = advanceStep(state);
        return { ...res, releaseHeldTool: true };
      }

      // Step 10 (Before vs After): 10B (side-by-side) -> 10C (curtain); 10C -> Step 11 (closing modal)
      if (curId === 'before-after') {
        if (state.compareSubStep === 'side-by-side') {
          return {
            state: { ...state, compareSubStep: 'curtain' },
            restoreSnapshot: null,
            markSeen: false,
            setComparisonMode: 'curtain',
          };
        }
        if (state.compareSubStep === 'curtain') {
          const res = advanceStep(state);
          return { ...res, closeComparison: true };
        }
        return advanceStep(state);
      }

      if (curId === 'import-game') {
        const res = advanceStep(state);
        return { ...res, closeImport: true };
      }

      // Step 12 (Craft Advisor):
      // - Sub-step A ('prompt'): Next skips cleanly to Monte Carlo & Appearance
      // - Sub-step B ('routes'): Next moves to Sub-step C ('next-practice') keeping modal open
      // - Sub-step C ('next-practice'): Next closes CraftAdvisorModal cleanly and advances
      if (curId === 'craft-advisor') {
        if (state.advisorSubStep === 'routes') {
          return {
            state: { ...state, advisorSubStep: 'next-practice' },
            restoreSnapshot: null,
            markSeen: false,
          };
        }
        if (state.advisorSubStep === 'next-practice') {
          const res = advanceStep(state);
          return { ...res, closeCraftAdvisor: true };
        }
        return advanceStep(state);
      }

      return advanceStep(state);
    }

    case 'BASE_PICKER_OPENED':
      if (curId === 'base-selector') {
        return {
          state: { ...state, basePickerVisited: true },
          restoreSnapshot: null,
          markSeen: false,
        };
      }
      return { state, restoreSnapshot: null, markSeen: false };

    case 'BASE_SELECTED':
      if (curId === 'base-selector') {
        const res = advanceStep(state);
        return { ...res, closeBasePicker: true };
      }
      return { state, restoreSnapshot: null, markSeen: false };

    case 'BASE_PICKER_CLOSED':
      if (curId === 'base-selector' && state.basePickerVisited) {
        return advanceStep(state);
      }
      return { state, restoreSnapshot: null, markSeen: false };

    case 'ILVL_CHANGED':
      // Never auto-skip Step 1 when dragging the new ILVL slider so user can still explore BaseSelector
      return { state, restoreSnapshot: null, markSeen: false };

    case 'TRANSMUTATION_APPLIED':
      // Step 2A -> stays in Step 2 (sub-step 2B will now target Orb of Augmentation)
      return { state, restoreSnapshot: null, markSeen: false };

    case 'AUGMENTATION_APPLIED':
      if (curId === 'normal-to-magic') {
        const res = advanceStep(state);
        return { ...res, releaseHeldTool: true };
      }
      return { state, restoreSnapshot: null, markSeen: false };

    case 'REGAL_APPLIED':
      if (curId === 'magic-to-rare') {
        const res = advanceStep(state);
        return { ...res, releaseHeldTool: true };
      }
      return { state, restoreSnapshot: null, markSeen: false };

    case 'EXALTED_APPLIED': {
      if (curId !== 'shift-exalted') {
        return { state, restoreSnapshot: null, markSeen: false };
      }
      const nextCount = state.exaltedApplyCount + 1;
      // Leave at least 1 open slot for Well of Souls: advance after 2nd Exalted or when reaching 5 mods
      if (nextCount >= 2 || event.totalExplicitCount >= 5) {
        const res = advanceStep(state);
        return { ...res, releaseHeldTool: true };
      }
      return {
        state: { ...state, exaltedApplyCount: nextCount },
        restoreSnapshot: null,
        markSeen: false,
      };
    }

    case 'USABLE_ONLY_ENABLED':
      return advanceFrom(state, 'usable-only');

    case 'WELL_POOL_OPENED':
      if (curId === 'well-of-souls' && state.wellPoolStage === 'prompt') {
        return {
          state: { ...state, wellPoolStage: 'viewing' },
          restoreSnapshot: null,
          markSeen: false,
        };
      }
      return { state, restoreSnapshot: null, markSeen: false };

    case 'WELL_POOL_CLOSED':
      if (curId === 'well-of-souls' && state.wellPoolStage === 'viewing') {
        return {
          state: { ...state, wellPoolStage: 'choose' },
          restoreSnapshot: null,
          markSeen: false,
        };
      }
      return { state, restoreSnapshot: null, markSeen: false };

    case 'DESECRATED_REVEALED':
      return advanceFrom(state, 'well-of-souls');

    case 'COW_APPLIED':
      if (curId === 'conquerors-bloodvial') {
        // Stay on Step 7 in sub-step 7B so user reads the dynamic old -> new stat explanation
        return {
          state: { ...state, cowChange: event.change },
          restoreSnapshot: null,
          markSeen: false,
          releaseHeldTool: true,
        };
      }
      return { state, restoreSnapshot: null, markSeen: false };

    case 'POOL_INTERACTED':
      // Intentionally NEVER auto-advance in Step 8 (ModPoolInspector): user explores tags freely and clicks Next
      return { state, restoreSnapshot: null, markSeen: false };

    case 'VIEW_MODE_TOGGLED':
      // Intentionally NEVER auto-advance in Step 9 (Simple / Advanced): user explores freely and clicks Next
      return { state, restoreSnapshot: null, markSeen: false };

    case 'COMPARE_OPENED':
      if (curId === 'before-after') {
        return {
          state: { ...state, compareSubStep: 'side-by-side' },
          restoreSnapshot: null,
          markSeen: false,
          setComparisonMode: 'side-by-side',
        };
      }
      return { state, restoreSnapshot: null, markSeen: false };

    case 'COMPARE_MODE_CHANGED':
      if (curId === 'before-after' && state.compareSubStep !== 'prompt') {
        return {
          state: { ...state, compareSubStep: event.mode },
          restoreSnapshot: null,
          markSeen: false,
        };
      }
      return { state, restoreSnapshot: null, markSeen: false };

    case 'COMPARE_CLOSED':
      if (curId === 'before-after' && state.compareSubStep !== 'prompt') {
        return advanceStep(state);
      }
      return { state, restoreSnapshot: null, markSeen: false };

    case 'IMPORT_OPENED':
      if (curId === 'import-game') {
        return {
          state: { ...state, importVisited: true },
          restoreSnapshot: null,
          markSeen: false,
        };
      }
      return { state, restoreSnapshot: null, markSeen: false };

    case 'IMPORT_CLOSED':
      if (curId === 'import-game' && state.importVisited) {
        return advanceStep(state);
      }
      return { state, restoreSnapshot: null, markSeen: false };

    case 'ADVISOR_OPENED':
      if (curId === 'craft-advisor' && state.advisorSubStep === 'prompt') {
        return {
          state: { ...state, advisorSubStep: 'routes' },
          restoreSnapshot: null,
          markSeen: false,
        };
      }
      return { state, restoreSnapshot: null, markSeen: false };

    case 'ADVISOR_CLOSED':
      // Safe recovery if user closes CraftAdvisorModal via Esc or × during Sub-step B or C:
      // return cleanly to Sub-step A pointing at the Craft Advisor button (never orphaned/stuck).
      if (curId === 'craft-advisor' && state.advisorSubStep !== 'prompt') {
        return {
          state: { ...state, advisorSubStep: 'prompt' },
          restoreSnapshot: null,
          markSeen: false,
        };
      }
      return { state, restoreSnapshot: null, markSeen: false };
  }
}

export type ArrowSide = 'left' | 'right' | 'top' | 'bottom';

export interface TutorialTargetSpec {
  id: string;
  /** Whether to render a bouncing golden arrow pointing to this target (default: false) */
  arrow?: boolean;
  /** Whether to render a pulsing golden border ring around this target (default: true) */
  ring?: boolean;
  /** Extra padding around target bounding box in px (default: 6) */
  pad?: number;
  /** Preferred side for the arrow when arrow is true */
  preferredSide?: ArrowSide;
}

export interface TutorialLiveContext {
  trayTab: TrayTabId;
  heldTool: BenchTool | null;
  heldLeagueAction?: 'desecrate' | 'forgemark' | 'upgrade_tier' | 'bloodvial' | null;
  itemRarity: Rarity | null;
  itemExplicitCount: number;
  basePickerOpen: boolean;
  wellOfSoulsOpen: boolean;
  targetPickerOpen: boolean;
  comparisonOpen: boolean;
  importExportOpen: boolean;
  craftAdvisorOpen: boolean;
  appearanceOpen: boolean;
  lang: 'en' | 'es';
}

export interface TutorialStepCue {
  stepNumber: number;
  totalSteps: number;
  stepId: TutorialStepId;
  subStep?: string;
  targets: TutorialTargetSpec[];
  titleKey: TranslationKey;
  bodyKey: TranslationKey;
  bodyParams?: Record<string, string | number>;
  jokeKey?: TranslationKey;
  showNextBtn: boolean;
  isFinalStep: boolean;
  pausedForModal: boolean;
}

export function resolveTutorialStepCue(
  state: TutorialState,
  ctx: TutorialLiveContext,
): TutorialStepCue | null {
  if (state.phase !== 'active') return null;
  const stepId = TUTORIAL_STEPS[state.stepIndex];
  const stepNumber = state.stepIndex + 1;
  const base = {
    stepNumber,
    totalSteps: TUTORIAL_TOTAL_STEPS,
    stepId,
    isFinalStep: stepNumber === TUTORIAL_TOTAL_STEPS,
    pausedForModal: false,
  };

  switch (stepId) {
    case 'base-selector': {
      if (ctx.basePickerOpen) {
        return {
          ...base,
          subStep: '1B',
          targets: [
            { id: 'base-picker-modal', arrow: false, ring: false, pad: 4 },
            { id: 'base-picker-filters', arrow: true, ring: true, pad: 6, preferredSide: 'right' },
          ],
          titleKey: 'tutorial.step1b.title',
          bodyKey: 'tutorial.step1b.body',
          showNextBtn: true,
        };
      }
      return {
        ...base,
        subStep: '1A',
        targets: [{ id: 'base-ilvl', arrow: true, ring: true, pad: 6, preferredSide: 'bottom' }],
        titleKey: 'tutorial.step1a.title',
        bodyKey: 'tutorial.step1a.body',
        showNextBtn: true,
      };
    }

    case 'normal-to-magic': {
      const isMagic = ctx.itemRarity === 'magic';
      const isAlreadyRare = ctx.itemRarity === 'rare';
      if (isAlreadyRare) {
        return {
          ...base,
          subStep: '2B',
          targets: [{ id: 'item-card', arrow: true, ring: true }],
          titleKey: 'tutorial.step2.title',
          bodyKey: 'tutorial.step2b.apply',
          showNextBtn: true,
        };
      }
      if (!isMagic) {
        // 2A: Normal -> Magic with Orb of Transmutation
        if (ctx.heldTool?.kind === 'orb' && ctx.heldTool.key === 'transmutation') {
          return {
            ...base,
            subStep: '2A-apply',
            targets: [{ id: 'item-card', arrow: true, ring: true }],
            titleKey: 'tutorial.step2.title',
            bodyKey: 'tutorial.step2a.apply',
            showNextBtn: false,
          };
        }
        if (ctx.trayTab !== 'orbs') {
          return {
            ...base,
            subStep: '2A-tab',
            targets: [{ id: 'tray-tab-orbs', arrow: true, ring: true }],
            titleKey: 'tutorial.step2.title',
            bodyKey: 'tutorial.step2.switchTab',
            showNextBtn: false,
          };
        }
        return {
          ...base,
          subStep: '2A-pick',
          targets: [{ id: 'orb-transmutation', arrow: true, ring: true }],
          titleKey: 'tutorial.step2.title',
          bodyKey: 'tutorial.step2a.pick',
          showNextBtn: false,
        };
      }

      // 2B: Magic (1 mod) -> Magic (2 mods) with Orb of Augmentation
      if (ctx.heldTool?.kind === 'orb' && ctx.heldTool.key === 'augmentation') {
        return {
          ...base,
          subStep: '2B-apply',
          targets: [{ id: 'item-card', arrow: true, ring: true }],
          titleKey: 'tutorial.step2.title',
          bodyKey: 'tutorial.step2b.apply',
          showNextBtn: false,
        };
      }
      if (ctx.trayTab !== 'orbs') {
        return {
          ...base,
          subStep: '2B-tab',
          targets: [{ id: 'tray-tab-orbs', arrow: true, ring: true }],
          titleKey: 'tutorial.step2.title',
          bodyKey: 'tutorial.step2.switchTab',
          showNextBtn: false,
        };
      }
      return {
        ...base,
        subStep: '2B-pick',
        targets: [{ id: 'orb-augmentation', arrow: true, ring: true }],
        titleKey: 'tutorial.step2.title',
        bodyKey: 'tutorial.step2b.pick',
        showNextBtn: false,
      };
    }

    case 'magic-to-rare': {
      if (ctx.heldTool?.kind === 'orb' && ctx.heldTool.key === 'regal') {
        return {
          ...base,
          subStep: '3-apply',
          targets: [{ id: 'item-card', arrow: true, ring: true }],
          titleKey: 'tutorial.step3.title',
          bodyKey: 'tutorial.step3.apply',
          showNextBtn: false,
        };
      }
      if (ctx.trayTab !== 'orbs') {
        return {
          ...base,
          subStep: '3-tab',
          targets: [{ id: 'tray-tab-orbs', arrow: true, ring: true }],
          titleKey: 'tutorial.step3.title',
          bodyKey: 'tutorial.step2.switchTab',
          showNextBtn: false,
        };
      }
      return {
        ...base,
        subStep: '3-pick',
        targets: [{ id: 'orb-regal', arrow: true, ring: true }],
        titleKey: 'tutorial.step3.title',
        bodyKey: 'tutorial.step3.pick',
        showNextBtn: ctx.itemRarity === 'rare',
      };
    }

    case 'shift-exalted': {
      if (ctx.heldTool?.kind === 'orb' && ctx.heldTool.key === 'exalted') {
        return {
          ...base,
          subStep: '4-apply',
          targets: [{ id: 'item-card', arrow: true, ring: true }],
          titleKey: 'tutorial.step4.title',
          bodyKey: 'tutorial.step4.apply',
          showNextBtn: true,
        };
      }
      if (ctx.trayTab !== 'orbs') {
        return {
          ...base,
          subStep: '4-tab',
          targets: [{ id: 'tray-tab-orbs', arrow: true, ring: true }],
          titleKey: 'tutorial.step4.title',
          bodyKey: 'tutorial.step2.switchTab',
          showNextBtn: true,
        };
      }
      return {
        ...base,
        subStep: '4-pick',
        targets: [{ id: 'orb-exalted', arrow: true, ring: true }],
        titleKey: 'tutorial.step4.title',
        bodyKey: 'tutorial.step4.pick',
        showNextBtn: true,
      };
    }

    case 'usable-only':
      return {
        ...base,
        targets: [{ id: 'usable-only', arrow: true, ring: true }],
        titleKey: 'tutorial.step5.title',
        bodyKey: 'tutorial.step5.body',
        showNextBtn: true,
      };

    case 'well-of-souls': {
      if (ctx.wellOfSoulsOpen) {
        if (state.wellPoolStage === 'prompt') {
          return {
            ...base,
            subStep: '6B-prompt',
            targets: [
              { id: 'well-modal', arrow: false, ring: false, pad: 4 },
              { id: 'well-full-pool', arrow: true, ring: true, pad: 6, preferredSide: 'top' },
            ],
            titleKey: 'tutorial.step6b.title',
            bodyKey: 'tutorial.step6b.prompt',
            showNextBtn: true,
          };
        }
        if (state.wellPoolStage === 'viewing') {
          return {
            ...base,
            subStep: '6B-viewing',
            targets: [
              { id: 'well-modal', arrow: false, ring: false, pad: 4 },
              { id: 'well-full-pool-panel', arrow: false, ring: true, pad: 4 },
            ],
            titleKey: 'tutorial.step6b.title',
            bodyKey: 'tutorial.step6b.viewing',
            showNextBtn: true,
          };
        }
        return {
          ...base,
          subStep: '6C-choose',
          targets: [
            { id: 'well-modal', arrow: false, ring: false, pad: 4 },
            { id: 'well-options', arrow: true, ring: true, pad: 6, preferredSide: 'top' },
          ],
          titleKey: 'tutorial.step6c.title',
          bodyKey: 'tutorial.step6c.body',
          showNextBtn: false,
        };
      }

      if (ctx.heldTool?.kind === 'league' && ctx.heldLeagueAction === 'desecrate') {
        return {
          ...base,
          subStep: '6A-apply',
          targets: [{ id: 'item-card', arrow: true, ring: true }],
          titleKey: 'tutorial.step6a.title',
          bodyKey: 'tutorial.step6a.applyBone',
          showNextBtn: false,
        };
      }
      if (ctx.trayTab !== 'leagues') {
        return {
          ...base,
          subStep: '6A-tab',
          targets: [{ id: 'tray-tab-leagues', arrow: true, ring: true }],
          titleKey: 'tutorial.step6a.title',
          bodyKey: 'tutorial.step6a.tab',
          showNextBtn: false,
        };
      }
      return {
        ...base,
        subStep: '6A-pick',
        targets: [{ id: 'tutorial-abyssal-bone', arrow: true, ring: true }],
        titleKey: 'tutorial.step6a.title',
        bodyKey: 'tutorial.step6a.pickBone',
        showNextBtn: true,
      };
    }

    case 'conquerors-bloodvial': {
      if (state.cowChange) {
        const outcome = buildCowTutorialOutcomeMessage(
          state.cowChange.oldMod,
          state.cowChange.newMod,
          ctx.lang,
        );
        return {
          ...base,
          subStep: '7B-explain',
          targets: [
            { id: 'item-card', arrow: false, ring: false, pad: 6 },
            { id: 'cow-new-mod-row', arrow: true, ring: true, pad: 4, preferredSide: 'right' },
          ],
          titleKey: 'tutorial.step7b.title',
          bodyKey: 'tutorial.step7b.body',
          bodyParams: {
            oldStat: state.cowChange.oldMod.text[ctx.lang],
            newStat: state.cowChange.newMod.text[ctx.lang],
          },
          jokeKey: outcome.jokeKey,
          showNextBtn: true,
        };
      }

      if (ctx.targetPickerOpen) {
        return {
          ...base,
          subStep: '7A-target',
          targets: [
            { id: 'target-modal', arrow: false, ring: false, pad: 4 },
            { id: 'target-mod-list', arrow: true, ring: true, pad: 6 },
          ],
          titleKey: 'tutorial.step7a.title',
          bodyKey: 'tutorial.step7a.chooseTarget',
          showNextBtn: false,
        };
      }

      if (
        ctx.heldTool?.kind === 'league' &&
        ctx.heldLeagueAction &&
        ctx.heldLeagueAction !== 'desecrate'
      ) {
        return {
          ...base,
          subStep: '7A-apply',
          targets: [
            { id: 'altar-banners', arrow: false, ring: true, pad: 6 },
            { id: 'item-card', arrow: true, ring: true, pad: 6, preferredSide: 'right' },
          ],
          titleKey: 'tutorial.step7a.title',
          bodyKey: 'tutorial.step7a.applyItem',
          showNextBtn: false,
        };
      }

      if (ctx.trayTab !== 'leagues') {
        return {
          ...base,
          subStep: '7A-tab',
          targets: [{ id: 'tray-tab-leagues', arrow: true, ring: true }],
          titleKey: 'tutorial.step7a.title',
          bodyKey: 'tutorial.step7a.tab',
          showNextBtn: false,
        };
      }

      return {
        ...base,
        subStep: '7A-pick',
        targets: [{ id: 'tutorial-cow-item', arrow: true, ring: true }],
        titleKey: 'tutorial.step7a.title',
        bodyKey: 'tutorial.step7a.pickItem',
        showNextBtn: true,
      };
    }

    case 'mod-pool-inspector':
      return {
        ...base,
        targets: [{ id: 'pool-inspector', arrow: true, ring: true, preferredSide: 'left' }],
        titleKey: 'tutorial.step8.title',
        bodyKey: 'tutorial.step8.body',
        showNextBtn: true,
      };

    case 'simple-advanced':
      return {
        ...base,
        targets: [
          { id: 'item-card', arrow: false, ring: false, pad: 6 },
          { id: 'view-mode-toggle', arrow: true, ring: true, pad: 6, preferredSide: 'bottom' },
        ],
        titleKey: 'tutorial.step9.title',
        bodyKey: 'tutorial.step9.body',
        showNextBtn: true,
      };

    case 'before-after': {
      if (ctx.comparisonOpen) {
        if (state.compareSubStep === 'curtain') {
          return {
            ...base,
            subStep: '10C-curtain',
            targets: [
              { id: 'compare-modal', arrow: false, ring: false, pad: 4 },
              { id: 'compare-mode-curtain', arrow: true, ring: true, pad: 5, preferredSide: 'top' },
              { id: 'compare-curtain-controls', arrow: false, ring: true, pad: 5 },
            ],
            titleKey: 'tutorial.step10c.title',
            bodyKey: 'tutorial.step10c.body',
            showNextBtn: true,
          };
        }
        return {
          ...base,
          subStep: '10B-sbs',
          targets: [
            { id: 'compare-modal', arrow: false, ring: false, pad: 4 },
            { id: 'compare-mode-sbs', arrow: true, ring: true, pad: 5, preferredSide: 'top' },
          ],
          titleKey: 'tutorial.step10b.title',
          bodyKey: 'tutorial.step10b.body',
          showNextBtn: true,
        };
      }
      return {
        ...base,
        subStep: '10A-open',
        targets: [{ id: 'compare-trigger', arrow: true, ring: true, pad: 6, preferredSide: 'bottom' }],
        titleKey: 'tutorial.step10a.title',
        bodyKey: 'tutorial.step10a.body',
        showNextBtn: true,
      };
    }

    case 'import-game':
      return {
        ...base,
        targets: [{ id: 'topbar-import', arrow: true, ring: true, pad: 6, preferredSide: 'bottom' }],
        titleKey: 'tutorial.step11.title',
        bodyKey: 'tutorial.step11.body',
        showNextBtn: true,
        pausedForModal: ctx.importExportOpen,
      };

    case 'craft-advisor': {
      if (ctx.craftAdvisorOpen && state.advisorSubStep === 'routes') {
        return {
          ...base,
          subStep: 'advisor-B',
          targets: [
            { id: 'advisor-modal', arrow: false, ring: false, pad: 4 },
            { id: 'advisor-prices-bar', arrow: true, ring: true, pad: 5, preferredSide: 'left' },
            { id: 'advisor-route-panel', arrow: true, ring: true, pad: 5, preferredSide: 'left' },
          ],
          titleKey: 'tutorial.stepAdvisorB.title',
          bodyKey: 'tutorial.stepAdvisorB.body',
          showNextBtn: true,
        };
      }
      if (ctx.craftAdvisorOpen && state.advisorSubStep === 'next-practice') {
        return {
          ...base,
          subStep: 'advisor-C',
          targets: [
            { id: 'advisor-modal', arrow: false, ring: false, pad: 4 },
            { id: 'advisor-tab-next', arrow: true, ring: true, pad: 5, preferredSide: 'right' },
            { id: 'advisor-practice-btn', arrow: true, ring: true, pad: 5, preferredSide: 'right' },
          ],
          titleKey: 'tutorial.stepAdvisorC.title',
          bodyKey: 'tutorial.stepAdvisorC.body',
          showNextBtn: true,
        };
      }
      return {
        ...base,
        subStep: 'advisor-A',
        targets: [
          { id: 'item-card', arrow: false, ring: false, pad: 6 },
          { id: 'craft-advisor-trigger', arrow: true, ring: true, pad: 6, preferredSide: 'bottom' },
        ],
        titleKey: 'tutorial.stepAdvisorA.title',
        bodyKey: 'tutorial.stepAdvisorA.body',
        showNextBtn: true,
      };
    }

    case 'montecarlo-appearance':
      return {
        ...base,
        targets: [
          { id: 'monte-carlo', arrow: true, ring: true, pad: 6, preferredSide: 'left' },
          { id: 'topbar-appearance', arrow: true, ring: true, pad: 6, preferredSide: 'bottom' },
        ],
        titleKey: 'tutorial.step12.title',
        bodyKey: 'tutorial.step12.body',
        showNextBtn: true,
        pausedForModal: ctx.appearanceOpen,
      };

    case 'feedback-help':
      return {
        ...base,
        targets: [
          { id: 'topbar-feedback', arrow: true, ring: true, pad: 6, preferredSide: 'bottom' },
          { id: 'topbar-help', arrow: true, ring: true, pad: 6, preferredSide: 'bottom' },
        ],
        titleKey: 'tutorial.step13.title',
        bodyKey: 'tutorial.step13.body',
        showNextBtn: false,
      };
  }
}

export interface TutorialRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ArrowPlacement {
  side: ArrowSide;
  x: number;
  y: number;
}

export interface ArrowAndCardLayout {
  side: ArrowSide;
  arrowX: number;
  arrowY: number;
  cardX: number;
  cardY: number;
}

export function computeArrowPlacement(
  target: TutorialRect,
  viewportW: number,
  viewportH: number,
  preferredSide?: ArrowSide,
): ArrowPlacement {
  const arrowGap = 12;
  const arrowSize = 36;
  const rightSpace = viewportW - (target.left + target.width);
  const leftSpace = target.left;
  const bottomSpace = viewportH - (target.top + target.height);
  const topSpace = target.top;

  const fitsSide = (s: ArrowSide): boolean => {
    if (s === 'right') return rightSpace >= arrowSize + 20;
    if (s === 'left') return leftSpace >= arrowSize + 20;
    if (s === 'bottom') return bottomSpace >= arrowSize + 20;
    return topSpace >= arrowSize + 20;
  };

  let side: ArrowSide;
  if (preferredSide && fitsSide(preferredSide)) {
    side = preferredSide;
  } else if (target.top < 84 && bottomSpace >= arrowSize + 24) {
    side = 'bottom';
  } else {
    const candidates: Array<{ side: ArrowSide; space: number }> = [
      { side: 'right', space: rightSpace },
      { side: 'left', space: leftSpace },
      { side: 'bottom', space: bottomSpace },
      { side: 'top', space: topSpace },
    ];
    candidates.sort((a, b) => b.space - a.space);
    side = candidates[0].side;
  }

  const cx = target.left + target.width / 2;
  const cy = target.top + target.height / 2;

  let x = cx - arrowSize / 2;
  let y = cy - arrowSize / 2;
  if (side === 'right') {
    x = target.left + target.width + arrowGap;
    y = cy - arrowSize / 2;
  } else if (side === 'left') {
    x = target.left - arrowGap - arrowSize;
    y = cy - arrowSize / 2;
  } else if (side === 'bottom') {
    x = cx - arrowSize / 2;
    y = target.top + target.height + arrowGap;
  } else {
    x = cx - arrowSize / 2;
    y = target.top - arrowGap - arrowSize;
  }

  return {
    side,
    x: Math.max(8, Math.min(viewportW - arrowSize - 8, x)),
    y: Math.max(8, Math.min(viewportH - arrowSize - 8, y)),
  };
}

function rectOverlapArea(a: TutorialRect, b: TutorialRect): number {
  const xOverlap = Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left));
  const yOverlap = Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top));
  return xOverlap * yOverlap;
}

/**
 * Picks a clean, viewport-clamped card position that avoids overlapping any spotlighted target.
 */
export function computeCardPlacementForTargets(
  targets: TutorialRect[],
  viewportW: number,
  viewportH: number,
  cardW = 356,
  cardH = 176,
): { x: number; y: number } {
  const pad = 16;
  const primary = targets[0];
  if (!primary) {
    return {
      x: Math.max(pad, Math.round((viewportW - cardW) / 2)),
      y: Math.max(88, Math.round(viewportH * 0.14)),
    };
  }

  const clamp = (x: number, y: number): TutorialRect => ({
    left: Math.max(pad, Math.min(viewportW - cardW - pad, x)),
    top: Math.max(pad, Math.min(viewportH - cardH - pad, y)),
    width: cardW,
    height: cardH,
  });

  const anchor = targets[targets.length - 1] ?? primary;
  const cx = anchor.left + anchor.width / 2;
  const cy = anchor.top + anchor.height / 2;

  const candidates: TutorialRect[] = [
    clamp(anchor.left + anchor.width + 62, cy - cardH / 2),
    clamp(anchor.left - cardW - 62, cy - cardH / 2),
    clamp(cx - cardW / 2, anchor.top + anchor.height + 62),
    clamp(cx - cardW / 2, anchor.top - cardH - 62),
    clamp(viewportW - cardW - 24, viewportH - cardH - 42),
    clamp(24, viewportH - cardH - 42),
    clamp(viewportW - cardW - 24, 92),
    clamp(24, 92),
  ];

  let best = candidates[0];
  let bestScore = Number.POSITIVE_INFINITY;

  for (const cand of candidates) {
    let overlap = 0;
    for (const t of targets) {
      overlap += rectOverlapArea(cand, t);
    }
    const dist = Math.hypot(
      cand.left + cand.width / 2 - cx,
      cand.top + cand.height / 2 - cy,
    );
    const score = overlap * 1000 + dist * 0.05;
    if (score < bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return { x: best.left, y: best.top };
}

/**
 * Single-target convenience layout helper (preserved for direct callers & unit tests).
 */
export function computeArrowAndCardLayout(
  target: TutorialRect,
  viewportW: number,
  viewportH: number,
  cardW = 356,
  cardH = 176,
): ArrowAndCardLayout {
  const arrow = computeArrowPlacement(target, viewportW, viewportH);
  const card = computeCardPlacementForTargets([target], viewportW, viewportH, cardW, cardH);
  return {
    side: arrow.side,
    arrowX: arrow.x,
    arrowY: arrow.y,
    cardX: card.x,
    cardY: card.y,
  };
}

export function readTutorialSeen(storage?: Pick<Storage, 'getItem'> | null): boolean {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    return store?.getItem(TUTORIAL_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeTutorialSeen(storage?: Pick<Storage, 'setItem'> | null): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    store?.setItem(TUTORIAL_SEEN_KEY, '1');
  } catch {
    // ignore storage failures in private browsing
  }
}
