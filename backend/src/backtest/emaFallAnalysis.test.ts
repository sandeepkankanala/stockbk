import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { OhlcvBar } from '../types/index.js';
import { maxFallFromMonthlyEma50 } from './emaFallAnalysis.js';

function monthBars(
  startYear: number,
  months: number,
  baseClose: number,
  dipAt?: { monthIndex: number; lowPct: number }
): OhlcvBar[] {
  const bars: OhlcvBar[] = [];
  for (let m = 0; m < months; m++) {
    const year = startYear + Math.floor(m / 12);
    const month = (m % 12) + 1;
    const date = `${year}-${String(month).padStart(2, '0')}-15`;
    const close = baseClose + m * 2;
    const low =
      dipAt?.monthIndex === m ? close * (1 - dipAt.lowPct / 100) : close * 0.99;
    bars.push({
      date,
      open: close,
      high: close * 1.01,
      low,
      close,
      volume: 1000,
    });
  }
  return bars;
}

describe('maxFallFromMonthlyEma50', () => {
  it('returns null when history is shorter than 50 months', () => {
    const bars = monthBars(2020, 40, 100);
    const fall = maxFallFromMonthlyEma50(bars, '2023-06-15', '2023-08-15');
    assert.equal(fall, null);
  });

  it('computes max fall below monthly EMA50 before hit date', () => {
    const bars = monthBars(2018, 60, 100, { monthIndex: 58, lowPct: 15 });
    const buyDate = '2022-11-15';
    const hitDate = '2022-12-15';
    const fall = maxFallFromMonthlyEma50(bars, buyDate, hitDate);
    assert.ok(fall != null);
    assert.ok(fall >= 0);
  });

  it('computes fall for early buy when 55+ months of history exist before signal', () => {
    const bars = monthBars(2008, 200, 100, { monthIndex: 130, lowPct: 12 });
    const buyDate = '2018-11-15';
    const hitDate = '2019-01-15';
    const fall = maxFallFromMonthlyEma50(bars, buyDate, hitDate);
    assert.ok(fall != null);
    assert.ok(fall >= 0);
  });

  it('returns null when buy is on or after hit date', () => {
    const bars = monthBars(2018, 60, 100);
    assert.equal(maxFallFromMonthlyEma50(bars, '2023-04-15', '2023-04-15'), null);
  });
});
