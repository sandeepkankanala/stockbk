import type { OhlcvBar } from '../types/index.js';
import { dayjs, isInCalendarMonth } from '../utils/dateParser.js';

export interface MonthLowResult {
  price: number;
  date: string;
}

/** Lowest daily low in the signal (minDate) calendar month. */
export function calculateMonthLow(bars: OhlcvBar[], minDate: string): MonthLowResult | null {
  const ref = dayjs(minDate);
  const year = ref.year();
  const month = ref.month();

  const monthBars = bars.filter((bar) => isInCalendarMonth(bar.date, year, month));
  if (monthBars.length === 0) return null;

  let minLow = Infinity;
  let minDateStr = monthBars[0]!.date;
  for (const bar of monthBars) {
    if (bar.low < minLow) {
      minLow = bar.low;
      minDateStr = bar.date;
    }
  }
  return { price: minLow, date: minDateStr };
}

/** True if any bar on/after `fromDate` has low <= signalMonthLowPrice. */
export function hitSignalMonthLowAfter(
  bars: OhlcvBar[],
  fromDate: string,
  signalMonthLowPrice: number
): { hit: boolean; date: string | null } {
  for (const bar of bars) {
    if (bar.date < fromDate) continue;
    if (bar.low <= signalMonthLowPrice) {
      return { hit: true, date: bar.date };
    }
  }
  return { hit: false, date: null };
}

/** True if any bar between fromDate and toDate (inclusive) touches signal month low. */
export function hitSignalMonthLowBetween(
  bars: OhlcvBar[],
  fromDate: string,
  toDate: string,
  signalMonthLowPrice: number
): { hit: boolean; date: string | null } {
  for (const bar of bars) {
    if (bar.date < fromDate) continue;
    if (bar.date > toDate) break;
    if (bar.low <= signalMonthLowPrice) {
      return { hit: true, date: bar.date };
    }
  }
  return { hit: false, date: null };
}
