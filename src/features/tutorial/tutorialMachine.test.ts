import { describe, expect, it } from 'vitest';
import type { BenchTutorialSnapshot } from '../../store/useBench';
import {
  buildCowTutorialOutcomeMessage,
  computeArrowAndCardLayout,
  computeCardPlacementForTargets,
  INITIAL_TUTORIAL_STATE,
  readTutorialSeen,
  reduceTutorial,
  resolveTutorialStepCue,
  TUTORIAL_SEEN_KEY,
  TUTORIAL_TOTAL_STEPS,
  writeTutorialSeen,
  type TutorialLiveContext,
  type TutorialModSnapshot,
} from './tutorialMachine';

const mockSnapshot: BenchTutorialSnapshot = {
  item: {
    uid: 'orig-item-1',
    name: 'Dread Cloak',
    baseId: 'Metadata/Items/Armours/BodyArmours/FourBodyStrDex2Endgame',
    baseName: { en: 'Dastard Armour', es: 'Armadura de cobarde' },
    classSlug: 'body-armour',
    ilvl: 82,
    rarity: 'rare',
    corrupted: false,
    mirrored: false,
    quality: 20,
    sockets: 2,
    socketedAugments: [null, null],
    affixLimits: { prefix: 3, suffix: 3 },
    implicits: [],
    corruptedImplicits: [],
    prefixes: [],
    suffixes: [],
    patch: '1.0.1.2.2',
  },
  clearedByUser: false,
  history: [],
  historyEntries: [],
  cursor: 0,
  spent: { alchemy: 3 },
  activeOmens: [],
  usableOnly: false,
};

const baseLiveCtx: TutorialLiveContext = {
  trayTab: 'orbs',
  heldTool: null,
  heldLeagueAction: null,
  itemRarity: 'normal',
  itemExplicitCount: 0,
  basePickerOpen: false,
  wellOfSoulsOpen: false,
  targetPickerOpen: false,
  comparisonOpen: false,
  importExportOpen: false,
  craftAdvisorOpen: false,
  appearanceOpen: false,
  lang: 'en',
};

