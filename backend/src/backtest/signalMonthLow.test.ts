import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { OhlcvBar } from '../types/index.js';
import { calculateMonthLow, hitSignalMonthLowAfter, hitSignalMonthLowBetween } from './signalMonthLow.js';
import { countPullbackCycles } from './pullbackCycleCount.js';

describe('signalMonthLow', () => {
  const bars: OhlcvBar[] = [
    { date: '2024-01-05', open: 98, high: 102, low: 95, close: 100, volume: 1 },
    { date: '2024-01-20', open: 100, high: 110, low: 90, close: 108, volume: 1 },
    { date: '2024-02-01', open: 108, high: 115, low: 94, close: 112, volume: 1 },
  ];

  it('finds lowest low in signal month', () => {
    const low = calculateMonthLow(bars, '2024-01-15');
    assert.equal(low?.price, 90);
  });

  it('detects touch of signal month low after buy', () => {
    const hit = hitSignalMonthLowAfter(bars, '2024-01-20', 90);
    assert.equal(hit.hit, true);
  });

  it('detects signal month low between FTT and fallback to buy', () => {
    const pathBars: OhlcvBar[] = [
      { date: '2024-02-01', open: 120, high: 132, low: 115, close: 130, volume: 1 },
      { date: '2024-03-01', open: 130, high: 131, low: 88, close: 100, volume: 1 },
      { date: '2024-04-01', open: 100, high: 105, low: 99, close: 102, volume: 1 },
    ];
    const hit = hitSignalMonthLowBetween(pathBars, '2024-02-01', '2024-03-01', 90);
    assert.equal(hit.hit, true);
    assert.equal(hit.date, '2024-03-01');
  });
});

describe('pullbackCycleCount', () => {
  it('counts target-then-fallback cycles after FTT', () => {
    const bars: OhlcvBar[] = [
      { date: '2024-01-10', open: 100, high: 130, low: 99, close: 128, volume: 1 },
      { date: '2024-02-01', open: 128, high: 129, low: 99, close: 101, volume: 1 },
      { date: '2024-03-01', open: 101, high: 132, low: 100, close: 130, volume: 1 },
      { date: '2024-04-01', open: 130, high: 131, low: 98, close: 100, volume: 1 },
    ];
    assert.equal(countPullbackCycles(bars, 100, 130, '2024-01-10'), 1);
  });

  it('returns 0 when fallback never re-hits target', () => {
    const bars: OhlcvBar[] = [
      { date: '2024-01-10', open: 100, high: 130, low: 99, close: 128, volume: 1 },
      { date: '2024-02-01', open: 128, high: 129, low: 99, close: 101, volume: 1 },
    ];
    assert.equal(countPullbackCycles(bars, 100, 130, '2024-01-10'), 0);
  });
});
