import type { OhlcvBar, TradeResult } from '../types/index.js';
import { computeEmaSeries } from '../scanner/emaUtils.js';
import { yahooFinanceService } from '../services/yahooFinanceService.js';
import { BACKTEST_FULL_HISTORY_START } from '../utils/dateParser.js';

export interface NiftyEmaOnDate {
  aboveEma50: boolean | null;
  aboveEma200: boolean | null;
}

/**
 * Build per-date Nifty close vs daily EMA50 / EMA200.
 * Lookup uses the bar on or before the requested date.
 */
export function buildNiftyEmaLookup(bars: OhlcvBar[]): {
  byDate: Map<string, NiftyEmaOnDate>;
  dates: string[];
} {
  const closes = bars.map((b) => b.close);
  const ema50 = computeEmaSeries(closes, 50);
  const ema200 = computeEmaSeries(closes, 200);
  const byDate = new Map<string, NiftyEmaOnDate>();
  const dates: string[] = [];

  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i]!;
    dates.push(bar.date);
    const e50 = ema50[i];
    const e200 = ema200[i];
    byDate.set(bar.date, {
      aboveEma50: e50 != null ? bar.close > e50 : null,
      aboveEma200: e200 != null ? bar.close > e200 : null,
    });
  }

  return { byDate, dates };
}

export function lookupNiftyEmaOnOrBefore(
  lookup: { byDate: Map<string, NiftyEmaOnDate>; dates: string[] },
  date: string
): NiftyEmaOnDate {
  const exact = lookup.byDate.get(date);
  if (exact) return exact;

  // binary search last date <= target
  const { dates } = lookup;
  let lo = 0;
  let hi = dates.length - 1;
  let best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (dates[mid]! <= date) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (best < 0) return { aboveEma50: null, aboveEma200: null };
  return lookup.byDate.get(dates[best]!) ?? { aboveEma50: null, aboveEma200: null };
}

/** Attach Nifty > EMA50 / EMA200 on SL hit date for each trade. */
export async function enrichTradesWithNiftyEmaOnSlHit(
  results: TradeResult[]
): Promise<TradeResult[]> {
  const need = results.some((r) => Boolean(r.stoplossHitDate));
  if (!need) {
    return results.map((r) => ({
      ...r,
      niftyAboveEma50OnSlHit: null,
      niftyAboveEma200OnSlHit: null,
    }));
  }

  const { bars, error } = await yahooFinanceService.fetchHistoricalData(
    '^NSEI',
    BACKTEST_FULL_HISTORY_START
  );
  if (error || bars.length === 0) {
    return results.map((r) => ({
      ...r,
      niftyAboveEma50OnSlHit: null,
      niftyAboveEma200OnSlHit: null,
    }));
  }

  const lookup = buildNiftyEmaLookup(bars);
  return results.map((r) => {
    if (!r.stoplossHitDate) {
      return {
        ...r,
        niftyAboveEma50OnSlHit: null,
        niftyAboveEma200OnSlHit: null,
      };
    }
    const status = lookupNiftyEmaOnOrBefore(lookup, r.stoplossHitDate);
    return {
      ...r,
      niftyAboveEma50OnSlHit: status.aboveEma50,
      niftyAboveEma200OnSlHit: status.aboveEma200,
    };
  });
}
