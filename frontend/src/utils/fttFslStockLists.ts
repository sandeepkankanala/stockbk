import type { TradeResult } from '../types';
import {
  resolveFirstHitAfterPullback,
  resolveFirstHitAfterPullbackDate,
} from './investorDashboardBuilder';

export interface HitStockRow {
  symbol: string;
  buyDate: string;
  hitDate: string;
  days: number;
  pctFall: number | null;
  mpPct: number | null;
  /** ATH/LOW midpoint price: (ATH + LOW) / 2. */
  mpPrice: number | null;
  /** (MP price − signal-month high/buy price) / buy price × 100. */
  pctChgMb: number | null;
  /** On hit date: Nifty 50 above daily 50 EMA. */
  niftyAboveEma50: boolean | null;
  /** On hit date: Nifty 50 above daily 200 EMA. */
  niftyAboveEma200: boolean | null;
  /** Signal-month candle: (high − low) / low × 100. */
  signalLowToHighPct: number | null;
  /** Signal-month candle: (close − open) / open × 100. */
  signalOpenToClosePct: number | null;
}

export interface HitDaysStats {
  min: number | null;
  max: number | null;
  avg: number | null;
  count: number;
}

export interface PctFallBuckets {
  lte10: number;
  between10And20: number;
  gt20: number;
}

export interface PctFallStats {
  min: number | null;
  max: number | null;
  avg: number | null;
  count: number;
  buckets: PctFallBuckets;
}

export interface DaysBucketRow {
  label: string;
  count: number;
}

export interface DaysBucketStats {
  total: number;
  buckets: DaysBucketRow[];
}

/** Mutually exclusive day ranges for FTT / FSL / pullback timing. */
export const DAYS_BUCKET_THRESHOLDS = [50, 120, 240, 365, 500, 700] as const;

export function computeDaysBuckets(daysValues: number[]): DaysBucketStats {
  const buckets: DaysBucketRow[] = DAYS_BUCKET_THRESHOLDS.map((upper, i) => {
    const lower = i === 0 ? 0 : DAYS_BUCKET_THRESHOLDS[i - 1]!;
    const label = i === 0 ? `<${upper} DAYS` : `<${upper} DAYS`;
    const count = daysValues.filter((d) =>
      i === 0 ? d < upper : d >= lower && d < upper
    ).length;
    return { label, count };
  });
  buckets.push({
    label: '>700 DAYS',
    count: daysValues.filter((d) => d >= 700).length,
  });
  return { total: daysValues.length, buckets };
}

export function daysFromHitRows(rows: HitStockRow[]): number[] {
  return rows.map((r) => r.days);
}

export function computeHitDaysStats(rows: HitStockRow[]): HitDaysStats {
  if (rows.length === 0) {
    return { min: null, max: null, avg: null, count: 0 };
  }
  const values = rows.map((r) => r.days);
  const sum = values.reduce((s, v) => s + v, 0);
  return {
    min: Math.min(...values),
    max: Math.max(...values),
    avg: Math.round((sum / values.length) * 10) / 10,
    count: values.length,
  };
}

export function computePctFallStats(rows: HitStockRow[]): PctFallStats {
  return computePctMetricStats(rows, (r) => r.pctFall);
}

export function computeMpPctStats(rows: HitStockRow[]): PctFallStats {
  return computePctMetricStats(rows, (r) => r.mpPct);
}

function computePctMetricStats(
  rows: HitStockRow[],
  getValue: (row: HitStockRow) => number | null
): PctFallStats {
  const values = rows.map(getValue).filter((v): v is number => v != null);
  const buckets: PctFallBuckets = { lte10: 0, between10And20: 0, gt20: 0 };
  for (const v of values) {
    if (v <= 10) buckets.lte10++;
    else if (v <= 20) buckets.between10And20++;
    else buckets.gt20++;
  }
  if (values.length === 0) {
    return { min: null, max: null, avg: null, count: 0, buckets };
  }
  const sum = values.reduce((s, v) => s + v, 0);
  return {
    min: Math.min(...values),
    max: Math.max(...values),
    avg: Math.round((sum / values.length) * 10) / 10,
    count: values.length,
    buckets,
  };
}

function diffDays(from: string, to: string): number {
  const ms = new Date(to).getTime() - new Date(from).getTime();
  return Math.round(ms / 86400000);
}

