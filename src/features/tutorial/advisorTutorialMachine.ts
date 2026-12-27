import type { TranslationKey } from '../../i18n/locales/en';
import type { TutorialTargetSpec } from './tutorialMachine';

export const ADVISOR_TUTORIAL_SEEN_KEY = 'poe2_bench_advisor_tutorial_seen';

export type AdvisorTutorialPhase = 'idle' | 'active' | 'skipped-callout';

export type AdvisorTutorialStepId =
  | 'routes-bailout-prices'
  | 'next-step-tab'
  | 'practice-guided'
  | 'help-button';

export const ADVISOR_TUTORIAL_STEPS: readonly AdvisorTutorialStepId[] = [
  'routes-bailout-prices',
  'next-step-tab',
  'practice-guided',
  'help-button',
] as const;

export const ADVISOR_TUTORIAL_TOTAL_STEPS = ADVISOR_TUTORIAL_STEPS.length;

export interface AdvisorTutorialState {
  phase: AdvisorTutorialPhase;
  stepIndex: number;
}

export const INITIAL_ADVISOR_TUTORIAL_STATE: AdvisorTutorialState = {
  phase: 'idle',
  stepIndex: 0,
};

export type AdvisorTutorialEvent =
  | { type: 'MODAL_OPENED'; mainTutorialActive: boolean; alreadySeen: boolean }
  | { type: 'OPEN_MANUAL'; mainTutorialActive: boolean }
  | { type: 'NEXT_STEP' }
  | { type: 'SKIP' }
  | { type: 'DISMISS_SKIP_CALLOUT' }
  | { type: 'FINISH' }
  | { type: 'MODAL_CLOSED' };

export interface AdvisorTutorialTransition {
  state: AdvisorTutorialState;
  markSeen: boolean;
}

export function reduceAdvisorTutorial(
  state: AdvisorTutorialState,
  event: AdvisorTutorialEvent,
): AdvisorTutorialTransition {
  switch (event.type) {
    case 'MODAL_OPENED': {
      // Strict mutual exclusion: NEVER auto-open while main tutorial is active
      if (event.mainTutorialActive || event.alreadySeen) {
        return { state: { ...INITIAL_ADVISOR_TUTORIAL_STATE }, markSeen: false };
      }
      return {
        state: { phase: 'active', stepIndex: 0 },
        markSeen: false,
      };
    }

    case 'OPEN_MANUAL': {
      // Strict mutual exclusion while main tutorial is active
      if (event.mainTutorialActive) {
        return { state: { ...INITIAL_ADVISOR_TUTORIAL_STATE }, markSeen: false };
      }
      return {
        state: { phase: 'active', stepIndex: 0 },
        markSeen: false,
      };
    }

    case 'NEXT_STEP': {
      if (state.phase !== 'active') return { state, markSeen: false };
      const nextIdx = state.stepIndex + 1;
      if (nextIdx >= ADVISOR_TUTORIAL_TOTAL_STEPS) {
        return {
          state: { ...INITIAL_ADVISOR_TUTORIAL_STATE },
          markSeen: true,
        };
      }
      return {
        state: { phase: 'active', stepIndex: nextIdx },
        markSeen: false,
      };
    }

    case 'SKIP': {
      if (state.phase !== 'active') return { state, markSeen: false };
      return {
        state: { phase: 'skipped-callout', stepIndex: 0 },
        markSeen: true,
      };
    }

    case 'DISMISS_SKIP_CALLOUT': {
      if (state.phase !== 'skipped-callout') return { state, markSeen: false };
      return {
        state: { ...INITIAL_ADVISOR_TUTORIAL_STATE },
        markSeen: false,
      };
    }

    case 'FINISH': {
      return {
        state: { ...INITIAL_ADVISOR_TUTORIAL_STATE },
        markSeen: true,
      };
    }

    case 'MODAL_CLOSED': {
      // Cleanly tear down any active overlay or skip callout when CraftAdvisorModal closes
      return {
        state: { ...INITIAL_ADVISOR_TUTORIAL_STATE },
        markSeen: false,
      };
    }
  }
}

export interface AdvisorTutorialCue {
  stepNumber: number;
  totalSteps: number;
  stepId: AdvisorTutorialStepId;
  targets: TutorialTargetSpec[];
  titleKey: TranslationKey;
  bodyKey: TranslationKey;
  isFinalStep: boolean;
}

export function resolveAdvisorTutorialCue(
  state: AdvisorTutorialState,
): AdvisorTutorialCue | null {
  if (state.phase !== 'active') return null;
  const stepId = ADVISOR_TUTORIAL_STEPS[state.stepIndex];
  const stepNumber = state.stepIndex + 1;
  const isFinalStep = stepNumber === ADVISOR_TUTORIAL_TOTAL_STEPS;

  switch (stepId) {
    case 'routes-bailout-prices':
      return {
        stepNumber,
        totalSteps: ADVISOR_TUTORIAL_TOTAL_STEPS,
        stepId,
        targets: [
          { id: 'advisor-modal', arrow: false, ring: false, pad: 4 },
          { id: 'advisor-prices-bar', arrow: true, ring: true, pad: 5, preferredSide: 'left' },
          { id: 'advisor-route-tabs', arrow: true, ring: true, pad: 5, preferredSide: 'left' },
        ],
        titleKey: 'advisorTutorial.step1.title',
        bodyKey: 'advisorTutorial.step1.body',
        isFinalStep,
      };

    case 'next-step-tab':
      return {
        stepNumber,
        totalSteps: ADVISOR_TUTORIAL_TOTAL_STEPS,
        stepId,
        targets: [
          { id: 'advisor-modal', arrow: false, ring: false, pad: 4 },
          { id: 'advisor-tab-next', arrow: true, ring: true, pad: 5, preferredSide: 'bottom' },
        ],
        titleKey: 'advisorTutorial.step2.title',
        bodyKey: 'advisorTutorial.step2.body',
        isFinalStep,
      };

    case 'practice-guided':
      return {
        stepNumber,
        totalSteps: ADVISOR_TUTORIAL_TOTAL_STEPS,
        stepId,
        targets: [
          { id: 'advisor-modal', arrow: false, ring: false, pad: 4 },
          { id: 'advisor-practice-btn', arrow: true, ring: true, pad: 6, preferredSide: 'right' },
        ],
        titleKey: 'advisorTutorial.step3.title',
        bodyKey: 'advisorTutorial.step3.body',
        isFinalStep,
      };

    case 'help-button':
      return {
        stepNumber,
        totalSteps: ADVISOR_TUTORIAL_TOTAL_STEPS,
        stepId,
        targets: [
          { id: 'advisor-modal', arrow: false, ring: false, pad: 4 },
          { id: 'advisor-help-btn', arrow: true, ring: true, pad: 6, preferredSide: 'bottom' },
        ],
        titleKey: 'advisorTutorial.step4.title',
        bodyKey: 'advisorTutorial.step4.body',
        isFinalStep,
      };
  }
}

export function readAdvisorTutorialSeen(
  storage?: Pick<Storage, 'getItem'> | null,
): boolean {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    return store?.getItem(ADVISOR_TUTORIAL_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeAdvisorTutorialSeen(
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    store?.setItem(ADVISOR_TUTORIAL_SEEN_KEY, '1');
  } catch {
    // ignore storage failures in private browsing
  }
}
