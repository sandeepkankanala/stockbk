import type { InputRow, OhlcvBar } from '../types/index.js';
import { evaluateTrade } from '../backtest/tradeEvaluator.js';
import { diffDays, dayjs } from '../utils/dateParser.js';
import { yahooFinanceService } from '../services/yahooFinanceService.js';
import {
  calculateWeekHigh,
  findBreakoutDate,
  findFirstTradingDayAfterWeek,
} from './weeklyDateUtils.js';
import type {
  WeeklyBacktestConfig,
  WeeklyBacktestSummary,
  WeeklyTradeResult,
} from './types.js';

function roundPrice(value: number): number {
  return Math.round(value * 100) / 100;
}

function pct(count: number, total: number): number {
  if (total === 0) return 0;
  return Math.round((count / total) * 10000) / 100;
}

function rrGcd(a: number, b: number): number {
  return b === 0 ? a : rrGcd(b, a % b);
}

export function buildWeeklyBacktestSummary(
  results: WeeklyTradeResult[],
  config: WeeklyBacktestConfig
): WeeklyBacktestSummary {
  const totalSignals = results.length;
  const errors = results.filter((r) => r.result === 'ERROR').length;
  const noBreakout = results.filter((r) => r.result === 'NO_BREAKOUT').length;
  const targetFirst = results.filter((r) => r.result === 'TARGET').length;
  const stoplossFirst = results.filter((r) => r.result === 'STOPLOSS').length;
  const open = results.filter((r) => r.result === 'OPEN').length;
  const resolvedCount = targetFirst + stoplossFirst;
  const processed = totalSignals - errors;

  const tInt = Math.round(config.targetPercent);
  const sInt = Math.round(config.stoplossPercent);
  const g = rrGcd(tInt, sInt);
  const riskRewardLabel = g > 0 ? `${tInt / g}:${sInt / g}` : `${config.targetPercent}:${config.stoplossPercent}`;

  return {
    totalSignals,
    processed,
    errors,
    noBreakout,
    targetFirst,
    stoplossFirst,
    open,
    targetFirstPct: pct(targetFirst, totalSignals),
    stoplossFirstPct: pct(stoplossFirst, totalSignals),
    resolvedCount,
    winRatePct: pct(targetFirst, resolvedCount),
    riskRewardLabel,
  };
}

export async function processWeeklySignal(
  row: InputRow,
  config: WeeklyBacktestConfig
): Promise<WeeklyTradeResult> {
  const base: WeeklyTradeResult = {
    symbol: row.symbol,
    signalDate: row.date,
    weekHighDate: null,
    weekHighPrice: null,
    buyDate: null,
    buyPrice: null,
    targetPrice: null,
    stoplossPrice: null,
    result: 'ERROR',
    resultDate: null,
    days: null,
    errorMessage: null,
  };

  const fetchStart = dayjs(row.date).subtract(14, 'day').format('YYYY-MM-DD');
  const { bars, error } = await yahooFinanceService.fetchForSymbol(row.symbol, fetchStart);

  if (error || bars.length === 0) {
    return { ...base, errorMessage: error ?? 'Symbol Not Found' };
  }

  const weekHigh = calculateWeekHigh(bars, row.date);
  if (!weekHigh) {
    return { ...base, errorMessage: 'No trading data in signal week' };
  }

  const buyPrice = roundPrice(weekHigh.price);
  const targetPrice = roundPrice(buyPrice * (1 + config.targetPercent / 100));
  const stoplossPrice = roundPrice(buyPrice * (1 - config.stoplossPercent / 100));

  const startScanDate = findFirstTradingDayAfterWeek(bars, weekHigh.weekEndDate);
  if (!startScanDate) {
    return {
      ...base,
      weekHighDate: weekHigh.date,
      weekHighPrice: buyPrice,
      buyPrice,
      targetPrice,
      stoplossPrice,
      result: 'NO_BREAKOUT',
      errorMessage: 'No trading days after signal week',
    };
  }

  const breakout = findBreakoutDate(bars, startScanDate, buyPrice);
  if (!breakout) {
    return {
      ...base,
      weekHighDate: weekHigh.date,
      weekHighPrice: buyPrice,
      buyPrice,
      targetPrice,
      stoplossPrice,
      result: 'NO_BREAKOUT',
    };
  }

  const evaluation = evaluateTrade(
    bars,
    breakout.date,
    targetPrice,
    stoplossPrice,
    'STOPLOSS_FIRST'
  );

  return {
    symbol: row.symbol,
    signalDate: row.date,
    weekHighDate: weekHigh.date,
    weekHighPrice: buyPrice,
    buyDate: breakout.date,
    buyPrice,
    targetPrice,
    stoplossPrice,
    result: evaluation.result === 'OPEN' ? 'OPEN' : evaluation.result,
    resultDate: evaluation.resultDate,
    days: evaluation.days ?? (evaluation.resultDate ? diffDays(breakout.date, evaluation.resultDate) : null),
    errorMessage: null,
  };
}

export async function runWeeklyBacktest(
  rows: InputRow[],
  config: WeeklyBacktestConfig,
  onProgress?: (completed: number, total: number, symbol: string) => void
): Promise<{ results: WeeklyTradeResult[]; summary: WeeklyBacktestSummary }> {
  const results: WeeklyTradeResult[] = [];
  const total = rows.length;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    onProgress?.(i, total, row.symbol);
    const result = await processWeeklySignal(row, config);
    results.push(result);
    onProgress?.(i + 1, total, row.symbol);
  }

  return { results, summary: buildWeeklyBacktestSummary(results, config) };
}
