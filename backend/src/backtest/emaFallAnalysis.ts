import type { OhlcvBar } from '../types/index.js';
import { computeEmaSeries } from '../scanner/emaUtils.js';
import { aggregateDailyToMonthly } from '../scanner/monthlyBars.js';

const MONTHLY_EMA_PERIOD = 50;

/**
 * Max % fall below monthly 50 EMA between buyDate (inclusive) and beforeDate (exclusive).
 *
 * For each trading day in that window:
 * - Monthly 50 EMA = EMA50 of monthly closes through the **prior** completed month (no lookahead)
 * - Fall % = (EMA50 − daily low) / EMA50 × 100 when price trades below EMA
 * - Returns the maximum fall % seen (0 if price never closed below EMA)
 */
export function maxFallFromMonthlyEma50(
  bars: OhlcvBar[],
  buyDate: string,
  beforeDate: string
): number | null {
  if (!buyDate || !beforeDate || buyDate >= beforeDate) return null;

  const monthly = aggregateDailyToMonthly(bars);
  if (monthly.length < MONTHLY_EMA_PERIOD) return null;

  const closes = monthly.map((m) => m.close);
  const emaSeries = computeEmaSeries(closes, MONTHLY_EMA_PERIOD);
  const monthIndex = new Map(monthly.map((m, i) => [m.monthKey, i]));

  let maxFall = 0;
  let sawEma = false;

  for (const bar of bars) {
    if (bar.date < buyDate || bar.date >= beforeDate) continue;

    const mi = monthIndex.get(bar.date.slice(0, 7));
    if (mi == null || mi < MONTHLY_EMA_PERIOD) continue;

    const ema = emaSeries[mi - 1];
    if (ema == null || ema <= 0) continue;

    sawEma = true;
    const fallPct = ((ema - bar.low) / ema) * 100;
    if (fallPct > maxFall) maxFall = fallPct;
  }

  if (!sawEma) return null;
  return Math.round(maxFall * 10) / 10;
}
