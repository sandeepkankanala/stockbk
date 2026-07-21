import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { OhlcvBar } from '../types/index.js';
import {
  computeMidpointBeforeSignal,
  maxFallFromMidpointBeforeHit,
  midpointPriceBeforeSignal,
  pctFromMidpoint,
} from './midpointFallAnalysis.js';

function bar(date: string, high: number, low: number, close?: number): OhlcvBar {
  const c = close ?? (high + low) / 2;
  return { date, open: c, high, low, close: c, volume: 1000 };
}

describe('computeMidpointBeforeSignal', () => {
  it('ATH = max high before signal; LOW = min low from ATH date through signal date', () => {
    const bars: OhlcvBar[] = [
      bar('2023-01-10', 100, 90),
      bar('2023-02-10', 120, 95), // ATH
      bar('2023-03-10', 110, 80), // LOW between ATH and signal
      bar('2023-04-01', 105, 70), // signal day low also counts
      bar('2023-04-10', 130, 100), // after signal — ignored for ATH/LOW
    ];
    const ctx = computeMidpointBeforeSignal(bars, '2023-04-01');
    assert.ok(ctx);
    assert.equal(ctx.athPrice, 120);
    assert.equal(ctx.athDate, '2023-02-10');
    assert.equal(ctx.lowPrice, 70); // includes signal-date low
    assert.equal(ctx.midpoint, 95); // (120+70)/2
  });

  it('ignores highs on or after the signal date for ATH', () => {
    const bars: OhlcvBar[] = [
      bar('2023-01-10', 100, 90),
      bar('2023-02-10', 120, 95),
      bar('2023-04-01', 200, 85), // signal day — not ATH
    ];
    const ctx = computeMidpointBeforeSignal(bars, '2023-04-01');
    assert.ok(ctx);
    assert.equal(ctx.athPrice, 120);
    assert.equal(ctx.athDate, '2023-02-10');
    assert.equal(ctx.lowPrice, 85);
    assert.equal(ctx.midpoint, (120 + 85) / 2);
  });

  it('uses most recent ATH date when highs tie', () => {
    const bars: OhlcvBar[] = [
      bar('2023-01-10', 120, 100),
      bar('2023-02-10', 110, 50), // deep low after first peak — must not count if later peak resets ATH date
      bar('2023-03-10', 120, 100), // later ATH at same high
      bar('2023-03-20', 115, 90),
    ];
    const ctx = computeMidpointBeforeSignal(bars, '2023-04-01');
    assert.ok(ctx);
    assert.equal(ctx.athPrice, 120);
    assert.equal(ctx.athDate, '2023-03-10');
    assert.equal(ctx.lowPrice, 90); // only after later ATH
    assert.equal(ctx.midpoint, 105);
  });

  it('returns null when no bars exist before signal date', () => {
    const bars = [bar('2024-01-10', 100, 90)];
    assert.equal(computeMidpointBeforeSignal(bars, '2024-01-10'), null);
  });
});

describe('maxFallFromMidpointBeforeHit', () => {
  it('computes max fall below midpoint after buy until hit', () => {
    const bars: OhlcvBar[] = [
      bar('2023-01-10', 100, 90),
      bar('2023-02-10', 120, 95),
      bar('2023-03-10', 110, 80),
      bar('2023-04-10', 105, 85),
      bar('2023-05-10', 115, 70),
      bar('2023-06-10', 130, 100),
    ];
    const fall = maxFallFromMidpointBeforeHit(bars, '2023-04-01', '2023-04-10', '2023-06-10');
    assert.ok(fall != null);
    // midpoint = (120+80)/2 = 100; min low in window = 70 → 30%
    assert.equal(fall, 30);
  });

  it('works with short history (recent listing)', () => {
    const bars: OhlcvBar[] = [
      bar('2023-10-10', 50, 45),
      bar('2023-11-10', 60, 48),
      bar('2023-12-10', 55, 40),
      bar('2024-01-10', 70, 52),
      bar('2024-02-10', 80, 35),
    ];
    const fall = maxFallFromMidpointBeforeHit(bars, '2024-01-01', '2024-01-10', '2024-02-10');
    assert.ok(fall != null);
    assert.ok(fall >= 0);
  });

  it('includes latest bar when end is day after last trade (OPEN window)', () => {
    const bars: OhlcvBar[] = [
      bar('2023-01-10', 100, 90),
      bar('2023-02-10', 120, 95),
      bar('2023-03-10', 110, 80),
      bar('2023-05-10', 115, 70),
    ];
    const fall = maxFallFromMidpointBeforeHit(bars, '2023-04-01', '2023-05-10', '2023-05-11');
    assert.equal(fall, 30);
  });

  it('computes current price vs midpoint (cpmp%)', () => {
    const bars: OhlcvBar[] = [
      bar('2023-01-10', 100, 90),
      bar('2023-02-10', 120, 95),
      bar('2023-03-10', 110, 80),
      bar('2023-05-10', 115, 110, 110),
    ];
    assert.equal(pctFromMidpoint(bars, '2023-04-01'), 10);
  });

  it('returns midpoint price before signal', () => {
    const bars: OhlcvBar[] = [
      bar('2023-01-10', 100, 90),
      bar('2023-02-10', 120, 95),
      bar('2023-03-10', 110, 80),
    ];
    assert.equal(midpointPriceBeforeSignal(bars, '2023-04-01'), 100);
  });

  it('returns null when buy is on or after hit date', () => {
    const bars = [bar('2023-01-10', 100, 90), bar('2023-02-10', 110, 95)];
    assert.equal(maxFallFromMidpointBeforeHit(bars, '2023-02-01', '2023-02-10', '2023-02-10'), null);
  });
});
