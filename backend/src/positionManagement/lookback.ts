import type { TradeResult } from '../types/index.js';

export type PositionLookbackPeriod = '1y' | '3y' | '5y' | 'all';

export function buyLookbackCutoff(period: PositionLookbackPeriod): string | null {
  if (period === 'all') return null;
  const years = period === '1y' ? 1 : period === '3y' ? 3 : 5;
  const d = new Date();
  d.setFullYear(d.getFullYear() - years);
  return d.toISOString().slice(0, 10);
}

/** Keep trades whose breakout buy date falls within the lookback window. */
export function filterTradesByBuyLookback(
  results: TradeResult[],
  period: PositionLookbackPeriod
): TradeResult[] {
  const cutoff = buyLookbackCutoff(period);
  if (!cutoff) return results;
  return results.filter((r) => r.buyDate != null && r.buyDate >= cutoff);
}

export function parseLookbackPeriod(value: unknown): PositionLookbackPeriod {
  if (value === '1y' || value === '3y' || value === '5y' || value === 'all') return value;
  return 'all';
}

export function lookbackPeriodLabel(period: PositionLookbackPeriod): string {
  switch (period) {
    case '1y':
      return 'Last 1 year';
    case '3y':
      return 'Last 3 years';
    case '5y':
      return 'Last 5 years';
    default:
      return 'All time';
  }
}
