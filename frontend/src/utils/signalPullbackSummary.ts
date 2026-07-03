import type { BacktestConfig, TradeResult } from '../types';

/** Fallback PBcount from daily % path when backtest row lacks pullbackCycleCount. */
export function computePullbackCycleCount(
  trade: TradeResult,
  targetPercent: number
): number | null {
  if (trade.pullbackCycleCount != null) return trade.pullbackCycleCount;
  if (trade.firstHit !== 'TARGET' || !trade.targetHitDate || !trade.pricePath?.length) return null;

  let pbCount = 0;
  let pastFirstFallback = false;
  let targetHitSinceFallback = false;

  for (const pt of trade.pricePath) {
    if (pt.date <= trade.targetHitDate) continue;
    if (pt.pct <= 0) {
      if (targetHitSinceFallback) {
        pbCount += 1;
        targetHitSinceFallback = false;
      }
      pastFirstFallback = true;
    }
    if (pastFirstFallback && pt.pct >= targetPercent) {
      targetHitSinceFallback = true;
    }
  }
  return pbCount;
}

export function resolveTradePbCount(trade: TradeResult, config: BacktestConfig): number | null {
  return computePullbackCycleCount(trade, config.targetPercent);
}