function isActionable(r: TradeResult): boolean {
  return Boolean(r.buyDate && r.result !== 'ERROR' && r.result !== 'NO_BREAKOUT');
}

function pctChangeMpVsBuy(r: TradeResult): number | null {
  const mp = r.midpointPrice;
  const buy = r.buyPrice;
  if (mp == null || buy == null || buy <= 0) return null;
  return Math.round(((mp - buy) / buy) * 10000) / 100;
}

function candleFields(r: TradeResult): Pick<HitStockRow, 'signalLowToHighPct' | 'signalOpenToClosePct'> {
  return {
    signalLowToHighPct: r.signalMonthLowToHighPct ?? null,
    signalOpenToClosePct: r.signalMonthOpenToClosePct ?? null,
  };
}

function toRow(
  r: TradeResult,
  hitDate: string | null | undefined,
  days: number | null | undefined
): HitStockRow | null {
  if (!r.buyDate || !hitDate) return null;
  return {
    symbol: r.symbol,
    buyDate: r.buyDate,
    hitDate,
    days: days ?? diffDays(r.buyDate, hitDate),
    pctFall: r.maxFallFromMonthlyEma50BeforeFirstHit ?? null,
    mpPct: r.maxFallFromMidpointBeforeFirstHit ?? null,
    mpPrice: r.midpointPrice ?? null,
    pctChgMb: pctChangeMpVsBuy(r),
    niftyAboveEma50: r.niftyAboveEma50OnSlHit ?? null,
    niftyAboveEma200: r.niftyAboveEma200OnSlHit ?? null,
    ...candleFields(r),
  };
}

function sortRows(rows: HitStockRow[]): HitStockRow[] {
  return [...rows].sort((a, b) => a.buyDate.localeCompare(b.buyDate) || a.symbol.localeCompare(b.symbol));
}

export function buildFttStockList(results: TradeResult[]): HitStockRow[] {
  return sortRows(
    results
      .filter(isActionable)
      .filter((r) => r.firstHit === 'TARGET')
      .map((r) => toRow(r, r.targetHitDate ?? r.firstHitDate, r.firstHitDays ?? r.targetHitDays))
      .filter((row): row is HitStockRow => row != null)
  );
}

export function buildFslStockList(results: TradeResult[]): HitStockRow[] {
  return sortRows(
    results
      .filter(isActionable)
      .filter((r) => r.firstHit === 'STOPLOSS')
      .map((r) => toRow(r, r.stoplossHitDate ?? r.firstHitDate, r.firstHitDays ?? r.stoplossHitDays))
      .filter((row): row is HitStockRow => row != null)
  );
}

/** FSL stocks that later hit target — days counted from FSL date to target date. */
export function buildTargetAfterFslList(results: TradeResult[]): HitStockRow[] {
  return sortRows(
    results
      .filter(isActionable)
      .filter((r) => r.firstHit === 'STOPLOSS')
      .filter((r) => r.targetAfterStoplossHit === true && r.stoplossHitDate && r.targetAfterStoplossDate)
      .map((r) => {
        if (!r.buyDate || !r.stoplossHitDate || !r.targetAfterStoplossDate) return null;
        return {
          symbol: r.symbol,
          buyDate: r.buyDate,
          hitDate: r.targetAfterStoplossDate,
          days: diffDays(r.stoplossHitDate, r.targetAfterStoplossDate),
          pctFall: r.maxFallFromMonthlyEma50BeforeFirstHit ?? null,
          mpPct: r.maxFallFromMidpointBeforeFirstHit ?? null,
          mpPrice: r.midpointPrice ?? null,
          pctChgMb: pctChangeMpVsBuy(r),
          niftyAboveEma50: r.niftyAboveEma50OnSlHit ?? null,
          niftyAboveEma200: r.niftyAboveEma200OnSlHit ?? null,
          ...candleFields(r),
        };
      })
      .filter((row): row is HitStockRow => row != null)
  );
}

export function buildSlTillDateStockList(results: TradeResult[]): HitStockRow[] {
  return sortRows(
    results
      .filter(isActionable)
      .filter((r) => r.stoplossHitTillDate === true)
      .map((r) => toRow(r, r.stoplossHitDate, r.stoplossHitDays))
      .filter((row): row is HitStockRow => row != null)
  );
}

