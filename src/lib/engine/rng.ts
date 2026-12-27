/**
 * Serializable Mulberry32 PRNG for reproducible crafting and undo/redo determinism.
 */
export type RngState = number;

export function nextFloat(state: RngState): { value: number; state: RngState } {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = Math.imul(next ^ (next >>> 15), 1 | next);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, state: next };
}

export function nextInt(state: RngState, min: number, max: number): { value: number; state: RngState } {
  if (max <= min) return { value: min, state };
  const r = nextFloat(state);
  return { value: min + Math.floor(r.value * (max - min + 1)), state: r.state };
}

export function pickUniform<T>(state: RngState, items: readonly T[]): { item: T; index: number; state: RngState } {
  const r = nextInt(state, 0, items.length - 1);
  return { item: items[r.value], index: r.value, state: r.state };
}

export function pickWeighted<T>(
  state: RngState,
  items: readonly T[],
  getWeight: (item: T) => number,
): { item: T; index: number; state: RngState } {
  let total = 0;
  for (const item of items) {
    total += Math.max(0, getWeight(item));
  }
  if (total <= 0) {
    return pickUniform(state, items);
  }
  const r = nextFloat(state);
  let target = r.value * total;
  for (let i = 0; i < items.length; i++) {
    target -= Math.max(0, getWeight(items[i]));
    if (target <= 0) {
      return { item: items[i], index: i, state: r.state };
    }
  }
  return { item: items[items.length - 1], index: items.length - 1, state: r.state };
}

export function createSeedFromTime(): RngState {
  return (Date.now() ^ 0x9e3779b9) >>> 0;
}
