import type { TranslationKey } from '../../i18n/locales/en';
import type { BenchTool } from '../../lib/data/types';
import type { BenchTutorialSnapshot } from '../../store/useBench';

export const TUTORIAL_SEEN_KEY = 'poe2_bench_tutorial_seen';
export const TUTORIAL_TOTAL_STEPS = 10;

export type TutorialPhase = 'idle' | 'welcome' | 'active' | 'skipped-callout';

export type TrayTabId = 'orbs' | 'omens' | 'essences' | 'sockets' | 'leagues';

export type TutorialStepId =
  | 'base-ilvl'
  | 'pick-alchemy'
  | 'apply-alchemy'
  | 'usable-only'
  | 'well-of-souls'
  | 'conquerors-cow'
  | 'mod-pool-inspector'
  | 'view-and-compare'
  | 'import-game'
  | 'montecarlo-themes';

export const TUTORIAL_STEPS: readonly TutorialStepId[] = [
  'base-ilvl',
  'pick-alchemy',
  'apply-alchemy',
  'usable-only',
  'well-of-souls',
  'conquerors-cow',
  'mod-pool-inspector',
  'view-and-compare',
  'import-game',
  'montecarlo-themes',
] as const;

export interface TutorialState {
  phase: TutorialPhase;
  stepIndex: number;
  snapshot: BenchTutorialSnapshot | null;
  wellPoolHighlighted: boolean;
  /** Set when step 1/8/9 opened a modal so closing it advances cleanly without burying the next step behind the modal */
  pendingAdvanceOnModalClose: TutorialStepId | null;
}

export const INITIAL_TUTORIAL_STATE: TutorialState = {
  phase: 'idle',
  stepIndex: 0,
  snapshot: null,
  wellPoolHighlighted: false,
  pendingAdvanceOnModalClose: null,
};

export type TutorialEvent =
  | { type: 'OPEN_WELCOME' }
  | { type: 'START_TUTORIAL'; snapshot: BenchTutorialSnapshot }
  | { type: 'SKIP_TUTORIAL' }
  | { type: 'FINISH_TUTORIAL' }
  | { type: 'DISMISS_SKIP_CALLOUT' }
  | { type: 'NEXT_STEP' }
  | { type: 'MARK_WELL_POOL_SEEN' }
  | { type: 'BASE_PICKER_OPENED' }
  | { type: 'BASE_PICKER_CLOSED' }
  | { type: 'ILVL_CHANGED' }
  | { type: 'HELD_ALCHEMY' }
  | { type: 'ITEM_BECAME_RARE' }
  | { type: 'USABLE_ONLY_ENABLED' }
  | { type: 'DESECRATED_REVEALED' }
  | { type: 'COW_APPLIED' }
  | { type: 'POOL_INTERACTED' }
  | { type: 'VIEW_MODE_TOGGLED' }
  | { type: 'COMPARE_OPENED' }
  | { type: 'COMPARE_CLOSED' }
  | { type: 'IMPORT_OPENED' }
  | { type: 'IMPORT_CLOSED' };

export interface TutorialTransition {
  state: TutorialState;
  restoreSnapshot: BenchTutorialSnapshot | null;
  markSeen: boolean;
}

function advanceFrom(state: TutorialState, expectedStep: TutorialStepId): TutorialTransition {
  if (state.phase !== 'active') return { state, restoreSnapshot: null, markSeen: false };
  if (TUTORIAL_STEPS[state.stepIndex] !== expectedStep) {
    return { state, restoreSnapshot: null, markSeen: false };
  }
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
      wellPoolHighlighted: false,
      pendingAdvanceOnModalClose: null,
    },
    restoreSnapshot: null,
    markSeen: false,
  };
}

