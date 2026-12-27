import { describe, expect, it } from 'vitest';
import type { BenchTutorialSnapshot } from '../../store/useBench';
import {
  computeArrowAndCardLayout,
  INITIAL_TUTORIAL_STATE,
  reduceTutorial,
  resolveTutorialStepCue,
  TUTORIAL_SEEN_KEY,
  TUTORIAL_TOTAL_STEPS,
  writeTutorialSeen,
  readTutorialSeen,
  type TutorialLiveContext,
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
  basePickerOpen: false,
  wellOfSoulsOpen: false,
  targetPickerOpen: false,
  comparisonOpen: false,
  importExportOpen: false,
  appearanceOpen: false,
};

describe('Interactive 10-step tutorial state machine', () => {
  it('completes all 10 steps including Well of Souls and Conquerors of Wraeclast and restores the original item snapshot', () => {
    let tr = reduceTutorial(INITIAL_TUTORIAL_STATE, { type: 'OPEN_WELCOME' });
    expect(tr.state.phase).toBe('welcome');

    tr = reduceTutorial(tr.state, { type: 'START_TUTORIAL', snapshot: mockSnapshot });
    expect(tr.state.phase).toBe('active');
    expect(tr.state.stepIndex).toBe(0);

    // Step 1: Base & iLvl — opening BasePicker pauses overlay, closing advances to Step 2
    tr = reduceTutorial(tr.state, { type: 'BASE_PICKER_OPENED' });
    expect(resolveTutorialStepCue(tr.state, { ...baseLiveCtx, basePickerOpen: true })?.pausedForModal).toBe(true);
    tr = reduceTutorial(tr.state, { type: 'BASE_PICKER_CLOSED' });
    expect(tr.state.stepIndex).toBe(1);

    // Step 2: Pick Orb of Alchemy
    expect(resolveTutorialStepCue(tr.state, baseLiveCtx)?.targetId).toBe('orb-alchemy');
    tr = reduceTutorial(tr.state, { type: 'HELD_ALCHEMY' });
    expect(tr.state.stepIndex).toBe(2);

    // Step 3: Apply Orb to ItemCard -> becomes Rare
    expect(resolveTutorialStepCue(tr.state, baseLiveCtx)?.targetId).toBe('item-card');
    tr = reduceTutorial(tr.state, { type: 'ITEM_BECAME_RARE' });
    expect(tr.state.stepIndex).toBe(3);

    // Step 4: Enable Usable only toggle
    expect(resolveTutorialStepCue(tr.state, baseLiveCtx)?.targetId).toBe('usable-only');
    tr = reduceTutorial(tr.state, { type: 'USABLE_ONLY_ENABLED' });
    expect(tr.state.stepIndex).toBe(4);

    // Step 5: Well of Souls (Leagues tab -> Bone -> ItemCard -> WellOfSoulsModal full pool -> 3 cards -> Desecrated revealed)
    expect(resolveTutorialStepCue(tr.state, { ...baseLiveCtx, trayTab: 'orbs' })?.targetId).toBe('tray-tab-leagues');
    expect(resolveTutorialStepCue(tr.state, { ...baseLiveCtx, trayTab: 'leagues' })?.targetId).toBe('tutorial-abyssal-bone');
    expect(
      resolveTutorialStepCue(tr.state, {
        ...baseLiveCtx,
        trayTab: 'leagues',
        heldTool: { kind: 'league', key: 'preserved_rib' },
        heldLeagueAction: 'desecrate',
      })?.targetId,
    ).toBe('item-card');
    expect(
      resolveTutorialStepCue(tr.state, {
        ...baseLiveCtx,
        trayTab: 'leagues',
        wellOfSoulsOpen: true,
      })?.targetId,
    ).toBe('well-full-pool');
    tr = reduceTutorial(tr.state, { type: 'MARK_WELL_POOL_SEEN' });
    expect(
      resolveTutorialStepCue(tr.state, {
        ...baseLiveCtx,
        trayTab: 'leagues',
        wellOfSoulsOpen: true,
      })?.targetId,
    ).toBe('well-options');
    tr = reduceTutorial(tr.state, { type: 'DESECRATED_REVEALED' });
    expect(tr.state.stepIndex).toBe(5);

    // Step 6: Conquerors of Wraeclast (CoW / Forgemark)
    expect(resolveTutorialStepCue(tr.state, { ...baseLiveCtx, trayTab: 'leagues' })?.targetId).toBe('tutorial-cow-item');
    expect(
      resolveTutorialStepCue(tr.state, {
        ...baseLiveCtx,
        trayTab: 'leagues',
        heldTool: { kind: 'league', key: 'bloodvial_eldra' },
        heldLeagueAction: 'bloodvial',
      })?.targetId,
    ).toBe('item-card');
    expect(
      resolveTutorialStepCue(tr.state, {
        ...baseLiveCtx,
        trayTab: 'leagues',
        targetPickerOpen: true,
      })?.targetId,
    ).toBe('target-mod-list');
    tr = reduceTutorial(tr.state, { type: 'COW_APPLIED' });
    expect(tr.state.stepIndex).toBe(6);

    // Step 7: ModPoolInspector
    expect(resolveTutorialStepCue(tr.state, baseLiveCtx)?.targetId).toBe('pool-inspector');
    tr = reduceTutorial(tr.state, { type: 'POOL_INTERACTED' });
    expect(tr.state.stepIndex).toBe(7);

    // Step 8: Simple/Advanced view & Compare
    expect(resolveTutorialStepCue(tr.state, baseLiveCtx)?.targetId).toBe('card-controls');
    tr = reduceTutorial(tr.state, { type: 'VIEW_MODE_TOGGLED' });
    expect(tr.state.stepIndex).toBe(8);

    // Step 9: Import modal
    expect(resolveTutorialStepCue(tr.state, baseLiveCtx)?.targetId).toBe('topbar-import');
    tr = reduceTutorial(tr.state, { type: 'IMPORT_OPENED' });
    tr = reduceTutorial(tr.state, { type: 'IMPORT_CLOSED' });
    expect(tr.state.stepIndex).toBe(9);

    // Step 10: Monte Carlo & Themes -> Finish restores snapshot & marks seen
    const finalCue = resolveTutorialStepCue(tr.state, baseLiveCtx);
    expect(finalCue?.stepNumber).toBe(TUTORIAL_TOTAL_STEPS);
    expect(finalCue?.isFinalStep).toBe(true);
    expect(finalCue?.targetId).toBe('monte-carlo');
    expect(finalCue?.secondaryTargetId).toBe('topbar-appearance');

    tr = reduceTutorial(tr.state, { type: 'FINISH_TUTORIAL' });
    expect(tr.state.phase).toBe('idle');
    expect(tr.markSeen).toBe(true);
    expect(tr.restoreSnapshot?.item?.name).toBe('Dread Cloak');
    expect(tr.restoreSnapshot?.spent.alchemy).toBe(3);
  });

  it('skips cleanly mid-tutorial, shows golden ? callout, marks seen, and restores original item snapshot', () => {
    let tr = reduceTutorial(INITIAL_TUTORIAL_STATE, { type: 'START_TUTORIAL', snapshot: mockSnapshot });
    tr = reduceTutorial(tr.state, { type: 'ILVL_CHANGED' });
    expect(tr.state.stepIndex).toBe(1);

    tr = reduceTutorial(tr.state, { type: 'SKIP_TUTORIAL' });
    expect(tr.state.phase).toBe('skipped-callout');
    expect(tr.markSeen).toBe(true);
    expect(tr.restoreSnapshot?.item?.uid).toBe('orig-item-1');

    tr = reduceTutorial(tr.state, { type: 'DISMISS_SKIP_CALLOUT' });
    expect(tr.state.phase).toBe('idle');
  });

  it('persists poe2_bench_tutorial_seen flag safely in storage and clamps arrow/card inside viewport', () => {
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
    expect(layout.cardX + 330).toBeLessThanOrEqual(1920 - 16);
  });
});
