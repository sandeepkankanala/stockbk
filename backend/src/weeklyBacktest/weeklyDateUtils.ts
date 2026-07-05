import type { OhlcvBar } from '../types/index.js';
import { dayjs } from '../utils/dateParser.js';
import isoWeek from 'dayjs/plugin/isoWeek.js';

dayjs.extend(isoWeek);

export interface WeekHighResult {
  price: number;
  date: string;
  weekEndDate: string;
}

/** True when both ISO dates fall in the same ISO week (Mon–Sun). */
export function isSameIsoWeek(isoA: string, isoB: string): boolean {
  const a = dayjs(isoA);
  const b = dayjs(isoB);
  return a.isoWeekYear() === b.isoWeekYear() && a.isoWeek() === b.isoWeek();
}

/** Highest daily high in the ISO week containing signalDate. */
export function calculateWeekHigh(bars: OhlcvBar[], signalDate: string): WeekHighResult | null {
  const weekBars = bars.filter((bar) => isSameIsoWeek(bar.date, signalDate));
  if (weekBars.length === 0) return null;

  let maxHigh = -Infinity;
  let maxDate = weekBars[0]!.date;
  let weekEndDate = weekBars[0]!.date;

  for (const bar of weekBars) {
    if (bar.high > maxHigh) {
      maxHigh = bar.high;
      maxDate = bar.date;
    }
    if (bar.date > weekEndDate) weekEndDate = bar.date;
  }

  return { price: maxHigh, date: maxDate, weekEndDate };
}

/** First trading day strictly after the signal ISO week ends. */
export function findFirstTradingDayAfterWeek(bars: OhlcvBar[], weekEndDate: string): string | null {
  for (const bar of bars) {
    if (bar.date > weekEndDate) return bar.date;
  }
  return null;
}

export interface BreakoutResult {
  date: string;
  high: number;
}

/** First day on/after startScanDate where high crosses buyPrice. */
export function findBreakoutDate(
  bars: OhlcvBar[],
  startScanDate: string,
  buyPrice: number
): BreakoutResult | null {
  for (const bar of bars) {
    if (bar.date < startScanDate) continue;
    if (bar.high >= buyPrice) {
      return { date: bar.date, high: bar.high };
    }
  }
  return null;
}
