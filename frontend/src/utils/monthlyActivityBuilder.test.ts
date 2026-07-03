import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { TradeResult } from '../types';
import {
  attachMonthlyNiftyBenchmark,
  buildMonthlyActivityChartData,
  expandMonthlyActivityToFullRange,
  filterMonthlyActivityRows,
  formatChartMonthLabel,
  iterateMonthKeys,
} from './monthlyActivityBuilder';

function baseTrade(overrides: Partial<TradeResult> = {}): TradeResult {
  return {
    symbol: 'TEST',
    minDate: '2024-01-01',
    buyPrice: 100,
    buyDate: '2024-01-15',
    targetPrice: 130,
    stoplossPrice: 70,
    result: 'TARGET',
    resultDate: '2024-02-10',
    days: 26,
    status: 'SUCCESS',
    errorMessage: null,
    monthHighDate: '2024-01-10',
    breakoutCandleHigh: 100,
    exitPrice: 130,
    latestClosePrice: 120,
    pctFromBuyPrice: 20,
    distToNearBand: null,
    investmentAmount: 100000,
    exitValue: 130000,
    pnl: 30000,
    returnPercent: 30,
    stoplossHitTillDate: false,
    stoplossHitDate: null,
    stoplossHitDays: null,
    targetHitTillDate: true,
    targetHitDate: '2024-02-10',
    targetHitDays: 26,
    firstHit: 'TARGET',
    firstHitDate: '2024-02-10',
    firstHitDays: 26,
    stoplossAfterTargetHit: null,
    stoplossAfterTargetDate: null,
    targetAfterStoplossHit: null,
    targetAfterStoplossDate: null,
    recoveredToBuyAfterSl: null,
    recoveryDate: null,
    secondStoplossHit: null,
    secondStoplossHitDate: null,
    newAthAfterFtt: null,
    lowHitBuyAfterFtt: null,
    lowHitSlAfterFtt: null,
    targetAfterPullbackHit: null,
    targetAfterPullbackDate: null,
    stoplossAfterPullbackHit: null,
    stoplossAfterPullbackDate: null,
    firstHitAfterPullback: null,
    firstHitAfterPullbackDate: null,
    firstHitAfterPullbackDays: null,
    targetAfterRecovery: null,
    newAthAfterRecoveryTarget: null,
    newAthAfterFttDate: null,
    lowHitBuyAfterFttDate: null,
    pricePath: null,
    athEvents: null,
    ...overrides,
  } as TradeResult;
}