export function reduceTutorial(state: TutorialState, event: TutorialEvent): TutorialTransition {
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
          phase: 'active',
          stepIndex: 0,
          snapshot: event.snapshot,
          wellPoolHighlighted: false,
          pendingAdvanceOnModalClose: null,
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
      };

    case 'FINISH_TUTORIAL':
      return {
        state: { ...INITIAL_TUTORIAL_STATE, phase: 'idle' },
        restoreSnapshot: state.snapshot,
        markSeen: true,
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
      if (state.phase !== 'active') return { state, restoreSnapshot: null, markSeen: false };
      const curId = TUTORIAL_STEPS[state.stepIndex];
      return advanceFrom(state, curId);
    }

    case 'MARK_WELL_POOL_SEEN':
      if (state.phase !== 'active' || TUTORIAL_STEPS[state.stepIndex] !== 'well-of-souls') {
        return { state, restoreSnapshot: null, markSeen: false };
      }
      return {
        state: { ...state, wellPoolHighlighted: true },
        restoreSnapshot: null,
        markSeen: false,
      };

    case 'BASE_PICKER_OPENED':
      if (state.phase === 'active' && TUTORIAL_STEPS[state.stepIndex] === 'base-ilvl') {
        return {
          state: { ...state, pendingAdvanceOnModalClose: 'base-ilvl' },
          restoreSnapshot: null,
          markSeen: false,
        };
      }
      return { state, restoreSnapshot: null, markSeen: false };

    case 'BASE_PICKER_CLOSED':
      if (state.phase === 'active' && state.pendingAdvanceOnModalClose === 'base-ilvl') {
        return advanceFrom(state, 'base-ilvl');
      }
      return { state, restoreSnapshot: null, markSeen: false };

    case 'ILVL_CHANGED':
      return advanceFrom(state, 'base-ilvl');

    case 'HELD_ALCHEMY':
      return advanceFrom(state, 'pick-alchemy');

    case 'ITEM_BECAME_RARE':
      return advanceFrom(state, 'apply-alchemy');

    case 'USABLE_ONLY_ENABLED':
      return advanceFrom(state, 'usable-only');

    case 'DESECRATED_REVEALED':
      return advanceFrom(state, 'well-of-souls');

    case 'COW_APPLIED':
      return advanceFrom(state, 'conquerors-cow');

    case 'POOL_INTERACTED':
      return advanceFrom(state, 'mod-pool-inspector');

    case 'VIEW_MODE_TOGGLED':
      return advanceFrom(state, 'view-and-compare');

    case 'COMPARE_OPENED':
      if (state.phase === 'active' && TUTORIAL_STEPS[state.stepIndex] === 'view-and-compare') {
        return {
          state: { ...state, pendingAdvanceOnModalClose: 'view-and-compare' },
          restoreSnapshot: null,
          markSeen: false,
        };
      }
      return { state, restoreSnapshot: null, markSeen: false };

    case 'COMPARE_CLOSED':
      if (state.phase === 'active' && state.pendingAdvanceOnModalClose === 'view-and-compare') {
        return advanceFrom(state, 'view-and-compare');
      }
      return { state, restoreSnapshot: null, markSeen: false };

    case 'IMPORT_OPENED':
      if (state.phase === 'active' && TUTORIAL_STEPS[state.stepIndex] === 'import-game') {
        return {
          state: { ...state, pendingAdvanceOnModalClose: 'import-game' },
          restoreSnapshot: null,
          markSeen: false,
        };
      }
      return { state, restoreSnapshot: null, markSeen: false };

    case 'IMPORT_CLOSED':
      if (state.phase === 'active' && state.pendingAdvanceOnModalClose === 'import-game') {
        return advanceFrom(state, 'import-game');
      }
      return { state, restoreSnapshot: null, markSeen: false };
  }
}

export interface TutorialLiveContext {
  trayTab: TrayTabId;
  heldTool: BenchTool | null;
  heldLeagueAction?: 'desecrate' | 'forgemark' | 'upgrade_tier' | 'bloodvial' | null;
  basePickerOpen: boolean;
  wellOfSoulsOpen: boolean;
  targetPickerOpen: boolean;
  comparisonOpen: boolean;
  importExportOpen: boolean;
  appearanceOpen: boolean;
}

