import type { Learned, TripLeg } from './types';

/** Weight of the newest trip in the moving average. */
export const ALPHA = 0.25;
const HISTORY_LENGTH = 24;

export interface LearningUpdate {
  key: string;
  name: string;
  before: number | null;
  after: number;
  observed: number;
  n: number;
}

/** Folds observed delays into the per-corridor exponential moving average. Pure: returns a new map. */
export function learnFrom(learned: Learned, legs: TripLeg[]): { learned: Learned; updates: LearningUpdate[] } {
  const next: Learned = { ...learned };
  const updates: LearningUpdate[] = [];
  for (const leg of legs) {
    if (leg.mode === 'walk') continue;
    const old = next[leg.corridor];
    const ema = old ? old.ema + ALPHA * (leg.delay - old.ema) : leg.delay;
    const n = (old?.n ?? 0) + 1;
    next[leg.corridor] = { ema, n, name: leg.corridorName, mode: leg.mode, history: [...(old?.history ?? []), ema].slice(-HISTORY_LENGTH) };
    updates.push({ key: leg.corridor, name: leg.corridorName, before: old?.ema ?? null, after: ema, observed: leg.delay, n });
  }
  return { learned: next, updates };
}