describe('monthlyActivityBuilder', () => {
  it('formats month labels as MMM-YYYY', () => {
    assert.equal(formatChartMonthLabel('2024-01'), 'Jan-2024');
    assert.equal(formatChartMonthLabel('2024-12'), 'Dec-2024');
  });

  it('aggregates signal buys, pullback buys, exits, and running active', () => {
    const rows = buildMonthlyActivityChartData([
      baseTrade({
        symbol: 'AAA',
        buyDate: '2024-01-15',
        firstHit: 'TARGET',
        firstHitDate: '2024-02-10',
        targetHitDate: '2024-02-10',
        lowHitBuyAfterFtt: true,
        lowHitBuyAfterFttDate: '2024-03-05',
        firstHitAfterPullback: 'STOPLOSS',
        firstHitAfterPullbackDate: '2024-04-01',
        stoplossAfterPullbackHit: true,
        stoplossAfterPullbackDate: '2024-04-01',
      }),
      baseTrade({
        symbol: 'BBB',
        minDate: '2024-02-01',
        buyDate: '2024-02-12',
        firstHit: null,
        firstHitDate: null,
        result: 'OPEN',
        resultDate: null,
      }),
    ]);

    const jan = rows.find((r) => r.sortKey === '2024-01');
    const feb = rows.find((r) => r.sortKey === '2024-02');
    const mar = rows.find((r) => r.sortKey === '2024-03');
    const apr = rows.find((r) => r.sortKey === '2024-04');

    assert.equal(jan?.buyCount, 1);
    assert.equal(jan?.runningActive, 1);

    assert.equal(feb?.buyCount, 1);
    assert.equal(feb?.exitCount, 1);
    assert.equal(feb?.runningActive, 1);

    assert.equal(mar?.pullbackCount, 1);
    assert.equal(mar?.runningActive, 2);

    assert.equal(apr?.exitCount, 1);
    assert.equal(apr?.runningActive, 1);
  });

  it('recomputes running active when rows are filtered by month', () => {
    const full = buildMonthlyActivityChartData([
      baseTrade({ symbol: 'AAA', buyDate: '2024-01-15', firstHit: null, firstHitDate: null, result: 'OPEN' }),
      baseTrade({
        symbol: 'BBB',
        minDate: '2024-02-01',
        buyDate: '2024-02-12',
        firstHit: null,
        firstHitDate: null,
        result: 'OPEN',
        resultDate: null,
      }),
    ]);

    const sliced = filterMonthlyActivityRows(full, '2024-02-01');
    assert.equal(sliced.length, 1);
    assert.equal(sliced[0]?.buyCount, 1);
    assert.equal(sliced[0]?.exitCount, 0);
    assert.equal(sliced[0]?.runningActive, 1);
  });

  it('attaches month-end NIFTY close to activity rows', () => {
    const activity = buildMonthlyActivityChartData([
      baseTrade({ symbol: 'AAA', buyDate: '2024-01-15', firstHit: null, firstHitDate: null, result: 'OPEN' }),
      baseTrade({
        symbol: 'BBB',
        minDate: '2024-02-01',
        buyDate: '2024-02-12',
        firstHit: null,
        firstHitDate: null,
        result: 'OPEN',
        resultDate: null,
      }),
    ]);

    const withNifty = attachMonthlyNiftyBenchmark(activity, {
      label: 'NIFTY 50',
      startDate: '2024-01-01',
      points: [
        { date: '2024-01-10', pct: 0, close: 21500 },
        { date: '2024-01-31', pct: 2.5, close: 22037 },
        { date: '2024-02-15', pct: 4, close: 22360 },
        { date: '2024-02-29', pct: 5.1, close: 22600 },
      ],
    });

    assert.equal(withNifty.find((r) => r.sortKey === '2024-01')?.niftyClose, 22037);
    assert.equal(withNifty.find((r) => r.sortKey === '2024-02')?.niftyClose, 22600);

    const withoutBenchmark = attachMonthlyNiftyBenchmark(activity, null);
    assert.equal(withoutBenchmark.every((r) => r.niftyClose == null), true);
  });

  it('infers base close from a later point with price and pct', () => {
    const activity = buildMonthlyActivityChartData([
      baseTrade({ symbol: 'AAA', buyDate: '2024-02-12', firstHit: null, firstHitDate: null, result: 'OPEN' }),
    ]);

    const withNifty = attachMonthlyNiftyBenchmark(activity, {
      label: 'NIFTY 50',
      startDate: '2024-01-01',
      points: [
        { date: '2024-01-10', pct: 0 },
        { date: '2024-02-29', pct: 5, close: 21000 },
      ],
    });

    assert.equal(withNifty[0]?.niftyClose, 21000);
  });

  it('fills every calendar month between first and last activity month', () => {
    const activity = buildMonthlyActivityChartData([
      baseTrade({ symbol: 'AAA', buyDate: '2024-01-15', firstHit: null, firstHitDate: null, result: 'OPEN' }),
      baseTrade({
        symbol: 'BBB',
        minDate: '2024-03-01',
        buyDate: '2024-03-12',
        firstHit: null,
        firstHitDate: null,
        result: 'OPEN',
        resultDate: null,
      }),
    ]);

    const expanded = expandMonthlyActivityToFullRange(activity, {
      label: 'NIFTY 50',
      startDate: '2024-01-01',
      baseClose: 20000,
      points: [
        { date: '2024-01-31', pct: 0, close: 20000 },
        { date: '2024-02-29', pct: 1, close: 20200 },
        { date: '2024-03-29', pct: 2, close: 20400 },
      ],
    });

    assert.deepEqual(expanded.map((r) => r.sortKey), iterateMonthKeys('2024-01', '2024-03'));
    assert.equal(expanded[1]?.buyCount, 0);
    assert.equal(expanded[1]?.niftyClose, 20200);
  });
});
