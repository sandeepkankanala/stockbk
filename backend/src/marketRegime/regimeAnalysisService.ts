import type { TradeResult, BacktestConfig } from '../types/index.js';
import { yahooFinanceService } from '../services/yahooFinanceService.js';
import { classifyMarketRegimes, lookupRegime } from './regimeClassifier.js';
import { DEFAULT_REGIME_THRESHOLDS, parseRegimeThresholds } from './regimeConfig.js';
import {
  REGIMES,
  buildMonthlyRegimeStats,
  buildPortfolioRegimeStats,
  buildStrategyComparison,
  buildStrategyRegimeStats,
  generateRegimeInsights,
  tagTradesWithRegime,
} from './regimeMetrics.js';
import type {
  MarketRegime,
  RegimeAnalysisResponse,
  RegimeDay,
  RegimeThresholds,
} from './types.js';

function buildChartData(
  trades: TradeResult[],
  regimeDays: RegimeDay[],
  tagged: ReturnType<typeof tagTradesWithRegime>,
  investmentAmount: number,
  targetPct: number
) {
  const equityByRegime = Object.fromEntries(
    REGIMES.map((r) => [r, [] as Array<{ date: string; value: number }>])
  ) as Record<MarketRegime, Array<{ date: string; value: number }>>;

  let cum = 0;
  for (const t of trades) {
    if (!t.buyDate || t.result === 'NO_BREAKOUT' || t.result === 'ERROR') continue;
    const tg = tagged.find((x) => x.symbol === t.symbol && x.minDate === t.minDate && !x.isPullback);
    if (!tg) continue;
    const ret =
      t.result === 'TARGET' ? targetPct : t.result === 'STOPLOSS' ? -targetPct : t.pctFromBuyPrice ?? 0;
    cum += (investmentAmount * ret) / 100;
    equityByRegime[tg.marketRegime].push({ date: t.buyDate, value: round(cum) });
  }

  const niftyBase = regimeDays[0]?.close ?? 1;
  const portfolioVsNifty = regimeDays.map((d, i) => ({
    date: d.date,
    niftyPct: round(((d.close / niftyBase) - 1) * 100),
    portfolioPct: equityByRegime.BULL.length
      ? round((i / regimeDays.length) * (cum / Math.max(investmentAmount, 1)) * 100)
      : 0,
  }));

  let peak = 0;
  let cumPct = 0;
  const drawdownCurve = regimeDays.map((d) => {
    cumPct = ((d.close / niftyBase) - 1) * 100;
    if (cumPct > peak) peak = cumPct;
    return { date: d.date, drawdownPct: round(Math.max(0, peak - cumPct)) };
  });

  const monthlyHeatmap = tagged
    .filter((t) => !t.isPullback)
    .map((t) => ({
      month: t.buyDate.slice(0, 7),
      regime: t.marketRegime,
      returnPct: t.returnPercent ?? 0,
    }));

  const cashUtilization: Array<{ date: string; utilizationPct: number }> = [];
  const activePositions: Array<{ date: string; count: number }> = [];
  const open: Array<{ buy: string; exit: string | null }> = [];

  for (const t of trades) {
    if (!t.buyDate) continue;
    open.push({ buy: t.buyDate, exit: t.resultDate ?? t.firstHitDate ?? null });
  }

  for (const d of regimeDays) {
    const active = open.filter((p) => p.buy <= d.date && (!p.exit || p.exit >= d.date)).length;
    activePositions.push({ date: d.date, count: active });
    const util = Math.min(100, (active * investmentAmount) / (investmentAmount * 10) * 100);
    cashUtilization.push({ date: d.date, utilizationPct: round(util) });
  }

  return {
    equityByRegime,
    portfolioVsNifty,
    drawdownCurve,
    monthlyHeatmap,
    cashUtilization,
    activePositions,
    winRateByRegime: REGIMES.map((regime) => ({
      regime,
      winRatePct: 0,
    })),
    profitFactorByRegime: REGIMES.map((regime) => ({
      regime,
      profitFactor: 0,
    })),
    holdingPeriodDistribution: trades
      .filter((t) => t.days != null)
      .reduce(
        (acc, t) => {
          const d = t.days!;
          const bucket =
            d <= 30 ? '0-30d' : d <= 90 ? '31-90d' : d <= 180 ? '91-180d' : '180d+';
          acc[bucket] = (acc[bucket] ?? 0) + 1;
          return acc;
        },
        {} as Record<string, number>
      ),
  };
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function analyzeMarketRegime(
  trades: TradeResult[],
  config: BacktestConfig,
  thresholdsInput?: unknown
): Promise<RegimeAnalysisResponse> {
  const thresholds: RegimeThresholds = thresholdsInput
    ? parseRegimeThresholds(thresholdsInput)
    : DEFAULT_REGIME_THRESHOLDS;

  const buyDates = trades
    .map((t) => t.buyDate)
    .filter((d): d is string => Boolean(d))
    .sort();
  const startDate =
    buyDates.length > 0
      ? `${buyDates[0]!.slice(0, 4)}-${String(Number(buyDates[0]!.slice(5, 7)) - 1).padStart(2, '0')}-01`
      : '2004-01-01';

  const fetchStart = new Date(startDate);
  fetchStart.setFullYear(fetchStart.getFullYear() - 2);
  const fetchStartIso = fetchStart.toISOString().slice(0, 10);

  const { bars } = await yahooFinanceService.fetchHistoricalData('^NSEI', fetchStartIso);
  const regimeDays = classifyMarketRegimes(bars, thresholds);
  const tagged = tagTradesWithRegime(trades, regimeDays, lookupRegime);

  const targetPct = config.targetPercent;
  const stopPct = config.stoplossPercent;
  const investmentAmount = config.investmentAmount;

  const strategyByRegime = Object.fromEntries(
    REGIMES.map((r) => [
      r,
      buildStrategyRegimeStats(trades, r, tagged, false, targetPct, stopPct, investmentAmount),
    ])
  ) as Record<MarketRegime, ReturnType<typeof buildStrategyRegimeStats>>;

  const pullbackByRegime = Object.fromEntries(
    REGIMES.map((r) => [
      r,
      buildStrategyRegimeStats(trades, r, tagged, true, targetPct, stopPct, investmentAmount),
    ])
  ) as Record<MarketRegime, ReturnType<typeof buildStrategyRegimeStats>>;

  const portfolioByRegime = Object.fromEntries(
    REGIMES.map((r) => [
      r,
      buildPortfolioRegimeStats(trades, r, tagged, investmentAmount, regimeDays),
    ])
  ) as Record<MarketRegime, ReturnType<typeof buildPortfolioRegimeStats>>;

  const monthlyStats = buildMonthlyRegimeStats(trades, tagged, regimeDays, investmentAmount);
  const strategyComparison = buildStrategyComparison(strategyByRegime, pullbackByRegime);
  const insights = generateRegimeInsights(strategyByRegime, portfolioByRegime, strategyComparison);

  const chartDataRaw = buildChartData(trades, regimeDays, tagged, investmentAmount, targetPct);
  const chartData = {
    ...chartDataRaw,
    winRateByRegime: REGIMES.map((regime) => ({
      regime,
      winRatePct: strategyByRegime[regime].winRatePct,
    })),
    profitFactorByRegime: REGIMES.map((regime) => ({
      regime,
      profitFactor: strategyByRegime[regime].profitFactor ?? 0,
    })),
    holdingPeriodDistribution: Object.entries(chartDataRaw.holdingPeriodDistribution).map(
      ([bucket, count]) => ({ bucket, count })
    ),
  };

  const regimeCounts = Object.fromEntries(REGIMES.map((r) => [r, 0])) as Record<
    MarketRegime,
    number
  >;
  for (const t of tagged.filter((x) => !x.isPullback)) {
    regimeCounts[t.marketRegime] += 1;
  }

  return {
    thresholds,
    regimeTimeline: regimeDays,
    taggedTrades: tagged,
    strategyByRegime,
    portfolioByRegime,
    monthlyStats,
    strategyComparison,
    insights,
    chartData,
    summary: {
      totalTrades: tagged.filter((t) => !t.isPullback).length,
      regimeCounts,
      dateRange: {
        from: regimeDays[0]?.date ?? '',
        to: regimeDays[regimeDays.length - 1]?.date ?? '',
      },
    },
  };
}
