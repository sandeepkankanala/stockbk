import type { OhlcvBar } from '../types/index.js';

export interface MidpointContext {
  athPrice: number;
  athDate: string;
  lowPrice: number;
  midpoint: number;
}

/**
 * Signal date = Excel upload Date (column A / Date column) → minDate.
 *
 * ATH = highest daily high strictly before signalDate
 * LOW = lowest daily low from ATH date through signalDate (inclusive)
 * Midpoint = (ATH + LOW) / 2
 *
 * Requires bars with full available history before signal (not a short EMA lookback window).
 */
export function computeMidpointBeforeSignal(
  bars: OhlcvBar[],
  signalDate: string
): MidpointContext | null {
  if (!signalDate) return null;

  // ATH: max high on days strictly before the uploaded signal date.
  // If several days share that high, use the most recent ATH date.
  let athPrice = -Infinity;
  let athDate: string | null = null;
  for (const bar of bars) {
    if (bar.date >= signalDate) continue;
    if (bar.high > athPrice) {
      athPrice = bar.high;
      athDate = bar.date;
    } else if (bar.high === athPrice && athDate != null && bar.date > athDate) {
      athDate = bar.date;
    }
  }

  if (!athDate || !Number.isFinite(athPrice) || athPrice <= 0) return null;

  // LOW: min low between ATH date and signal date (inclusive of both ends when bars exist)
  let lowPrice = Infinity;
  let sawLow = false;
  for (const bar of bars) {
    if (bar.date < athDate || bar.date > signalDate) continue;
    sawLow = true;
    if (bar.low < lowPrice) lowPrice = bar.low;
  }

  if (!sawLow || !Number.isFinite(lowPrice) || lowPrice <= 0) return null;

  return {
    athPrice,
    athDate,
    lowPrice,
    midpoint: (athPrice + lowPrice) / 2,
  };
}

/**
 * Max % fall below ATH/LOW midpoint between buyDate (inclusive) and beforeDate (exclusive).
 * Works with any amount of pre-signal history (unlike monthly 50 EMA).
 */
export function maxFallFromMidpointBeforeHit(
  bars: OhlcvBar[],
  signalDate: string,
  buyDate: string,
  beforeDate: string
): number | null {
  if (!signalDate || !buyDate || !beforeDate || buyDate >= beforeDate) return null;

  const ctx = computeMidpointBeforeSignal(bars, signalDate);
  if (!ctx || ctx.midpoint <= 0) return null;

  let maxFall = 0;
  let sawBar = false;

  for (const bar of bars) {
    if (bar.date < buyDate || bar.date >= beforeDate) continue;
    sawBar = true;
    const fallPct = ((ctx.midpoint - bar.low) / ctx.midpoint) * 100;
    if (fallPct > maxFall) maxFall = fallPct;
  }

  if (!sawBar) return null;
  return Math.round(maxFall * 10) / 10;
}

/** Current price vs midpoint: (latestClose − MP) / MP × 100. */
export function pctFromMidpoint(
  bars: OhlcvBar[],
  signalDate: string
): number | null {
  if (!signalDate || bars.length === 0) return null;
  const ctx = computeMidpointBeforeSignal(bars, signalDate);
  if (!ctx || ctx.midpoint <= 0) return null;
  const latestClose = bars[bars.length - 1]!.close;
  return Math.round(((latestClose - ctx.midpoint) / ctx.midpoint) * 1000) / 10;
}

/** ATH/LOW midpoint price: (ATH + LOW) / 2. */
export function midpointPriceBeforeSignal(
  bars: OhlcvBar[],
  signalDate: string
): number | null {
  const ctx = computeMidpointBeforeSignal(bars, signalDate);
  if (!ctx || ctx.midpoint <= 0) return null;
  return Math.round(ctx.midpoint * 100) / 100;
}