function isFttPullbackUniverse(r: TradeResult): boolean {
  return (
    r.buyDate != null &&
    r.firstHit === 'TARGET' &&
    r.lowHitBuyAfterFtt === true &&
    r.lowHitBuyAfterFttDate != null
  );
}

function toPullbackOutcomeRow(
  r: TradeResult,
  outcome: 'TARGET' | 'STOPLOSS',
  daysFrom: 'buy' | 'pullback' = 'buy'
): HitStockRow | null {
  if (!r.buyDate || resolveFirstHitAfterPullback(r) !== outcome) return null;
  const hitDate = resolveFirstHitAfterPullbackDate(r);
  if (!hitDate) return null;
  const startDate =
    daysFrom === 'pullback' && r.lowHitBuyAfterFttDate ? r.lowHitBuyAfterFttDate : r.buyDate;
  return {
    symbol: r.symbol,
    buyDate: r.buyDate,
    hitDate,
    days: diffDays(startDate, hitDate),
    pctFall: r.maxFallFromMonthlyEma50BeforeFirstHit ?? null,
    mpPct: r.maxFallFromMidpointBeforeFirstHit ?? null,
    mpPrice: r.midpointPrice ?? null,
    pctChgMb: pctChangeMpVsBuy(r),
    niftyAboveEma50: r.niftyAboveEma50OnSlHit ?? null,
    niftyAboveEma200: r.niftyAboveEma200OnSlHit ?? null,
    ...candleFields(r),
  };
}

/** All FTT-then-pullback trades that later hit target (full universe, not band-filtered). */
export function buildTargetAfterPullbackList(results: TradeResult[]): HitStockRow[] {
  return sortRows(
    results
      .filter(isFttPullbackUniverse)
      .map((r) => toPullbackOutcomeRow(r, 'TARGET', 'buy'))
      .filter((row): row is HitStockRow => row != null)
  );
}

/** Target after pullback — days counted from pullback date to target. */
export function buildTargetAfterPullbackFromPullbackList(results: TradeResult[]): HitStockRow[] {
  return sortRows(
    results
      .filter(isFttPullbackUniverse)
      .map((r) => toPullbackOutcomeRow(r, 'TARGET', 'pullback'))
      .filter((row): row is HitStockRow => row != null)
  );
}

/** All FTT-then-pullback trades that later hit stop loss (full universe, not band-filtered). */
export function buildSlAfterPullbackList(results: TradeResult[]): HitStockRow[] {
  return sortRows(
    results
      .filter(isFttPullbackUniverse)
      .map((r) => toPullbackOutcomeRow(r, 'STOPLOSS', 'buy'))
      .filter((row): row is HitStockRow => row != null)
  );
}

/** SL after pullback — days counted from pullback date to SL. */
export function buildSlAfterPullbackFromPullbackList(results: TradeResult[]): HitStockRow[] {
  return sortRows(
    results
      .filter(isFttPullbackUniverse)
      .map((r) => toPullbackOutcomeRow(r, 'STOPLOSS', 'pullback'))
      .filter((row): row is HitStockRow => row != null)
  );
}

/** Days from FTT/buy to first pullback to buy (for pullback timing buckets). */
export function buildDaysToPullbackList(results: TradeResult[]): HitStockRow[] {
  return sortRows(
    results
      .filter(isFttPullbackUniverse)
      .map((r) => {
        if (!r.buyDate || !r.lowHitBuyAfterFttDate) return null;
        return {
          symbol: r.symbol,
          buyDate: r.buyDate,
          hitDate: r.lowHitBuyAfterFttDate,
          days: diffDays(r.buyDate, r.lowHitBuyAfterFttDate),
          pctFall: r.maxFallFromMonthlyEma50BeforeFirstHit ?? null,
          mpPct: r.maxFallFromMidpointBeforeFirstHit ?? null,
          mpPrice: r.midpointPrice ?? null,
          pctChgMb: pctChangeMpVsBuy(r),
          niftyAboveEma50: r.niftyAboveEma50OnSlHit ?? null,
          niftyAboveEma200: r.niftyAboveEma200OnSlHit ?? null,
          ...candleFields(r),
        };
      })
      .filter((row): row is HitStockRow => row != null)
  );
}
