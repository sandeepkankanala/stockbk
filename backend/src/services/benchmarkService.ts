import type { PricePathPoint } from '../types/index.js';
import type { OhlcvBar } from '../types/index.js';
import { buildBenchmarkPath } from '../backtest/pricePathBuilder.js';
import { yahooFinanceService } from './yahooFinanceService.js';

export interface BenchmarkSeries {
  label: string;
  startDate: string;
  baseClose?: number | null;
  points: PricePathPoint[];
}

export interface NiftyBenchmarkResponse {
  benchmark: BenchmarkSeries | null;
  error: string | null;
  source: 'monthly' | 'daily' | null;
}

const NIFTY_SYMBOL = '^NSEI';

function seriesFromMonthlyBars(bars: OhlcvBar[], startDate: string): BenchmarkSeries | null {
  const fromStart = bars.filter((b) => b.date >= startDate.slice(0, 7));
  if (fromStart.length === 0) return null;

  const baseClose = fromStart[0]!.close;
  const points: PricePathPoint[] = fromStart.map((b) => ({
    date: b.date,
    close: b.close,
    pct: Math.round((b.close / baseClose - 1) * 10000) / 100,
  }));

  return {
    label: 'NIFTY 50',
    startDate,
    baseClose,
    points,
  };
}

async function fetchNifty50DailyBenchmark(startDate: string): Promise<BenchmarkSeries | null> {
  const { bars, error } = await yahooFinanceService.fetchHistoricalData(NIFTY_SYMBOL, startDate);
  if (error || bars.length === 0) return null;

  const points = buildBenchmarkPath(bars, startDate);
  if (points.length === 0) return null;

  const fromStart = bars.filter((b) => b.date >= startDate);
  const baseClose = fromStart[0]?.close ?? null;

  return {
    label: 'NIFTY 50',
    startDate,
    baseClose,
    points,
  };
}

export async function fetchNifty50Benchmark(startDate: string): Promise<NiftyBenchmarkResponse> {
  const monthly = await yahooFinanceService.fetchMonthlyForSymbol(NIFTY_SYMBOL, startDate, {
    preferBare: true,
  });
  if (!monthly.error && monthly.bars.length > 0) {
    const benchmark = seriesFromMonthlyBars(monthly.bars, startDate);
    if (benchmark) {
      return { benchmark, error: null, source: 'monthly' };
    }
  }

  const daily = await fetchNifty50DailyBenchmark(startDate);
  if (daily) {
    return { benchmark: daily, error: null, source: 'daily' };
  }

  return {
    benchmark: null,
    error: monthly.error ?? 'Could not load NIFTY 50 from Yahoo Finance',
    source: null,
  };
}

/** Re-fetch or enrich benchmark when stored points lack index close prices. */
export async function ensureBenchmarkWithPrices(
  series: BenchmarkSeries | null
): Promise<BenchmarkSeries | null> {
  if (!series?.startDate || series.points.length === 0) return series;

  const hasClose = series.points.some((p) => p.close != null);
  if (hasClose) {
    if (series.baseClose != null) return series;
    const anchor = series.points.find((p) => p.pct === 0 && p.close != null) ?? series.points[0];
    return { ...series, baseClose: anchor?.close ?? series.baseClose ?? null };
  }

  const refreshed = await fetchNifty50Benchmark(series.startDate);
  return refreshed.benchmark ?? series;
}

export function earliestBuyDate(
  trades: { buyDate: string | null }[]
): string | null {
  let earliest: string | null = null;
  for (const t of trades) {
    if (!t.buyDate) continue;
    if (!earliest || t.buyDate < earliest) earliest = t.buyDate;
  }
  return earliest;
}
