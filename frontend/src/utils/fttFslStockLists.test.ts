import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFslStockList,
  buildFttStockList,
  buildSlTillDateStockList,
  buildTargetAfterFslList,
  buildTargetAfterPullbackList,
  computeDaysBuckets,
  computeHitDaysStats,
  computeMpPctStats,
  computePctFallStats,
  daysFromHitRows,
} from './fttFslStockLists.js';
import type { TradeResult } from '../types/index.js';

function base(overrides: Partial<TradeResult>): TradeResult {
  return {
    symbol: 'TEST.NS',
    minDate: '2024-01-01',
    buyPrice: 100,
    buyDate: '2024-02-01',
    targetPrice: 130,
    stoplossPrice: 70,
    result: 'TARGET',
    resultDate: '2024-03-01',
    days: 29,
    status: 'SUCCESS',
    errorMessage: null,
    monthHighDate: null,
    breakoutCandleHigh: null,
    exitPrice: 130,
    latestClosePrice: null,
    pctFromBuyPrice: 30,
    distToNearBand: null,
    investmentAmount: null,
    exitValue: null,
    pnl: null,
    returnPercent: null,
    stoplossHitTillDate: false,
    stoplossHitDate: null,
    stoplossHitDays: null,
    targetHitTillDate: true,
    targetHitDate: '2024-03-01',
    targetHitDays: 29,
    firstHit: 'TARGET',
    firstHitDate: '2024-03-01',
    firstHitDays: 29,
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
    targetAfterRecoveryDate: null,
    newAthAfterRecoveryTargetDate: null,
    pricePath: null,
    athEvents: null,
    ...overrides,
  };
}