export interface TutorialStepCue {
  stepNumber: number;
  totalSteps: number;
  stepId: TutorialStepId;
  targetId: string;
  secondaryTargetId?: string;
  titleKey: TranslationKey;
  bodyKey: TranslationKey;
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
    case 'base-ilvl':
      return {
        ...base,
        targetId: 'base-ilvl',
        titleKey: 'tutorial.step1.title',
        bodyKey: 'tutorial.step1.body',
        showNextBtn: true,
        pausedForModal: ctx.basePickerOpen,
      };

    case 'pick-alchemy':
      if (ctx.trayTab !== 'orbs') {
        return {
          ...base,
          targetId: 'tray-tab-orbs',
          titleKey: 'tutorial.step2.title',
          bodyKey: 'tutorial.step2.switchTab',
          showNextBtn: false,
        };
      }
      return {
        ...base,
        targetId: 'orb-alchemy',
        titleKey: 'tutorial.step2.title',
        bodyKey: 'tutorial.step2.body',
        showNextBtn: false,
      };

    case 'apply-alchemy':
      return {
        ...base,
        targetId: 'item-card',
        titleKey: 'tutorial.step3.title',
        bodyKey: 'tutorial.step3.body',
        showNextBtn: false,
      };

    case 'usable-only':
      return {
        ...base,
        targetId: 'usable-only',
        titleKey: 'tutorial.step4.title',
        bodyKey: 'tutorial.step4.body',
        showNextBtn: true,
      };

    case 'well-of-souls': {
      if (ctx.wellOfSoulsOpen) {
        if (!state.wellPoolHighlighted) {
          return {
            ...base,
            targetId: 'well-full-pool',
            secondaryTargetId: 'well-options',
            titleKey: 'tutorial.step5.title',
            bodyKey: 'tutorial.step5.wellPool',
            showNextBtn: false,
          };
        }
        return {
          ...base,
          targetId: 'well-options',
          titleKey: 'tutorial.step5.title',
          bodyKey: 'tutorial.step5.wellChoose',
          showNextBtn: false,
        };
      }
      if (ctx.heldTool?.kind === 'league' && ctx.heldLeagueAction === 'desecrate') {
        return {
          ...base,
          targetId: 'item-card',
          titleKey: 'tutorial.step5.title',
          bodyKey: 'tutorial.step5.applyBone',
          showNextBtn: false,
        };
      }
      if (ctx.trayTab !== 'leagues') {
        return {
          ...base,
          targetId: 'tray-tab-leagues',
          titleKey: 'tutorial.step5.title',
          bodyKey: 'tutorial.step5.tab',
          showNextBtn: false,
        };
      }
      return {
        ...base,
        targetId: 'tutorial-abyssal-bone',
        titleKey: 'tutorial.step5.title',
        bodyKey: 'tutorial.step5.pickBone',
        showNextBtn: true,
      };
    }

    case 'conquerors-cow': {
      if (ctx.targetPickerOpen) {
        return {
          ...base,
          targetId: 'target-mod-list',
          titleKey: 'tutorial.step6.title',
          bodyKey: 'tutorial.step6.chooseTarget',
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
          targetId: 'item-card',
          titleKey: 'tutorial.step6.title',
          bodyKey: 'tutorial.step6.applyItem',
          showNextBtn: false,
        };
      }
      if (ctx.trayTab !== 'leagues') {
        return {
          ...base,
          targetId: 'tray-tab-leagues',
          titleKey: 'tutorial.step6.title',
          bodyKey: 'tutorial.step6.tab',
          showNextBtn: false,
        };
      }
      return {
        ...base,
        targetId: 'tutorial-cow-item',
        titleKey: 'tutorial.step6.title',
        bodyKey: 'tutorial.step6.pickItem',
        showNextBtn: true,
      };
    }

    case 'mod-pool-inspector':
      return {
        ...base,
        targetId: 'pool-inspector',
        titleKey: 'tutorial.step7.title',
        bodyKey: 'tutorial.step7.body',
        showNextBtn: true,
      };

    case 'view-and-compare':
      return {
        ...base,
        targetId: 'card-controls',
        titleKey: 'tutorial.step8.title',
        bodyKey: 'tutorial.step8.body',
        showNextBtn: true,
        pausedForModal: ctx.comparisonOpen,
      };

