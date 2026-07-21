import type { OhlcvBar } from '../types/index.js';
import { dayjs, isInCalendarMonth, nextMonthStartIso } from '../utils/dateParser.js';

export interface MonthHighResult {
  price: number;
  date: string;
}

export function calculateMonthHigh(bars: OhlcvBar[], minDate: string): MonthHighResult | null {
  const ref = dayjs(minDate);
  const year = ref.year();
  const month = ref.month();

  const monthBars = bars.filter((bar) => isInCalendarMonth(bar.date, year, month));
  if (monthBars.length === 0) return null;

  let maxHigh = -Infinity;
  let maxDate = monthBars[0].date;

  for (const bar of monthBars) {
    if (bar.high > maxHigh) {
      maxHigh = bar.high;
      maxDate = bar.date;
    }
  }

  return { price: maxHigh, date: maxDate };
}

/** Signal-month OHLC candle: (high−low)/low and (close−open)/open as %. */
export function computeSignalMonthCandlePcts(
  bars: OhlcvBar[],
  minDate: string
): { lowToHighPct: number | null; openToClosePct: number | null } {
  const ref = dayjs(minDate);
  const year = ref.year();
  const month = ref.month();
  const monthBars = bars
    .filter((bar) => isInCalendarMonth(bar.date, year, month))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (monthBars.length === 0) return { lowToHighPct: null, openToClosePct: null };

  const open = monthBars[0]!.open;
  const close = monthBars[monthBars.length - 1]!.close;
  const high = Math.max(...monthBars.map((b) => b.high));
  const low = Math.min(...monthBars.map((b) => b.low));

  const lowToHighPct =
    low > 0 ? Math.round(((high - low) / low) * 10000) / 100 : null;
  const openToClosePct =
    open > 0 ? Math.round(((close - open) / open) * 10000) / 100 : null;
  return { lowToHighPct, openToClosePct };
}

export function findFirstTradingDayNextMonth(bars: OhlcvBar[], minDate: string): string | null {
  const nextMonthStart = nextMonthStartIso(minDate);
  const nextMonth = dayjs(nextMonthStart);
  const targetYear = nextMonth.year();
  const targetMonth = nextMonth.month();

  for (const bar of bars) {
    if (isInCalendarMonth(bar.date, targetYear, targetMonth)) {
      return bar.date;
    }
  }

  return null;
}

export interface BreakoutResult {
  date: string;
  high: number;
}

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

export function getBarsFromDate(bars: OhlcvBar[], fromDate: string): OhlcvBar[] {
  return bars.filter((bar) => bar.date >= fromDate);
}