describe('fttFslStockLists', () => {
  it('builds FTT rows with buy, hit date, and days', () => {
    const rows = buildFttStockList([base({ symbol: 'AAA.NS', maxFallFromMonthlyEma50BeforeFirstHit: 8.5, maxFallFromMidpointBeforeFirstHit: 12.3, midpointPrice: 95.5 })]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.symbol, 'AAA.NS');
    assert.equal(rows[0]!.buyDate, '2024-02-01');
    assert.equal(rows[0]!.hitDate, '2024-03-01');
    assert.equal(rows[0]!.days, 29);
    assert.equal(rows[0]!.pctFall, 8.5);
    assert.equal(rows[0]!.mpPct, 12.3);
    assert.equal(rows[0]!.mpPrice, 95.5);
    assert.equal(rows[0]!.pctChgMb, -4.5);
  });

  it('builds FSL rows', () => {
    const rows = buildFslStockList([
      base({
        symbol: 'BBB.NS',
        result: 'STOPLOSS',
        firstHit: 'STOPLOSS',
        firstHitDate: '2024-02-20',
        firstHitDays: 19,
        stoplossHitDate: '2024-02-20',
        stoplossHitDays: 19,
        targetHitDate: null,
      }),
    ]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.hitDate, '2024-02-20');
    assert.equal(rows[0]!.days, 19);
  });

  it('builds till-date SL rows', () => {
    const rows = buildSlTillDateStockList([
      base({
        symbol: 'CCC.NS',
        result: 'OPEN',
        firstHit: null,
        stoplossHitTillDate: true,
        stoplossHitDate: '2024-04-10',
        stoplossHitDays: 69,
      }),
    ]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.hitDate, '2024-04-10');
    assert.equal(rows[0]!.days, 69);
  });

  it('computes pct fall stats and buckets', () => {
    const stats = computePctFallStats([
      { symbol: 'A', buyDate: '2024-01-01', hitDate: '2024-02-01', days: 10, pctFall: 5, mpPct: 6, mpPrice: 100, pctChgMb: 0, niftyAboveEma50: null, niftyAboveEma200: null, signalLowToHighPct: null, signalOpenToClosePct: null },
      { symbol: 'B', buyDate: '2024-01-01', hitDate: '2024-02-01', days: 10, pctFall: 15, mpPct: 18, mpPrice: 110, pctChgMb: 10, niftyAboveEma50: null, niftyAboveEma200: null, signalLowToHighPct: null, signalOpenToClosePct: null },
      { symbol: 'C', buyDate: '2024-01-01', hitDate: '2024-02-01', days: 10, pctFall: 25, mpPct: 22, mpPrice: 120, pctChgMb: 20, niftyAboveEma50: null, niftyAboveEma200: null, signalLowToHighPct: null, signalOpenToClosePct: null },
    ]);
    assert.equal(stats.min, 5);
    assert.equal(stats.max, 25);
    assert.equal(stats.buckets.lte10, 1);
    assert.equal(stats.buckets.between10And20, 1);
    assert.equal(stats.buckets.gt20, 1);
  });

  it('computes MP% stats and buckets', () => {
    const stats = computeMpPctStats([
      { symbol: 'A', buyDate: '2024-01-01', hitDate: '2024-02-01', days: 10, pctFall: null, mpPct: 5, mpPrice: null, pctChgMb: null, niftyAboveEma50: null, niftyAboveEma200: null, signalLowToHighPct: null, signalOpenToClosePct: null },
      { symbol: 'B', buyDate: '2024-01-01', hitDate: '2024-02-01', days: 10, pctFall: null, mpPct: 15, mpPrice: null, pctChgMb: null, niftyAboveEma50: null, niftyAboveEma200: null, signalLowToHighPct: null, signalOpenToClosePct: null },
      { symbol: 'C', buyDate: '2024-01-01', hitDate: '2024-02-01', days: 10, pctFall: null, mpPct: 25, mpPrice: null, pctChgMb: null, niftyAboveEma50: null, niftyAboveEma200: null, signalLowToHighPct: null, signalOpenToClosePct: null },
    ]);
    assert.equal(stats.min, 5);
    assert.equal(stats.max, 25);
    assert.equal(stats.buckets.lte10, 1);
    assert.equal(stats.buckets.between10And20, 1);
    assert.equal(stats.buckets.gt20, 1);
  });

  it('computes hit days stats', () => {
    const stats = computeHitDaysStats([
      { symbol: 'A', buyDate: '2024-01-01', hitDate: '2024-01-11', days: 10, pctFall: null, mpPct: null, mpPrice: null, pctChgMb: null, niftyAboveEma50: null, niftyAboveEma200: null, signalLowToHighPct: null, signalOpenToClosePct: null },
      { symbol: 'B', buyDate: '2024-01-01', hitDate: '2024-01-21', days: 20, pctFall: null, mpPct: null, mpPrice: null, pctChgMb: null, niftyAboveEma50: null, niftyAboveEma200: null, signalLowToHighPct: null, signalOpenToClosePct: null },
    ]);
    assert.equal(stats.min, 10);
    assert.equal(stats.max, 20);
    assert.equal(stats.avg, 15);
    assert.equal(stats.count, 2);
  });

  it('computes days buckets for FTT timing', () => {
    const stats = computeDaysBuckets([10, 80, 200, 300, 400, 600, 800]);
    assert.equal(stats.total, 7);
    assert.equal(stats.buckets[0]!.label, '<50 DAYS');
    assert.equal(stats.buckets[0]!.count, 1);
    assert.equal(stats.buckets[1]!.label, '<120 DAYS');
    assert.equal(stats.buckets[1]!.count, 1);
    assert.equal(stats.buckets[2]!.label, '<240 DAYS');
    assert.equal(stats.buckets[2]!.count, 1);
    assert.equal(stats.buckets[3]!.label, '<365 DAYS');
    assert.equal(stats.buckets[3]!.count, 1);
    assert.equal(stats.buckets[4]!.label, '<500 DAYS');
    assert.equal(stats.buckets[4]!.count, 1);
    assert.equal(stats.buckets[5]!.label, '<700 DAYS');
    assert.equal(stats.buckets[5]!.count, 1);
    assert.equal(stats.buckets[6]!.label, '>700 DAYS');
    assert.equal(stats.buckets[6]!.count, 1);
  });

  it('builds target after FSL with days from FSL to target', () => {
    const rows = buildTargetAfterFslList([
      base({
        symbol: 'FSL.NS',
        result: 'STOPLOSS',
        firstHit: 'STOPLOSS',
        firstHitDate: '2024-02-20',
        stoplossHitDate: '2024-02-20',
        stoplossHitDays: 19,
        targetAfterStoplossHit: true,
        targetAfterStoplossDate: '2024-05-01',
        targetHitDate: null,
      }),
    ]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.hitDate, '2024-05-01');
    assert.equal(rows[0]!.days, 71);
    assert.equal(computeDaysBuckets(daysFromHitRows(rows)).total, 1);
  });

  it('builds target after pullback rows from full universe', () => {
    const rows = buildTargetAfterPullbackList([
      base({
        symbol: 'PB.NS',
        lowHitBuyAfterFtt: true,
        lowHitBuyAfterFttDate: '2024-03-15',
        firstHitAfterPullback: 'TARGET',
        firstHitAfterPullbackDate: '2024-04-01',
        targetAfterPullbackHit: true,
        targetAfterPullbackDate: '2024-04-01',
      }),
    ]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.hitDate, '2024-04-01');
    assert.equal(rows[0]!.days, 60);
  });
});
