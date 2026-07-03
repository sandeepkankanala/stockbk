import type { OhlcvBar } from '../types/index.js';

/**
 * After FTT: count fall-backs to buy that follow a +target re-hit.
 * 0 = FTT → fallback to buy but never hit target again (or hit target but never fell again).
 * 1+ = each time price hits target after a fallback, then falls to buy again.
 */
export function countPullbackCycles(
  bars: OhlcvBar[],
  buyPrice: number,
  targetPrice: number,
  fttDate: string
): number {
  let pbCount = 0;
  let pastFirstFallback = false;
  let targetHitSinceFallback = false;

  for (const bar of bars) {
    if (bar.date <= fttDate) continue;

    if (bar.low <= buyPrice) {
      if (targetHitSinceFallback) {
        pbCount += 1;
        targetHitSinceFallback = false;
      }
      pastFirstFallback = true;
    }

    if (pastFirstFallback && bar.high >= targetPrice) {
      targetHitSinceFallback = true;
    }
  }

  return pbCount;
}
