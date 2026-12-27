import { beforeEach, describe, expect, it } from 'vitest';
import type { CraftRoute } from '../lib/craft-advisor';
import type { Item } from '../lib/data/types';
import { useUI } from './useUI';

const mockItem: Item = {
  uid: 'mock-1',
  baseId: 'base-1',
  classSlug: 'one-hand-sword',
  ilvl: 82,
  rarity: 'magic',
  corrupted: false,
  mirrored: false,
  quality: 0,
  sockets: 0,
  socketedAugments: [],
  affixLimits: { prefix: 3, suffix: 3 },
  implicits: [],
  corruptedImplicits: [],
  prefixes: [],
  suffixes: [],
  patch: '1.0.1.2.2',
};

const mockRoute: CraftRoute = {
  id: 'recommended',
  titleKey: 'advisor.route.recommended.title',
  badgeKey: 'advisor.route.recommended.badge',
  summaryKey: 'advisor.route.recommended.summary',
  practiceItem: mockItem,
  steps: [
    {
      id: 'rec-base-fractured',
      stepNumber: 1,
      stepKind: 'base',
      titleKey: 'advisor.step.baseFractured.title',
      whyKey: 'advisor.step.baseFractured.why',
      tools: [],
      highlightTargets: [],
    },
    {
      id: 'rec-essence-anchor',
      stepNumber: 2,
      stepKind: 'essence',
      titleKey: 'advisor.step.essenceAnchor.title',
      whyKey: 'advisor.step.essenceAnchor.whyMagic',
      tools: [],
      highlightTargets: [
        {
          id: 'essence:ess_greater_life',
          kind: 'essence',
          key: 'ess_greater_life',
          tab: 'essences',
          subTier: 'greater',
        },
      ],
      essenceKey: 'ess_greater_life',
      essenceTier: 'greater',
      essenceMode: 'upgrade_magic',
    },
    {
      id: 'rec-fill-exalted',
      stepNumber: 3,
      stepKind: 'fill-affixes',
      titleKey: 'advisor.step.fillExalted.title',
      whyKey: 'advisor.step.fillExalted.why',
      tools: [],
      highlightTargets: [{ id: 'orb:exalted', kind: 'orb', key: 'exalted', tab: 'orbs' }],
    },
  ],
};

describe('useUI cumulative highlights (new + Divine changed) & hover dismissal', () => {
  beforeEach(() => {
    useUI.getState().clearModHighlights();
  });

  it('accumulates newly added mods across multiple consecutive Exalted Orbs without wiping earlier ones', () => {
    useUI.getState().addModHighlights(['ex1'], 'new');
    useUI.getState().addModHighlights(['ex2'], 'new');
    expect(useUI.getState().modHighlights).toEqual({ ex1: 'new', ex2: 'new' });

    // Hovering over ex1 dismisses ONLY ex1; ex2 stays glowing
    useUI.getState().dismissModHighlight('ex1');
    expect(useUI.getState().modHighlights).toEqual({ ex2: 'new' });
  });

  it('tracks Divine Orb changed mods distinctly and prunes deleted mods on Chaos/Annul', () => {
    useUI.getState().addModHighlights(['m1', 'm2'], 'new');
    useUI.getState().addModHighlights(['m3'], 'changed');
    expect(useUI.getState().modHighlights).toEqual({ m1: 'new', m2: 'new', m3: 'changed' });

    // Simulate m2 removed by Annulment
    useUI.getState().pruneModHighlights(new Set(['m1', 'm3']));
    expect(useUI.getState().modHighlights).toEqual({ m1: 'new', m3: 'changed' });

    // Hover m3 dismisses only m3
    useUI.getState().dismissModHighlight('m3');
    expect(useUI.getState().modHighlights).toEqual({ m1: 'new' });

    // Undo / base change clears all
    useUI.getState().clearModHighlights();
    expect(useUI.getState().modHighlights).toEqual({});
  });

  it('auto-checks Step 1 on practice start, keeps Step 1 checked on Failed base reset, handles tray jumps, and clears highlights on close', () => {
    useUI.getState().startPracticePlan({
      routeId: 'recommended',
      routeTitleKey: mockRoute.titleKey,
      targetName: 'Horror Beak — Arming Longsword',
      optimalIlvl: 82,
      targetItem: mockItem,
      originalRoute: mockRoute,
      practiceItemTemplate: mockItem,
      steps: mockRoute.steps,
    });

    const p1 = useUI.getState().practicePlan!;
    expect(p1.checkedIds['rec-base-fractured']).toBe(true);
    expect(p1.checkedIds['rec-essence-anchor']).toBeUndefined();

    // Clicking active step jumps CurrencyTray to Essences tab
    useUI.getState().requestTrayJump({
      tab: 'essences',
      subTier: 'greater',
      targetId: 'essence:ess_greater_life',
    });
    expect(useUI.getState().trayTab).toBe('essences');
    expect(useUI.getState().trayJumpRequest?.targetId).toBe('essence:ess_greater_life');

    // Mark step 2 done, then trigger deviation, then click Failed base -> new base
    useUI.getState().markPracticeStepsDone(['rec-essence-anchor']);
    expect(useUI.getState().practicePlan?.checkedIds['rec-essence-anchor']).toBe(true);

    useUI.getState().setPracticeDeviation({
      status: 'deviated',
      reasonKey: 'advisor.deviation.reason.unexpectedTool',
    });
    expect(useUI.getState().practicePlan?.deviation?.status).toBe('deviated');

    useUI.getState().resetPracticeAttempt();
    const afterReset = useUI.getState().practicePlan!;
    expect(afterReset.attemptCount).toBe(2);
    expect(afterReset.checkedIds['rec-base-fractured']).toBe(true);
    expect(afterReset.checkedIds['rec-essence-anchor']).toBeUndefined();
    expect(afterReset.deviation).toBeNull();
    expect(afterReset.adapted).toBe(false);

    // Closing guide turns off practicePlan & jump requests cleanly
    useUI.getState().clearPracticePlan();
    expect(useUI.getState().practicePlan).toBeNull();
    expect(useUI.getState().trayJumpRequest).toBeNull();
  });
});