    case 'import-game':
      return {
        ...base,
        targetId: 'topbar-import',
        titleKey: 'tutorial.step9.title',
        bodyKey: 'tutorial.step9.body',
        showNextBtn: true,
        pausedForModal: ctx.importExportOpen,
      };

    case 'montecarlo-themes':
      return {
        ...base,
        targetId: 'monte-carlo',
        secondaryTargetId: 'topbar-appearance',
        titleKey: 'tutorial.step10.title',
        bodyKey: 'tutorial.step10.body',
        showNextBtn: false,
        pausedForModal: ctx.appearanceOpen,
      };
  }
}

export type ArrowSide = 'left' | 'right' | 'top' | 'bottom';

export interface TutorialRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ArrowAndCardLayout {
  side: ArrowSide;
  arrowX: number;
  arrowY: number;
  cardX: number;
  cardY: number;
}

/**
 * Picks the side with the most available viewport room around `target`,
 * positioning the bouncing golden arrow pointing into `target` and clamping
 * the floating instruction card inside the viewport bounds.
 */
export function computeArrowAndCardLayout(
  target: TutorialRect,
  viewportW: number,
  viewportH: number,
  cardW = 330,
  cardH = 152,
): ArrowAndCardLayout {
  const pad = 16;
  const arrowGap = 14;
  const arrowSize = 36;
  const rightSpace = viewportW - (target.left + target.width);
  const leftSpace = target.left;
  const bottomSpace = viewportH - (target.top + target.height);
  const topSpace = target.top;

  // Targets inside TopBar always drop the arrow + card cleanly below so adjacent TopBar controls stay unobstructed
  let side: ArrowSide;
  if (target.top < 84 && bottomSpace >= cardH + 64) {
    side = 'bottom';
  } else {
    const candidates: Array<{ side: ArrowSide; score: number }> = [
      { side: 'right', score: rightSpace >= cardW + 64 ? rightSpace + 120 : rightSpace },
      { side: 'left', score: leftSpace >= cardW + 64 ? leftSpace + 120 : leftSpace },
      { side: 'bottom', score: bottomSpace >= cardH + 64 ? bottomSpace + 80 : bottomSpace },
      { side: 'top', score: topSpace >= cardH + 64 ? topSpace + 80 : topSpace },
    ];
    candidates.sort((a, b) => b.score - a.score);
    side = candidates[0].side;
  }

  const cx = target.left + target.width / 2;
  const cy = target.top + target.height / 2;

  let arrowX = cx;
  let arrowY = cy;
  let cardX = pad;
  let cardY = pad;

  if (side === 'right') {
    arrowX = target.left + target.width + arrowGap;
    arrowY = cy - arrowSize / 2;
    cardX = arrowX + arrowSize + 10;
    cardY = cy - cardH / 2;
  } else if (side === 'left') {
    arrowX = target.left - arrowGap - arrowSize;
    arrowY = cy - arrowSize / 2;
    cardX = arrowX - cardW - 10;
    cardY = cy - cardH / 2;
  } else if (side === 'bottom') {
    arrowX = cx - arrowSize / 2;
    arrowY = target.top + target.height + arrowGap;
    cardX = cx - cardW / 2;
    cardY = arrowY + arrowSize + 10;
  } else {
    arrowX = cx - arrowSize / 2;
    arrowY = target.top - arrowGap - arrowSize;
    cardX = cx - cardW / 2;
    cardY = arrowY - cardH - 10;
  }

  const clampedCardX = Math.max(pad, Math.min(viewportW - cardW - pad, cardX));
  const clampedCardY = Math.max(pad, Math.min(viewportH - cardH - pad, cardY));
  const clampedArrowX = Math.max(8, Math.min(viewportW - arrowSize - 8, arrowX));
  const clampedArrowY = Math.max(8, Math.min(viewportH - arrowSize - 8, arrowY));

  return {
    side,
    arrowX: clampedArrowX,
    arrowY: clampedArrowY,
    cardX: clampedCardX,
    cardY: clampedCardY,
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
