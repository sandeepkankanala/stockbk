import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateWeekHigh,
  findBreakoutDate,
  findFirstTradingDayAfterWeek,
  isSameIsoWeek,
} from './weeklyDateUtils.js';
import { buildWeeklyBacktestSummary } from './weeklyBacktestEngine.js';
import type { OhlcvBar } from '../types/index.js';

const bars: OhlcvBar[] = [
  { date: '2026-04-27', open: 100, high: 102, low: 99, close: 101, volume: 1 },
  { date: '2026-04-28', open: 101, high: 105, low: 100, close: 104, volume: 1 },
  { date: '2026-04-29', open: 104, high: 108, low: 103, close: 107, volume: 1 },
  { date: '2026-04-30', open: 107, high: 110, low: 106, close: 109, volume: 1 },
  { date: '2026-05-01', open: 109, high: 112, low: 108, close: 111, volume: 1 },
  { date: '2026-05-04', open: 111, high: 115, low: 110, close: 114, volume: 1 },
  { date: '2026-05-05', open: 114, high: 118, low: 112, close: 116, volume: 1 },
  { date: '2026-05-06', open: 116, high: 120, low: 90, close: 95, volume: 1 },
  { date: '2026-05-07', open: 95, high: 100, low: 94, close: 98, volume: 1 },
];

describe('weeklyDateUtils', () => {
  it('groups signal date into ISO week high', () => {
    assert.equal(isSameIsoWeek('2026-05-02', '2026-04-28'), true);
    const weekHigh = calculateWeekHigh(bars, '2026-05-02');
    assert.ok(weekHigh);
    assert.equal(weekHigh!.price, 112);
    assert.equal(weekHigh!.weekEndDate, '2026-05-01');
  });

  it('scans breakout after week ends', () => {
    const weekHigh = calculateWeekHigh(bars, '2026-05-02')!;
    const start = findFirstTradingDayAfterWeek(bars, weekHigh.weekEndDate);
    assert.equal(start, '2026-05-04');
    const breakout = findBreakoutDate(bars, start!, weekHigh.price);
    assert.equal(breakout?.date, '2026-05-04');
  });
});

describe('weeklyBacktestSummary', () => {
  it('builds win rate and risk reward', () => {
    const summary = buildWeeklyBacktestSummary(
      [
        {
          symbol: 'A',
          signalDate: '2026-05-02',
          weekHighDate: '2026-05-01',
          weekHighPrice: 100,
          buyDate: '2026-05-04',
          buyPrice: 100,
          targetPrice: 115,
          stoplossPrice: 85,
          result: 'TARGET',
          resultDate: '2026-05-05',
          days: 1,
          errorMessage: null,
        },
        {
          symbol: 'B',
          signalDate: '2026-05-02',
          weekHighDate: '2026-05-01',
          weekHighPrice: 100,
          buyDate: '2026-05-04',
          buyPrice: 100,
          targetPrice: 115,
          stoplossPrice: 85,
          result: 'STOPLOSS',
          resultDate: '2026-05-06',
          days: 2,
          errorMessage: null,
        },
      ],
      { targetPercent: 15, stoplossPercent: 15 }
    );
    assert.equal(summary.totalSignals, 2);
    assert.equal(summary.targetFirst, 1);
    assert.equal(summary.stoplossFirst, 1);
    assert.equal(summary.winRatePct, 50);
    assert.equal(summary.riskRewardLabel, '1:1');
  });
});
