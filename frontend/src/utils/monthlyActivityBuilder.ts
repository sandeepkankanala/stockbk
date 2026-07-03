import type { BenchmarkSeries, TradeResult } from '../types';
import { getDashboardResults } from './symbolDateSelection';
import { resolveFirstHitAfterPullbackDate } from './investorDashboardBuilder';

export interface MonthlyActivityChartRow {
  month: string;
  sortKey: string;
  buyCount: number;
  pullbackCount: number;
  exitCount: number;
  runningActive: number;
  /** Month-end NIFTY 50 index close (null if unavailable). */
  niftyClose?: number | null;
}

function monthSortKey(isoDate: string): string {
  return isoDate.slice(0, 7);
}

export function formatChartMonthLabel(sortKey: string): string {
  const [yearStr, monthStr] = sortKey.split('-');
  const year = Number(yearStr);
  const monthIndex = Number(monthStr) - 1;
  if (!Number.isFinite(year) || !Number.isFinite(monthIndex) || monthIndex < 0 || monthIndex > 11) {
    return sortKey;
  }
  const month = new Date(year, monthIndex, 1).toLocaleString('en-US', { month: 'short' });
  return `${month}-${year}`;
}

function isSignalBuyTrade(trade: TradeResult): boolean {
  return Boolean(
    trade.buyDate &&
      trade.buyPrice != null &&
      trade.status === 'SUCCESS' &&
      trade.result !== 'NO_BREAKOUT' &&
      trade.result !== 'ERROR'
  );
}

function isPullbackBuyTrade(trade: TradeResult): boolean {
  return Boolean(
    trade.lowHitBuyAfterFttDate &&
      trade.lowHitBuyAfterFtt === true &&
      trade.buyPrice != null &&
      trade.targetHitDate &&
      trade.firstHit === 'TARGET' &&
      trade.status === 'SUCCESS' &&
      trade.lowHitBuyAfterFttDate > trade.targetHitDate
  );
}

function signalBuyExitDate(trade: TradeResult): string | null {
  if (trade.firstHit === 'TARGET' || trade.firstHit === 'STOPLOSS') {
    return trade.firstHitDate;
  }
  return null;
}

type MonthCounts = { buyCount: number; pullbackCount: number; exitCount: number };

function ensureMonth(map: Map<string, MonthCounts>, sortKey: string): MonthCounts {
  let row = map.get(sortKey);
  if (!row) {
    row = { buyCount: 0, pullbackCount: 0, exitCount: 0 };
    map.set(sortKey, row);
  }
  return row;
}

/** Build month-by-month buy / pullback / exit / running-active series from backtest rows. */
export function buildMonthlyActivityChartData(results: TradeResult[]): MonthlyActivityChartRow[] {
  const { rows } = getDashboardResults(results);
  const byMonth = new Map<string, MonthCounts>();

  for (const trade of rows) {
    if (isSignalBuyTrade(trade)) {
      ensureMonth(byMonth, monthSortKey(trade.buyDate!)).buyCount += 1;
      const exitDate = signalBuyExitDate(trade);
      if (exitDate) {
        ensureMonth(byMonth, monthSortKey(exitDate)).exitCount += 1;
      }
    }

    if (isPullbackBuyTrade(trade)) {
      ensureMonth(byMonth, monthSortKey(trade.lowHitBuyAfterFttDate!)).pullbackCount += 1;
      const exitDate = resolveFirstHitAfterPullbackDate(trade);
      if (exitDate) {
        ensureMonth(byMonth, monthSortKey(exitDate)).exitCount += 1;
      }
    }
  }

  const sortKeys = [...byMonth.keys()].sort();
  let runningActive = 0;

  return sortKeys.map((sortKey) => {
    const counts = byMonth.get(sortKey)!;
    runningActive += counts.buyCount + counts.pullbackCount - counts.exitCount;
    return {
      month: formatChartMonthLabel(sortKey),
      sortKey,
      buyCount: counts.buyCount,
      pullbackCount: counts.pullbackCount,
      exitCount: counts.exitCount,
      runningActive,
    };
  });
}

export function normalizeMonthKey(dateOrKey: string): string {
  if (/^\d{4}-\d{2}$/.test(dateOrKey)) return dateOrKey;
  const head = dateOrKey.slice(0, 10);
  const match = head.match(/^(\d{4})-(\d{1,2})/);
  if (match) {
    return `${match[1]}-${match[2]!.padStart(2, '0')}`;
  }
  return dateOrKey.slice(0, 7);
}

