import { beforeEach, describe, expect, it } from 'vitest';
import { useUI } from './useUI';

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
});
