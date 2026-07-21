import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { OhlcvBar } from '../types/index.js';
import { buildNiftyEmaLookup, lookupNiftyEmaOnOrBefore } from './niftyEmaOnDate.js';

function risingBars(n: number): OhlcvBar[] {
  const out: OhlcvBar[] = [];
  let c = 100;
  for (let i = 0; i < n; i++) {
    c = c * 1.002;
    const d = new Date(Date.UTC(2018, 0, 1));
    d.setUTCDate(d.getUTCDate() + i);
    out.push({
      date: d.toISOString().slice(0, 10),
      open: c,
      high: c * 1.01,
      low: c * 0.99,
      close: c,
      volume: 1,
    });
  }
  return out;
}

describe('niftyEmaOnDate', () => {
  it('marks rising series as above EMA50 and EMA200 once EMAs exist', () => {
    const series = risingBars(250);
    const lookup = buildNiftyEmaLookup(series);
    const last = series[series.length - 1]!.date;
    const status = lookupNiftyEmaOnOrBefore(lookup, last);
    assert.equal(status.aboveEma50, true);
    assert.equal(status.aboveEma200, true);
  });

  it('returns null EMAs before enough history', () => {
    const series = risingBars(40);
    const lookup = buildNiftyEmaLookup(series);
    const last = series[series.length - 1]!.date;
    const status = lookupNiftyEmaOnOrBefore(lookup, last);
    assert.equal(status.aboveEma50, null);
    assert.equal(status.aboveEma200, null);
  });

  it('looks up prior trading day when date has no bar', () => {
    const series = risingBars(220);
    const lookup = buildNiftyEmaLookup(series);
    const tradingDay = series[200]!.date;
    const [y, m, d] = tradingDay.split('-').map(Number);
    const next = new Date(Date.UTC(y!, m! - 1, d! + 1)).toISOString().slice(0, 10);
    const status = lookupNiftyEmaOnOrBefore(lookup, next);
    assert.deepEqual(status, lookup.byDate.get(tradingDay));
  });
});