describe('Interactive multi-spotlight tutorial state machine', () => {
  it('walks all steps cleanly (including Craft Advisor A/B/C) with zero premature auto-advances and restores the original item snapshot', () => {
    let tr = reduceTutorial(INITIAL_TUTORIAL_STATE, { type: 'OPEN_WELCOME' });
    expect(tr.state.phase).toBe('welcome');

    tr = reduceTutorial(tr.state, { type: 'START_TUTORIAL', snapshot: mockSnapshot });
    expect(tr.state.phase).toBe('active');
    expect(tr.state.stepIndex).toBe(0);

    // Step 1A -> 1B (BaseSelector modal illuminated, slider never skips step 1)
    tr = reduceTutorial(tr.state, { type: 'ILVL_CHANGED' });
    expect(tr.state.stepIndex).toBe(0);

    tr = reduceTutorial(tr.state, { type: 'BASE_PICKER_OPENED' });
    const step1b = resolveTutorialStepCue(tr.state, { ...baseLiveCtx, basePickerOpen: true });
    expect(step1b?.subStep).toBe('1B');
    expect(step1b?.pausedForModal).toBe(false);
    expect(step1b?.targets.map((t) => t.id)).toEqual(['base-picker-modal', 'base-picker-filters']);
    tr = reduceTutorial(tr.state, { type: 'BASE_SELECTED' });
    expect(tr.state.stepIndex).toBe(1);

    // Step 2: Normal -> Magic (Transmutation -> Augmentation)
    expect(resolveTutorialStepCue(tr.state, baseLiveCtx)?.targets[0].id).toBe('orb-transmutation');
    expect(
      resolveTutorialStepCue(tr.state, {
        ...baseLiveCtx,
        heldTool: { kind: 'orb', key: 'transmutation' },
      })?.targets[0].id,
    ).toBe('item-card');
    tr = reduceTutorial(tr.state, { type: 'TRANSMUTATION_APPLIED' });
    expect(tr.state.stepIndex).toBe(1); // stays in step 2 for Augmentation
    expect(
      resolveTutorialStepCue(tr.state, { ...baseLiveCtx, itemRarity: 'magic', itemExplicitCount: 1 })
        ?.targets[0].id,
    ).toBe('orb-augmentation');
    tr = reduceTutorial(tr.state, { type: 'AUGMENTATION_APPLIED' });
    expect(tr.state.stepIndex).toBe(2);

    // Step 3: Magic -> Rare (Regal Orb)
    expect(
      resolveTutorialStepCue(tr.state, { ...baseLiveCtx, itemRarity: 'magic', itemExplicitCount: 2 })
        ?.targets[0].id,
    ).toBe('orb-regal');
    tr = reduceTutorial(tr.state, { type: 'REGAL_APPLIED' });
    expect(tr.state.stepIndex).toBe(3);

    // Step 4: Shift+Click Exalted Orb (1st click stays, 2nd click advances leaving slot for Well of Souls)
    expect(
      resolveTutorialStepCue(tr.state, { ...baseLiveCtx, itemRarity: 'rare', itemExplicitCount: 3 })
        ?.targets[0].id,
    ).toBe('orb-exalted');
    tr = reduceTutorial(tr.state, { type: 'EXALTED_APPLIED', totalExplicitCount: 4 });
    expect(tr.state.stepIndex).toBe(3);
    expect(tr.state.exaltedApplyCount).toBe(1);
    tr = reduceTutorial(tr.state, { type: 'EXALTED_APPLIED', totalExplicitCount: 5 });
    expect(tr.state.stepIndex).toBe(4);
    expect(tr.releaseHeldTool).toBe(true);

    // Step 5: Usable only toggle
    expect(resolveTutorialStepCue(tr.state, baseLiveCtx)?.targets[0].id).toBe('usable-only');
    tr = reduceTutorial(tr.state, { type: 'USABLE_ONLY_ENABLED' });
    expect(tr.state.stepIndex).toBe(5);

    // Step 6: Well of Souls (6A bone -> 6B View Full Pool with ZERO auto-timer -> 6C choose 1 of 3)
    expect(resolveTutorialStepCue(tr.state, { ...baseLiveCtx, trayTab: 'leagues' })?.targets[0].id).toBe(
      'tutorial-abyssal-bone',
    );
    const step6bPrompt = resolveTutorialStepCue(tr.state, {
      ...baseLiveCtx,
      trayTab: 'leagues',
      wellOfSoulsOpen: true,
    });
    expect(step6bPrompt?.subStep).toBe('6B-prompt');
    expect(step6bPrompt?.targets.map((t) => t.id)).toEqual(['well-modal', 'well-full-pool']);

    // Opening View Full Pool enters 'viewing' and waits until user closes it or clicks Next
    tr = reduceTutorial(tr.state, { type: 'WELL_POOL_OPENED' });
    const step6bView = resolveTutorialStepCue(tr.state, {
      ...baseLiveCtx,
      trayTab: 'leagues',
      wellOfSoulsOpen: true,
    });
    expect(step6bView?.subStep).toBe('6B-viewing');
    expect(step6bView?.showNextBtn).toBe(true);
    expect(step6bView?.targets.map((t) => t.id)).toEqual(['well-modal', 'well-full-pool-panel']);

    tr = reduceTutorial(tr.state, { type: 'NEXT_STEP' });
    const step6c = resolveTutorialStepCue(tr.state, {
      ...baseLiveCtx,
      trayTab: 'leagues',
      wellOfSoulsOpen: true,
    });
    expect(step6c?.subStep).toBe('6C-choose');
    expect(step6c?.targets.map((t) => t.id)).toEqual(['well-modal', 'well-options']);

    tr = reduceTutorial(tr.state, { type: 'DESECRATED_REVEALED' });
    expect(tr.state.stepIndex).toBe(6);

    // Step 7: Conquerors (Bloodvial of Eldra) — 7A illuminates banner + card; 7B dynamic old->new explanation waits for Next
    const step7aHeld = resolveTutorialStepCue(tr.state, {
      ...baseLiveCtx,
      trayTab: 'leagues',
      heldTool: { kind: 'league', key: 'bloodvial_eldra' },
      heldLeagueAction: 'bloodvial',
    });
    expect(step7aHeld?.targets.map((t) => t.id)).toEqual(['altar-banners', 'item-card']);

    tr = reduceTutorial(tr.state, {
      type: 'COW_APPLIED',
      change: {
        oldMod: {
          text: { en: '+24% to Fire Resistance', es: '+24% a la resistencia al fuego' },
          statId: 'base_fire_damage_resistance_%',
          value: 24,
          min: 20,
          max: 25,
        },
        newMod: {
          text: { en: '+18% to Chaos Resistance', es: '+18% a la resistencia al caos' },
          statId: 'base_chaos_damage_resistance_%',
          value: 18,
          min: 10,
          max: 20,
        },
        newModUid: 'conq-uid-42',
      },
    });
    // Must stay in Step 7B until user clicks Next!
    expect(tr.state.stepIndex).toBe(6);
    const step7bEn = resolveTutorialStepCue(tr.state, { ...baseLiveCtx, lang: 'en' });
    expect(step7bEn?.subStep).toBe('7B-explain');
    expect(step7bEn?.targets.map((t) => t.id)).toEqual(['item-card', 'cow-new-mod-row']);
    expect(step7bEn?.bodyParams).toEqual({
      oldStat: '+24% to Fire Resistance',
      newStat: '+18% to Chaos Resistance',
    });
    expect(step7bEn?.jokeKey).toBe('tutorial.step7b.joke.diffHigh');
    const step7bEs = resolveTutorialStepCue(tr.state, { ...baseLiveCtx, lang: 'es' });
    expect(step7bEs?.bodyParams).toEqual({
      oldStat: '+24% a la resistencia al fuego',
      newStat: '+18% a la resistencia al caos',
    });
    tr = reduceTutorial(tr.state, { type: 'NEXT_STEP' });
    expect(tr.state.stepIndex).toBe(7);

    // Step 8: Mod Pool Inspector — clicking multiple tag filters NEVER auto-advances until Next
    expect(resolveTutorialStepCue(tr.state, baseLiveCtx)?.targets[0].id).toBe('pool-inspector');
    tr = reduceTutorial(tr.state, { type: 'POOL_INTERACTED' });
    tr = reduceTutorial(tr.state, { type: 'POOL_INTERACTED' });
    tr = reduceTutorial(tr.state, { type: 'POOL_INTERACTED' });
    expect(tr.state.stepIndex).toBe(7); // still on Step 8!
    tr = reduceTutorial(tr.state, { type: 'NEXT_STEP' });
    expect(tr.state.stepIndex).toBe(8);

    // Step 9: Simple vs Advanced — illuminates ItemCard + toggle, NEVER auto-advances on click
    const step9 = resolveTutorialStepCue(tr.state, baseLiveCtx);
    expect(step9?.targets.map((t) => t.id)).toEqual(['item-card', 'view-mode-toggle']);
    tr = reduceTutorial(tr.state, { type: 'VIEW_MODE_TOGGLED' });
    expect(tr.state.stepIndex).toBe(8); // still step 9!
    tr = reduceTutorial(tr.state, { type: 'NEXT_STEP' });
    expect(tr.state.stepIndex).toBe(9);

    // Step 10: Before vs After (10A trigger -> 10B Side-by-Side -> 10C Curtain Slider -> Next closes modal)
    expect(resolveTutorialStepCue(tr.state, baseLiveCtx)?.targets[0].id).toBe('compare-trigger');
    tr = reduceTutorial(tr.state, { type: 'COMPARE_OPENED' });
    expect(tr.setComparisonMode).toBe('side-by-side');
    expect(
      resolveTutorialStepCue(tr.state, { ...baseLiveCtx, comparisonOpen: true })?.subStep,
    ).toBe('10B-sbs');
    tr = reduceTutorial(tr.state, { type: 'NEXT_STEP' });
    expect(tr.setComparisonMode).toBe('curtain');
    expect(
      resolveTutorialStepCue(tr.state, { ...baseLiveCtx, comparisonOpen: true })?.subStep,
    ).toBe('10C-curtain');
    tr = reduceTutorial(tr.state, { type: 'NEXT_STEP' });
    expect(tr.closeComparison).toBe(true);
    expect(tr.state.stepIndex).toBe(10);

    // Step 11: Import
    expect(resolveTutorialStepCue(tr.state, baseLiveCtx)?.targets[0].id).toBe('topbar-import');
    tr = reduceTutorial(tr.state, { type: 'NEXT_STEP' });
    expect(tr.state.stepIndex).toBe(11);

    // Step 12: Craft Advisor (A -> B -> C -> Next closes modal & advances to Monte Carlo + Appearance)
    const advisorA = resolveTutorialStepCue(tr.state, baseLiveCtx);
    expect(advisorA?.stepId).toBe('craft-advisor');
    expect(advisorA?.subStep).toBe('advisor-A');
    expect(advisorA?.targets.map((t) => t.id)).toEqual(['item-card', 'craft-advisor-trigger']);

    // Opening CraftAdvisorModal advances to Sub-step B (routes + prices/bail-out, manual Next only)
    tr = reduceTutorial(tr.state, { type: 'ADVISOR_OPENED' });
    expect(tr.state.stepIndex).toBe(11);
    const advisorB = resolveTutorialStepCue(tr.state, { ...baseLiveCtx, craftAdvisorOpen: true });
    expect(advisorB?.subStep).toBe('advisor-B');
    expect(advisorB?.showNextBtn).toBe(true);
    expect(advisorB?.targets.map((t) => t.id)).toEqual([
      'advisor-modal',
      'advisor-prices-bar',
      'advisor-route-panel',
    ]);

    // Pressing Next in Sub-step B moves to Sub-step C (multi-target: Next Step tab + Practice button)
    tr = reduceTutorial(tr.state, { type: 'NEXT_STEP' });
    expect(tr.state.stepIndex).toBe(11);
    expect(tr.closeCraftAdvisor).toBeUndefined();
    const advisorC = resolveTutorialStepCue(tr.state, { ...baseLiveCtx, craftAdvisorOpen: true });
    expect(advisorC?.subStep).toBe('advisor-C');
    expect(advisorC?.showNextBtn).toBe(true);
    expect(advisorC?.targets.map((t) => t.id)).toEqual([
      'advisor-modal',
      'advisor-tab-next',
      'advisor-practice-btn',
    ]);

    // Closing manually via Esc / × during Sub-step C recovers cleanly back to Sub-step A (never stuck)
    tr = reduceTutorial(tr.state, { type: 'ADVISOR_CLOSED' });
    expect(tr.state.stepIndex).toBe(11);
    expect(tr.state.advisorSubStep).toBe('prompt');
    expect(resolveTutorialStepCue(tr.state, baseLiveCtx)?.subStep).toBe('advisor-A');

    // Re-opening -> B -> C -> Next closes CraftAdvisorModal cleanly and advances to Monte Carlo & Appearance
    tr = reduceTutorial(tr.state, { type: 'ADVISOR_OPENED' });
    tr = reduceTutorial(tr.state, { type: 'NEXT_STEP' });
    expect(tr.state.advisorSubStep).toBe('next-practice');
    tr = reduceTutorial(tr.state, { type: 'NEXT_STEP' });
    expect(tr.closeCraftAdvisor).toBe(true);
    expect(tr.state.stepIndex).toBe(12);

    // Step 13: Monte Carlo + Appearance (dual simultaneous arrows!)
    const step13 = resolveTutorialStepCue(tr.state, baseLiveCtx);
    expect(step13?.stepId).toBe('montecarlo-appearance');
    expect(step13?.targets.map((t) => ({ id: t.id, arrow: t.arrow }))).toEqual([
      { id: 'monte-carlo', arrow: true },
      { id: 'topbar-appearance', arrow: true },
    ]);
    tr = reduceTutorial(tr.state, { type: 'NEXT_STEP' });
    expect(tr.state.stepIndex).toBe(13);

    // Step 14 (Final): Feedback + Golden ? (dual simultaneous arrows!)
    const step14 = resolveTutorialStepCue(tr.state, baseLiveCtx);
    expect(step14?.stepNumber).toBe(TUTORIAL_TOTAL_STEPS);
    expect(step14?.totalSteps).toBe(14);
    expect(step14?.isFinalStep).toBe(true);
    expect(step14?.targets.map((t) => ({ id: t.id, arrow: t.arrow }))).toEqual([
      { id: 'topbar-feedback', arrow: true },
      { id: 'topbar-help', arrow: true },
    ]);

    tr = reduceTutorial(tr.state, { type: 'FINISH_TUTORIAL' });
    expect(tr.state.phase).toBe('idle');
    expect(tr.markSeen).toBe(true);
    expect(tr.restoreSnapshot?.item?.name).toBe('Dread Cloak');
    expect(tr.restoreSnapshot?.spent.alchemy).toBe(3);
  });

  it('skips cleanly from Craft Advisor Sub-step A when user presses Next without opening the modal, and recovers if closed via Esc during Sub-step B', () => {
    let tr = reduceTutorial(INITIAL_TUTORIAL_STATE, { type: 'START_TUTORIAL', snapshot: mockSnapshot });
    // Jump to Craft Advisor step (index 11)
    tr = {
      ...tr,
      state: { ...tr.state, stepIndex: 11, advisorSubStep: 'prompt' },
    };

    // Esc during Sub-step B recovers back to Sub-step A
    tr = reduceTutorial(tr.state, { type: 'ADVISOR_OPENED' });
    expect(tr.state.advisorSubStep).toBe('routes');
    tr = reduceTutorial(tr.state, { type: 'ADVISOR_CLOSED' });
    expect(tr.state.stepIndex).toBe(11);
    expect(tr.state.advisorSubStep).toBe('prompt');

    // Pressing Next in Sub-step A skips cleanly to Monte Carlo & Appearance (index 12)
    tr = reduceTutorial(tr.state, { type: 'NEXT_STEP' });
    expect(tr.state.stepIndex).toBe(12);
    expect(resolveTutorialStepCue(tr.state, baseLiveCtx)?.stepId).toBe('montecarlo-appearance');
  });

  it('skips cleanly mid-tutorial, shows golden ? callout, marks seen, and restores original snapshot', () => {
    let tr = reduceTutorial(INITIAL_TUTORIAL_STATE, { type: 'START_TUTORIAL', snapshot: mockSnapshot });
    tr = reduceTutorial(tr.state, { type: 'NEXT_STEP' });
    expect(tr.state.stepIndex).toBe(1);

    tr = reduceTutorial(tr.state, { type: 'SKIP_TUTORIAL' });
    expect(tr.state.phase).toBe('skipped-callout');
    expect(tr.markSeen).toBe(true);
    expect(tr.restoreSnapshot?.item?.uid).toBe('orig-item-1');

    tr = reduceTutorial(tr.state, { type: 'DISMISS_SKIP_CALLOUT' });
    expect(tr.state.phase).toBe('idle');
  });

  it('persists tutorial seen flag and places multi-target cards without overlapping spotlight targets', () => {
    const map = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };
    expect(readTutorialSeen(fakeStorage)).toBe(false);
    writeTutorialSeen(fakeStorage);
    expect(map.get(TUTORIAL_SEEN_KEY)).toBe('1');
    expect(readTutorialSeen(fakeStorage)).toBe(true);

    const layout = computeArrowAndCardLayout({ left: 1756, top: 17, width: 30, height: 30 }, 1920, 1080);
    expect(layout.side).toBe('bottom');
    expect(layout.cardY).toBeGreaterThan(64);
    expect(layout.cardX).toBeGreaterThanOrEqual(16);
    expect(layout.cardX + 356).toBeLessThanOrEqual(1920 - 16);

    const cardPos = computeCardPlacementForTargets(
      [
        { left: 1500, top: 960, width: 390, height: 80 },
        { left: 1780, top: 18, width: 110, height: 30 },
      ],
      1920,
      1080,
    );
    expect(cardPos.x).toBeGreaterThanOrEqual(16);
    expect(cardPos.y).toBeGreaterThanOrEqual(16);
  });

  it('builds humorous CoW outcome messages across all branches in both EN and ES', () => {
    const oldLife: TutorialModSnapshot = {
      text: { en: '+40 to maximum Life', es: '+40 a la vida máxima' },
      statId: 'base_maximum_life',
      value: 40,
      min: 30,
      max: 50,
    };
    const worseLife: TutorialModSnapshot = {
      text: { en: '+35 to maximum Life', es: '+35 a la vida máxima' },
      statId: 'base_maximum_life',
      value: 35,
      min: 30,
      max: 50,
    };
    const equalLife: TutorialModSnapshot = { ...oldLife };
    const betterLife: TutorialModSnapshot = {
      text: { en: '+48 to maximum Life', es: '+48 a la vida máxima' },
      statId: 'base_maximum_life',
      value: 48,
      min: 30,
      max: 50,
    };
    const diffLow: TutorialModSnapshot = {
      text: { en: '+12% to Chaos Resistance', es: '+12% a la resistencia al caos' },
      statId: 'base_chaos_damage_resistance_%',
      value: 12,
      min: 10,
      max: 20,
    };
    const diffHigh: TutorialModSnapshot = {
      text: { en: '+19% to Chaos Resistance', es: '+19% a la resistencia al caos' },
      statId: 'base_chaos_damage_resistance_%',
      value: 19,
      min: 10,
      max: 20,
    };
    const diffFixed: TutorialModSnapshot = {
      text: { en: 'Grants Skill: Withering Presence', es: 'Otorga la habilidad: Presencia marchitante' },
      statId: 'granted_skill',
      value: 1,
      min: 1,
      max: 1,
    };

    // Branch 1: Same stat — new <= old
    const sameWorseEn = buildCowTutorialOutcomeMessage(oldLife, worseLife, 'en');
    const sameWorseEs = buildCowTutorialOutcomeMessage(oldLife, equalLife, 'es');
    expect(sameWorseEn.branch).toBe('same-worse');
    expect(sameWorseEn.fullMessage).toContain('+40 to maximum Life');
    expect(sameWorseEn.fullMessage).toContain('+35 to maximum Life');
    expect(sameWorseEn.joke).toContain('average PoE player luck');
    expect(sameWorseEs.branch).toBe('same-worse');
    expect(sameWorseEs.joke).toContain('jugador promedio de PoE');

    // Branch 1: Same stat — new > old
    const sameBetterEn = buildCowTutorialOutcomeMessage(oldLife, betterLife, 'en');
    const sameBetterEs = buildCowTutorialOutcomeMessage(oldLife, betterLife, 'es');
    expect(sameBetterEn.branch).toBe('same-better');
    expect(sameBetterEn.joke).toContain('league RNG');
    expect(sameBetterEs.branch).toBe('same-better');
    expect(sameBetterEs.joke).toContain('toda tu suerte de la liga');

    // Branch 2: Different stat — low roll (<= 50%)
    const lowEn = buildCowTutorialOutcomeMessage(oldLife, diffLow, 'en');
    const lowEs = buildCowTutorialOutcomeMessage(oldLife, diffLow, 'es');
    expect(lowEn.branch).toBe('diff-low');
    expect(lowEn.joke).toContain('low end');
    expect(lowEs.branch).toBe('diff-low');
    expect(lowEs.joke).toContain('parte baja del rango');

    // Branch 2: Different stat — high roll (> 50%)
    const highEn = buildCowTutorialOutcomeMessage(oldLife, diffHigh, 'en');
    const highEs = buildCowTutorialOutcomeMessage(oldLife, diffHigh, 'es');
    expect(highEn.branch).toBe('diff-high');
    expect(highEn.joke).toContain('top of the roll');
    expect(highEs.branch).toBe('diff-high');
    expect(highEs.joke).toContain('más alto del rango');

    // Branch 2: Different stat — fixed value (no variable range)
    const fixedEn = buildCowTutorialOutcomeMessage(oldLife, diffFixed, 'en');
    const fixedEs = buildCowTutorialOutcomeMessage(oldLife, diffFixed, 'es');
    expect(fixedEn.branch).toBe('diff-fixed');
    expect(fixedEn.joke.length).toBeGreaterThan(10);
    expect(fixedEs.branch).toBe('diff-fixed');
    expect(fixedEs.joke.length).toBeGreaterThan(10);
  });
});
