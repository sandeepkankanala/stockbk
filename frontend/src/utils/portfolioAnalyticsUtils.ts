import type { MarketRegime, RegimeAnalysisResponse, StrategyRegimeStats } from '../types';

const REGIMES: MarketRegime[] = ['BULL', 'BEAR', 'SIDEWAYS', 'RECOVERY'];

export interface StrategyHealthSummary {
  totalTrades: number;
  winRatePct: number;
  avgHoldingDays: number;
  activePositions: number;
}

export interface StrategyOverallSummary {
  strategy: 'Primary' | 'Pullback';
  trades: number;
  winRatePct: number;
  avgReturnPct: number;
  avgHoldingDays: number;
}

function aggregateRegimeStats(
  byRegime: Record<MarketRegime, StrategyRegimeStats>
): StrategyRegimeStats {
  let trades = 0;
  let wins = 0;
  let losses = 0;
  let open = 0;
  let returnSum = 0;
  let returnCount = 0;
  let holdingSum = 0;
  let holdingCount = 0;

  for (const r of REGIMES) {
    const s = byRegime[r];
    trades += s.trades;
    wins += s.wins;
    losses += s.losses;
    open += s.open;
    if (s.trades > 0) {
      returnSum += s.avgReturnPct * s.trades;
      returnCount += s.trades;
      holdingSum += s.avgHoldingDays * s.trades;
      holdingCount += s.trades;
    }
  }

  return {
    trades,
    wins,
    losses,
    open,
    winRatePct: trades > 0 ? Math.round((wins / trades) * 10000) / 100 : 0,
    lossRatePct: trades > 0 ? Math.round((losses / trades) * 10000) / 100 : 0,
    avgGainPct: 0,
    avgLossPct: 0,
    avgHoldingDays: holdingCount > 0 ? Math.round((holdingSum / holdingCount) * 10) / 10 : 0,
    avgReturnPct: returnCount > 0 ? Math.round((returnSum / returnCount) * 100) / 100 : 0,
    medianReturnPct: 0,
    profitFactor: null,
    expectancyPct: 0,
    maxDrawdownPct: 0,
    largestWinnerPct: 0,
    largestLoserPct: 0,
    avgDaysToTarget: null,
    avgDaysToStopLoss: null,
    avgCashUtilizationPct: 0,
  };
}

export function buildStrategyHealth(analysis: RegimeAnalysisResponse): StrategyHealthSummary {
  const primary = aggregateRegimeStats(analysis.strategyByRegime);
  const activePositions = analysis.chartData.activePositions.at(-1)?.count ?? primary.open;

  return {
    totalTrades: analysis.summary.totalTrades,
    winRatePct: primary.winRatePct,
    avgHoldingDays: primary.avgHoldingDays,
    activePositions,
  };
}

export function buildStrategyComparisonOverall(
  analysis: RegimeAnalysisResponse
): { primary: StrategyOverallSummary; pullback: StrategyOverallSummary; better: 'Primary' | 'Pullback' | 'Tie' } {
  const primaryStats = aggregateRegimeStats(analysis.strategyByRegime);
  const pullbackByRegime = Object.fromEntries(
    REGIMES.map((r) => [r, analysis.strategyComparison.find((c) => c.regime === r)?.pullback])
  ) as Record<MarketRegime, StrategyRegimeStats | undefined>;

  let pbTrades = 0;
  let pbWins = 0;
  let pbReturnSum = 0;
  let pbHoldingSum = 0;
  for (const r of REGIMES) {
    const s = pullbackByRegime[r];
    if (!s) continue;
    pbTrades += s.trades;
    pbWins += s.wins;
    pbReturnSum += s.avgReturnPct * s.trades;
    pbHoldingSum += s.avgHoldingDays * s.trades;
  }

  const primary: StrategyOverallSummary = {
    strategy: 'Primary',
    trades: primaryStats.trades,
    winRatePct: primaryStats.winRatePct,
    avgReturnPct: primaryStats.avgReturnPct,
    avgHoldingDays: primaryStats.avgHoldingDays,
  };

  const pullback: StrategyOverallSummary = {
    strategy: 'Pullback',
    trades: pbTrades,
    winRatePct: pbTrades > 0 ? Math.round((pbWins / pbTrades) * 10000) / 100 : 0,
    avgReturnPct: pbTrades > 0 ? Math.round((pbReturnSum / pbTrades) * 100) / 100 : 0,
    avgHoldingDays: pbTrades > 0 ? Math.round((pbHoldingSum / pbTrades) * 10) / 10 : 0,
  };

  const pScore = primary.avgReturnPct * primary.trades;
  const pbScore = pullback.avgReturnPct * pullback.trades;
  let better: 'Primary' | 'Pullback' | 'Tie' = 'Tie';
  if (pScore > pbScore * 1.05) better = 'Primary';
  else if (pbScore > pScore * 1.05) better = 'Pullback';

  return { primary, pullback, better };
}

export function formatDisplayDate(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatPrice(n: number): string {
  return n.toLocaleString('en-IN');
}
