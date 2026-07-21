import type {
  FslRecoveryPath,
  OhlcvBar,
  PullbackCycleEvent,
  SameDayHitMode,
} from '../types/index.js';
import { diffDays } from '../utils/dateParser.js';
import { findFirstHitAfterDate } from './stoplossAnalysis.js';

function findPullbackToBuyAfter(
  bars: OhlcvBar[],
  afterDate: string,
  buyPrice: number
): string | null {
  for (const bar of bars) {
    if (bar.date <= afterDate) continue;
    if (bar.low <= buyPrice) return bar.date;
  }
  return null;
}

function buildCycle(
  bars: OhlcvBar[],
  cycleNumber: 1 | 2,
  targetDate: string,
  buyPrice: number,
  targetPrice: number,
  stoplossPrice: number,
  sameDayHitMode: SameDayHitMode
): PullbackCycleEvent | null {
  const pullbackDate = findPullbackToBuyAfter(bars, targetDate, buyPrice);
  if (!pullbackDate) return null;

  const afterPullback = findFirstHitAfterDate(
    bars,
    pullbackDate,
    targetPrice,
    stoplossPrice,
    sameDayHitMode
  );

  return {
    cycleNumber,
    targetDate,
    pullbackDate,
    result: afterPullback.firstHit ?? 'OPEN',
    resultDate: afterPullback.date,
    daysFromPullback:
      afterPullback.date != null ? diffDays(pullbackDate, afterPullback.date) : null,
  };
}

/**
 * Authoritative FTT → pullback cycles.
 * A second cycle exists only when cycle 1 reaches target and later falls to buy again.
 * Event scans start strictly after each triggering date.
 */
export function analyzePullbackCycles(
  bars: OhlcvBar[],
  firstHit: 'TARGET' | 'STOPLOSS' | null,
  firstTargetDate: string | null,
  buyPrice: number,
  targetPrice: number,
  stoplossPrice: number,
  sameDayHitMode: SameDayHitMode
): PullbackCycleEvent[] {
  if (firstHit !== 'TARGET' || !firstTargetDate) return [];

  const first = buildCycle(
    bars,
    1,
    firstTargetDate,
    buyPrice,
    targetPrice,
    stoplossPrice,
    sameDayHitMode
  );
  if (!first) return [];

  const cycles = [first];
  if (first.result !== 'TARGET' || !first.resultDate) return cycles;

  const second = buildCycle(
    bars,
    2,
    first.resultDate,
    buyPrice,
    targetPrice,
    stoplossPrice,
    sameDayHitMode
  );
  if (second) cycles.push(second);
  return cycles;
}

/**
 * Negative path: first FSL → recover to buy → any later target → any later FSL.
 * All scans start strictly after the previous event date.
 */
export function analyzeFslRecoveryPath(
  bars: OhlcvBar[],
  firstHit: 'TARGET' | 'STOPLOSS' | null,
  fslDate: string | null,
  buyPrice: number,
  targetPrice: number,
  stoplossPrice: number
): FslRecoveryPath | null {
  if (firstHit !== 'STOPLOSS' || !fslDate) return null;

  const recoveryDate =
    bars.find((bar) => bar.date > fslDate && bar.high >= buyPrice)?.date ?? null;
  const targetAfterRecoveryDate =
    recoveryDate != null
      ? bars.find((bar) => bar.date > recoveryDate && bar.high >= targetPrice)?.date ?? null
      : null;
  const fslAfterRecoveryTargetDate =
    targetAfterRecoveryDate != null
      ? bars.find(
          (bar) => bar.date > targetAfterRecoveryDate && bar.low <= stoplossPrice
        )?.date ?? null
      : null;

  return {
    fslDate,
    recoveryDate,
    targetAfterRecovery: targetAfterRecoveryDate != null,
    targetAfterRecoveryDate,
    fslAfterRecoveryTarget: fslAfterRecoveryTargetDate != null,
    fslAfterRecoveryTargetDate,
  };
}
