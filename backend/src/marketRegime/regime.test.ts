import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { classifyMarketRegimes, lookupRegime } from './regimeClassifier.js';
import { DEFAULT_REGIME_THRESHOLDS } from './regimeConfig.js';
import { tagTradesWithRegime, buildStrategyRegimeStats, isPrimaryTrade } from './regimeMetrics.js';
import type { OhlcvBar, TradeResult } from '../types/index.js';

function makeBars(count: number, startPrice = 100): OhlcvBar[] {
  const bars: OhlcvBar[] = [];
  let price = startPrice;
  for (let i = 0; i < count; i++) {
    const date = new Date('2010-01-01');
    date.setDate(date.getDate() + i);
    price += i % 50 < 25 ? 0.5 : -0.3;
    bars.push({
      date: date.toISOString().slice(0, 10),
      open: price,
      high: price + 1,
      low: price - 1,
      close: price,
      volume: 1000,
    });
  }
  return bars;
}

describe('marketRegime', () => {
  it('classifies NIFTY days into regimes', () => {
    const bars = makeBars(300);
    const days = classifyMarketRegimes(bars, DEFAULT_REGIME_THRESHOLDS);
    assert.ok(days.length > 50);
    for (const d of days) {
      assert.ok(['BULL', 'BEAR', 'SIDEWAYS', 'RECOVERY'].includes(d.regime));
    }
  });

  it('lookupRegime finds on-or-before date', () => {
    const bars = makeBars(250);
    const days = classifyMarketRegimes(bars, DEFAULT_REGIME_THRESHOLDS);
    const mid = days[Math.floor(days.length / 2)]!;
    const found = lookupRegime(days, mid.date);
    assert.equal(found, mid.regime);
  });

  it('tags trades with regime on buy date', () => {
    const bars = makeBars(250);
    const days = classifyMarketRegimes(bars, DEFAULT_REGIME_THRESHOLDS);
    const buyDate = days[days.length - 1]!.date;
    const trade: TradeResult = {
      symbol: 'RELIANCE.NS',
      minDate: '2020-01-01',
      buyPrice: 100,
      buyDate,
      targetPrice: 130,
      stoplossPrice: 70,
      result: 'TARGET',
      resultDate: buyDate,
      days: 10,
      status: 'SUCCESS',
      errorMessage: null,
      monthHighDate: null,
      breakoutCandleHigh: null,
      exitPrice: 130,
      latestClosePrice: null,
      pctFromBuyPrice: 30,
      distToNearBand: null,
      investmentAmount: 100000,
      exitValue: 130000,
      pnl: 30000,
      returnPercent: 30,
      stoplossHitTillDate: null,
      stoplossHitDate: null,
      stoplossHitDays: null,
      targetHitTillDate: true,
      targetHitDate: buyDate,
      targetHitDays: 10,
      firstHit: 'TARGET',
      firstHitDate: buyDate,
      firstHitDays: 10,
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
    };
    assert.ok(isPrimaryTrade(trade));
    const tagged = tagTradesWithRegime([trade], days, lookupRegime);
    assert.equal(tagged.length, 1);
    assert.equal(tagged[0]!.buyDate, buyDate);
    assert.ok(tagged[0]!.marketRegime);

    const stats = buildStrategyRegimeStats(
      [trade],
      tagged[0]!.marketRegime,
      tagged,
      false,
      30,
      30,
      100000
    );
    assert.equal(stats.trades, 1);
    assert.equal(stats.wins, 1);
  });
});
