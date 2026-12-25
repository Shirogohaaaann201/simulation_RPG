/**
 * Deterministic Mulberry32 PRNG operating purely on a uint32 integer state.
 * Safe for full JSON serialization and replay reproducibility.
 */
export interface RngResult<T> {
  value: T;
  nextState: number;
}

export function normalizeSeed(seed: number): number {
  const n = Math.floor(seed) >>> 0;
  return n === 0 ? 0x9e3779b9 : n;
}

export function nextFloat(rngState: number): RngResult<number> {
  let t = (rngState + 0x6d2b79f5) | 0;
  const nextState = t >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState };
}

export function nextInt(rngState: number, maxExclusive: number): RngResult<number> {
  if (maxExclusive <= 1) {
    const r = nextFloat(rngState);
    return { value: 0, nextState: r.nextState };
  }
  const r = nextFloat(rngState);
  return { value: Math.floor(r.value * maxExclusive), nextState: r.nextState };
}

export function pickOne<T>(rngState: number, list: readonly T[]): RngResult<T> {
  const r = nextInt(rngState, list.length);
  return { value: list[r.value], nextState: r.nextState };
}

export function shuffle<T>(rngState: number, list: readonly T[]): RngResult<T[]> {
  const copy = [...list];
  let state = rngState;
  for (let i = copy.length - 1; i > 0; i--) {
    const r = nextInt(state, i + 1);
    state = r.nextState;
    const tmp = copy[i];
    copy[i] = copy[r.value];
    copy[r.value] = tmp;
  }
  return { value: copy, nextState: state };
}
