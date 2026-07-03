import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { PricePathPoint } from '../types/index.js';
import { runCompleteExitStrategy } from './strategies/completeExitStrategy.js';
import { runPartialProfitBookingStrategy } from './strategies/partialProfitBookingStrategy.js';
import { simulateFromBacktestResults } from './positionEngine.js';
import type { PositionSignal } from './types.js';
import type { TradeResult } from '../types/index.js';

function pathFromPcts(points: Array<[string, number]>): PricePathPoint[] {
  return points.map(([date, pct]) => ({ date, pct }));
}

const baseSignal: PositionSignal = {
  symbol: 'TEST',
  minDate: '2024-01-01',
  buyDate: '2024-01-15',
  buyPrice: 100,
  pricePath: pathFromPcts([
    ['2024-01-15', 0],
    ['2024-02-01', 10],
    ['2024-02-15', 31],
  ]),
  latestClosePrice: 130,
};

describe('positionManagement', () => {
  it('Case 1 closes full position at target', () => {
    const result = runCompleteExitStrategy([baseSignal], {
      investmentPerTrade: 50000,
      targetPercent: 30,
      stoplossPercent: 30,
      sameDayHitMode: 'STOPLOSS_FIRST',
    });

    assert.equal(result.trades.length, 1);
    assert.equal(result.trades[0].status, 'CLOSED');
    assert.equal(result.trades[0].exitReason, 'TARGET');
    assert.equal(result.trades[0].sharesSold, result.trades[0].shares);
    assert.equal(result.metrics.completedTrades, 1);
    assert.equal(result.metrics.totalInvested, 50000);
  });

  it('Case 2 recovers investment at target and keeps runner', () => {
    const signal: PositionSignal = {
      ...baseSignal,
      pricePath: pathFromPcts([
        ['2024-01-15', 0],
        ['2024-02-15', 31],
        ['2024-03-15', 5],
      ]),
      latestClosePrice: 105,
    };

    const result = runPartialProfitBookingStrategy([signal], {
      investmentPerTrade: 50000,
      targetPercent: 30,
      stoplossPercent: 30,
      sameDayHitMode: 'STOPLOSS_FIRST',
      profitBookingMethod: 'RECOVER_INVESTMENT',
      sellPercent: 50,
    });

    const partial = result.trades.find((t) => t.exitType === 'PARTIAL_TARGET');
    assert.ok(partial);
    assert.ok(partial!.saleValue >= 49900 && partial!.saleValue <= 50100);
    assert.ok(partial!.remainingShares > 0);
  });

  it('filters signals by lookback period on buy date', () => {
    const oldTrade = {
      symbol: 'OLD',
      minDate: '2020-01-01',
      buyDate: '2020-02-01',
      buyPrice: 100,
      pricePath: pathFromPcts([['2020-02-01', 0], ['2020-03-01', 31]]),
      latestClosePrice: 130,
      status: 'SUCCESS',
      result: 'TARGET',
    } as TradeResult;

    const recentTrade = {
      symbol: 'NEW',
      minDate: '2024-01-01',
      buyDate: new Date().toISOString().slice(0, 10),
      buyPrice: 100,
      pricePath: pathFromPcts([[new Date().toISOString().slice(0, 10), 0]]),
      latestClosePrice: 100,
      status: 'SUCCESS',
      result: 'OPEN',
    } as TradeResult;

    const all = simulateFromBacktestResults([oldTrade, recentTrade], {
      backtestJobId: 'test',
      strategyId: 'COMPLETE_EXIT',
      investmentPerTrade: 50000,
      targetPercent: 30,
      stoplossPercent: 30,
      lookbackPeriod: 'all',
    });

    const oneYear = simulateFromBacktestResults([oldTrade, recentTrade], {
      backtestJobId: 'test',
      strategyId: 'COMPLETE_EXIT',
      investmentPerTrade: 50000,
      targetPercent: 30,
      stoplossPercent: 30,
      lookbackPeriod: '1y',
    });

    assert.equal(all.trades.length, 2);
    assert.equal(oneYear.trades.length, 1);
    assert.equal(oneYear.trades[0]?.symbol, 'NEW');
  });
});