function inferBaseCloseFromPoints(
  points: Array<{ pct: number; close?: number }>
): number | null {
  for (const pt of points) {
    if (pt.close != null && Number.isFinite(pt.close) && Number.isFinite(pt.pct)) {
      return Math.round((pt.close / (1 + pt.pct / 100)) * 100) / 100;
    }
  }
  return null;
}

function resolveBenchmarkBaseClose(benchmark: BenchmarkSeries): number | null {
  if (benchmark.baseClose != null && Number.isFinite(benchmark.baseClose)) {
    return benchmark.baseClose;
  }
  const zeroAnchor = benchmark.points.find((p) => p.pct === 0 && p.close != null);
  if (zeroAnchor?.close != null) return zeroAnchor.close;
  return inferBaseCloseFromPoints(benchmark.points);
}

function benchmarkPointClose(
  pt: { pct: number; close?: number },
  baseClose: number | null
): number | null {
  if (pt.close != null && Number.isFinite(pt.close)) return pt.close;
  if (baseClose != null && Number.isFinite(baseClose)) {
    return Math.round(baseClose * (1 + pt.pct / 100) * 100) / 100;
  }
  return null;
}

/** Month-end NIFTY close keyed by YYYY-MM. */
export function buildMonthEndCloseMap(benchmark: BenchmarkSeries): Map<string, number> {
  const baseClose = resolveBenchmarkBaseClose(benchmark);
  const monthEndClose = new Map<string, number>();
  for (const pt of benchmark.points) {
    const close = benchmarkPointClose(pt, baseClose);
    if (close != null) {
      monthEndClose.set(normalizeMonthKey(pt.date), close);
    }
  }
  return monthEndClose;
}

/** Attach month-end NIFTY 50 close (last trading day in each month) to activity rows. */
export function attachMonthlyNiftyBenchmark(
  rows: MonthlyActivityChartRow[],
  benchmark: BenchmarkSeries | null
): MonthlyActivityChartRow[] {
  if (!benchmark?.points.length) {
    return rows.map((row) => ({ ...row, niftyClose: null }));
  }

  const monthEndClose = buildMonthEndCloseMap(benchmark);

  return rows.map((row) => ({
    ...row,
    niftyClose: monthEndClose.get(normalizeMonthKey(row.sortKey)) ?? null,
  }));
}

/** Iterate YYYY-MM keys from `from` through `to` inclusive. */
export function iterateMonthKeys(from: string, to: string): string[] {
  const keys: string[] = [];
  let year = Number(from.slice(0, 4));
  let month = Number(from.slice(5, 7));
  const endYear = Number(to.slice(0, 4));
  const endMonth = Number(to.slice(5, 7));

  while (year < endYear || (year === endYear && month <= endMonth)) {
    keys.push(`${year}-${String(month).padStart(2, '0')}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return keys;
}

/**
 * Fill every calendar month between first and last activity month with counts (0 where none)
 * and month-end NIFTY close for a continuous shared x-axis.
 */
export function expandMonthlyActivityToFullRange(
  rows: MonthlyActivityChartRow[],
  benchmark: BenchmarkSeries | null
): MonthlyActivityChartRow[] {
  if (rows.length === 0) return [];

  const withNifty = attachMonthlyNiftyBenchmark(rows, benchmark);
  const byMonth = new Map(withNifty.map((row) => [row.sortKey, row]));
  const monthEndClose = benchmark ? buildMonthEndCloseMap(benchmark) : new Map<string, number>();
  const from = withNifty[0]!.sortKey;
  const to = withNifty[withNifty.length - 1]!.sortKey;

  let runningActive = 0;
  return iterateMonthKeys(from, to).map((sortKey) => {
    const existing = byMonth.get(sortKey);
    const buyCount = existing?.buyCount ?? 0;
    const pullbackCount = existing?.pullbackCount ?? 0;
    const exitCount = existing?.exitCount ?? 0;
    runningActive += buyCount + pullbackCount - exitCount;

    return {
      month: formatChartMonthLabel(sortKey),
      sortKey,
      buyCount,
      pullbackCount,
      exitCount,
      runningActive,
      niftyClose: monthEndClose.get(sortKey) ?? existing?.niftyClose ?? null,
    };
  });
}

/** Slice chart rows by month key and recompute running active for the visible window. */
export function filterMonthlyActivityRows(
  rows: MonthlyActivityChartRow[],
  minSortKey: string | null
): MonthlyActivityChartRow[] {
  if (!minSortKey) return rows;
  const key = minSortKey.slice(0, 7);
  const filtered = rows.filter((row) => row.sortKey >= key);
  let runningActive = 0;
  return filtered.map((row) => {
    runningActive += row.buyCount + row.pullbackCount - row.exitCount;
    return { ...row, runningActive };
  });
}
