import type { MarketRegime, RegimeAnalysisResponse, TaggedTrade } from '../types';

export const REGIME_LABELS: Record<MarketRegime, string> = {
  BULL: 'Bull',
  BEAR: 'Bear',
  SIDEWAYS: 'Sideways',
  RECOVERY: 'Recovery',
};

export const REGIME_COLORS: Record<MarketRegime, string> = {
  BULL: '#22c55e',
  BEAR: '#ef4444',
  SIDEWAYS: '#94a3b8',
  RECOVERY: '#f59e0b',
};

export interface RegimeFilters {
  dateFrom: string;
  dateTo: string;
  regimes: MarketRegime[];
  strategyType: 'ALL' | 'PRIMARY' | 'PULLBACK';
  holdingMin: number | null;
  holdingMax: number | null;
  returnMin: number | null;
  returnMax: number | null;
}

export const DEFAULT_REGIME_FILTERS: RegimeFilters = {
  dateFrom: '',
  dateTo: '',
  regimes: ['BULL', 'BEAR', 'SIDEWAYS', 'RECOVERY'],
  strategyType: 'ALL',
  holdingMin: null,
  holdingMax: null,
  returnMin: null,
  returnMax: null,
};

export function filterTaggedTrades(trades: TaggedTrade[], filters: RegimeFilters): TaggedTrade[] {
  return trades.filter((t) => {
    if (filters.dateFrom && t.buyDate < filters.dateFrom) return false;
    if (filters.dateTo && t.buyDate > filters.dateTo) return false;
    if (!filters.regimes.includes(t.marketRegime)) return false;
    if (filters.strategyType === 'PRIMARY' && t.isPullback) return false;
    if (filters.strategyType === 'PULLBACK' && !t.isPullback) return false;
    if (filters.holdingMin != null && (t.days == null || t.days < filters.holdingMin)) return false;
    if (filters.holdingMax != null && (t.days == null || t.days > filters.holdingMax)) return false;
    if (filters.returnMin != null && (t.returnPercent == null || t.returnPercent < filters.returnMin)) {
      return false;
    }
    if (filters.returnMax != null && (t.returnPercent == null || t.returnPercent > filters.returnMax)) {
      return false;
    }
    return true;
  });
}

/** Downsample long series for chart rendering. */
export function downsampleSeries<T>(items: T[], maxPoints = 600): T[] {
  if (items.length <= maxPoints) return items;
  const step = Math.ceil(items.length / maxPoints);
  return items.filter((_, i) => i % step === 0 || i === items.length - 1);
}

export function buildRegimeSegments(timeline: RegimeAnalysisResponse['regimeTimeline']) {
  if (timeline.length === 0) return [];
  const segments: Array<{ start: string; end: string; regime: MarketRegime }> = [];
  let current = timeline[0]!;
  for (let i = 1; i < timeline.length; i++) {
    const day = timeline[i]!;
    if (day.regime !== current.regime) {
      segments.push({ start: current.date, end: timeline[i - 1]!.date, regime: current.regime });
      current = day;
    }
  }
  segments.push({
    start: current.date,
    end: timeline[timeline.length - 1]!.date,
    regime: current.regime,
  });
  return segments;
}

export function monthlyAverages(monthlyStats: RegimeAnalysisResponse['monthlyStats']) {
  const n = monthlyStats.length || 1;
  const sum = monthlyStats.reduce(
    (acc, row) => ({
      trades: acc.trades + row.trades,
      exits: acc.exits + row.exits,
      pullbacks: acc.pullbacks + row.pullbacks,
      newSignals: acc.newSignals + row.newSignals,
      avgPortfolioSize: acc.avgPortfolioSize + row.avgPortfolioSize,
      avgInvestedCapital: acc.avgInvestedCapital + row.avgInvestedCapital,
      avgIdleCash: acc.avgIdleCash + row.avgIdleCash,
    }),
    {
      trades: 0,
      exits: 0,
      pullbacks: 0,
      newSignals: 0,
      avgPortfolioSize: 0,
      avgInvestedCapital: 0,
      avgIdleCash: 0,
    }
  );
  return {
    avgTradesPerMonth: Math.round((sum.trades / n) * 100) / 100,
    avgExitsPerMonth: Math.round((sum.exits / n) * 100) / 100,
    avgPullbacksPerMonth: Math.round((sum.pullbacks / n) * 100) / 100,
    avgNewSignalsPerMonth: Math.round((sum.newSignals / n) * 100) / 100,
    avgPortfolioSize: Math.round((sum.avgPortfolioSize / n) * 100) / 100,
    avgInvestedCapital: Math.round(sum.avgInvestedCapital / n),
    avgIdleCash: Math.round(sum.avgIdleCash / n),
  };
}
