import { describe, expect, it } from 'vitest';
import {
  ADVISOR_TUTORIAL_SEEN_KEY,
  ADVISOR_TUTORIAL_TOTAL_STEPS,
  INITIAL_ADVISOR_TUTORIAL_STATE,
  readAdvisorTutorialSeen,
  reduceAdvisorTutorial,
  resolveAdvisorTutorialCue,
  writeAdvisorTutorialSeen,
} from './advisorTutorialMachine';

describe('Independent Craft Advisor mini-tutorial state machine', () => {
  it('auto-opens on first modal visit using its own localStorage key and walks all 4 steps to Finish', () => {
    const map = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };

    expect(readAdvisorTutorialSeen(fakeStorage)).toBe(false);

    // First visit while main tutorial is idle -> launches step 1
    let tr = reduceAdvisorTutorial(INITIAL_ADVISOR_TUTORIAL_STATE, {
      type: 'MODAL_OPENED',
      mainTutorialActive: false,
      alreadySeen: readAdvisorTutorialSeen(fakeStorage),
    });
    expect(tr.state.phase).toBe('active');
    expect(tr.state.stepIndex).toBe(0);
    expect(tr.markSeen).toBe(false);

    const step1 = resolveAdvisorTutorialCue(tr.state);
    expect(step1?.stepId).toBe('routes-bailout-prices');
    expect(step1?.targets.map((t) => t.id)).toEqual([
      'advisor-modal',
      'advisor-prices-bar',
      'advisor-route-tabs',
    ]);

    // Step 2: Next Step tab
    tr = reduceAdvisorTutorial(tr.state, { type: 'NEXT_STEP' });
    const step2 = resolveAdvisorTutorialCue(tr.state);
    expect(step2?.stepId).toBe('next-step-tab');
    expect(step2?.targets.map((t) => t.id)).toEqual(['advisor-modal', 'advisor-tab-next']);

    // Step 3: Practice on bench
    tr = reduceAdvisorTutorial(tr.state, { type: 'NEXT_STEP' });
    const step3 = resolveAdvisorTutorialCue(tr.state);
    expect(step3?.stepId).toBe('practice-guided');
    expect(step3?.targets.map((t) => t.id)).toEqual(['advisor-modal', 'advisor-practice-btn']);

    // Step 4: Golden ? button inside modal header (final step)
    tr = reduceAdvisorTutorial(tr.state, { type: 'NEXT_STEP' });
    const step4 = resolveAdvisorTutorialCue(tr.state);
    expect(step4?.stepNumber).toBe(ADVISOR_TUTORIAL_TOTAL_STEPS);
    expect(step4?.stepId).toBe('help-button');
    expect(step4?.isFinalStep).toBe(true);
    expect(step4?.targets.map((t) => t.id)).toEqual(['advisor-modal', 'advisor-help-btn']);

    // Finish marks localStorage seen and closes overlay
    tr = reduceAdvisorTutorial(tr.state, { type: 'FINISH' });
    expect(tr.state.phase).toBe('idle');
    expect(tr.markSeen).toBe(true);
    writeAdvisorTutorialSeen(fakeStorage);
    expect(map.get(ADVISOR_TUTORIAL_SEEN_KEY)).toBe('1');
    expect(readAdvisorTutorialSeen(fakeStorage)).toBe(true);

    // Second visit does NOT auto-open
    tr = reduceAdvisorTutorial(INITIAL_ADVISOR_TUTORIAL_STATE, {
      type: 'MODAL_OPENED',
      mainTutorialActive: false,
      alreadySeen: readAdvisorTutorialSeen(fakeStorage),
    });
    expect(tr.state.phase).toBe('idle');
  });

  it('strictly refuses to open while the main app tutorial is active (mutual exclusion)', () => {
    const autoOpen = reduceAdvisorTutorial(INITIAL_ADVISOR_TUTORIAL_STATE, {
      type: 'MODAL_OPENED',
      mainTutorialActive: true,
      alreadySeen: false,
    });
    expect(autoOpen.state.phase).toBe('idle');
    expect(autoOpen.markSeen).toBe(false);

    const manualOpen = reduceAdvisorTutorial(INITIAL_ADVISOR_TUTORIAL_STATE, {
      type: 'OPEN_MANUAL',
      mainTutorialActive: true,
    });
    expect(manualOpen.state.phase).toBe('idle');
  });

  it('shows the skip callout pointing to modal ? on Skip, allows reopening via ?, and tears down cleanly when modal closes', () => {
    let tr = reduceAdvisorTutorial(INITIAL_ADVISOR_TUTORIAL_STATE, {
      type: 'MODAL_OPENED',
      mainTutorialActive: false,
      alreadySeen: false,
    });
    expect(tr.state.phase).toBe('active');

    // Skip marks seen and enters skipped-callout (points to advisor-help-btn)
    tr = reduceAdvisorTutorial(tr.state, { type: 'SKIP' });
    expect(tr.state.phase).toBe('skipped-callout');
    expect(tr.markSeen).toBe(true);

    // Dismissing callout returns to idle
    tr = reduceAdvisorTutorial(tr.state, { type: 'DISMISS_SKIP_CALLOUT' });
    expect(tr.state.phase).toBe('idle');

    // Reopening manually via modal ? works even after seen=true
    tr = reduceAdvisorTutorial(tr.state, {
      type: 'OPEN_MANUAL',
      mainTutorialActive: false,
    });
    expect(tr.state.phase).toBe('active');
    expect(tr.state.stepIndex).toBe(0);

    // Closing CraftAdvisorModal (× or Esc) cleanly tears down active mini-tutorial
    tr = reduceAdvisorTutorial(tr.state, { type: 'MODAL_CLOSED' });
    expect(tr.state.phase).toBe('idle');
    expect(resolveAdvisorTutorialCue(tr.state)).toBeNull();
  });
});
