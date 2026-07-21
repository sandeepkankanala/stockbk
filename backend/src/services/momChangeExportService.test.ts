import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildMomPeriods,
  buildMomChangeRowFromMonthly,
  buildPullbackMomRowFromMonthly,
  formatMonthLabel,
  periodLabel,
  signalMonthCandlePcts,
} from './momChangeExportService.js';
import type { MonthlyBar } from '../scanner/monthlyBars.js';
import type { TradeResult } from '../types/index.js';

function mb(monthKey: string, close: number): MonthlyBar {
  return {
    date: `${monthKey}-28`,
    monthKey,
    open: close,
    high: close,
    low: close,
    close,
  };
}

function trade(over: Record<string, unknown> = {}): TradeResult {
  return {
    symbol: 'ABC',
    minDate: '2025-05-10',
    buyDate: '2025-06-05',
    result: 'TARGET',
    status: 'SUCCESS',
    firstHit: 'TARGET',
    targetHitDate: '2025-08-15',
    ...over,
  } as unknown as TradeResult;
}

describe('momChangeExportService', () => {
  it('formats month and period labels', () => {
    assert.equal(formatMonthLabel('2025-05'), 'MAY 2025');
    assert.equal(periodLabel('2025-05', '2025-06'), 'MAY 2025-JUN 2025');
  });

  it('computes MoM %chg from previous month close to next month close', () => {
    const monthly = [
      mb('2025-05', 100),
      mb('2025-06', 110),
      mb('2025-07', 99),
      mb('2025-08', 120),
    ];
    const periods = buildMomPeriods(monthly, '2025-05', '2025-08', '2025-06', '2025-08');
    assert.equal(periods.length, 3);
    assert.equal(periods[0]!.label, 'MAY 2025-JUN 2025');
    assert.equal(periods[0]!.pctChg, 10);
    assert.equal(periods[0]!.isBuyMonth, true);
    assert.equal(periods[0]!.isTargetMonth, false);
    assert.equal(periods[1]!.pctChg, -10);
    assert.equal(periods[2]!.pctChg, Math.round(((120 - 99) / 99) * 10000) / 100);
    assert.equal(periods[2]!.isTargetMonth, true);
  });

  it('builds row until target month with buy/target flags', () => {
    const monthly = [
      mb('2025-05', 100),
      mb('2025-06', 110),
      mb('2025-07', 115),
      mb('2025-08', 130),
      mb('2025-09', 140),
    ];
    const row = buildMomChangeRowFromMonthly(trade(), monthly);
    assert.equal(row.signalMonth, 'MAY 2025');
    assert.equal(row.buyMonth, 'JUN 2025');
    assert.equal(row.targetMonth, 'AUG 2025');
    assert.equal(row.endReason, 'TARGET');
    assert.equal(row.periods.length, 3);
    assert.ok(row.periods.some((p) => p.isBuyMonth));
    assert.ok(row.periods.some((p) => p.isTargetMonth));
    assert.ok(!row.periods.some((p) => p.toKey === '2025-09'));
  });

  it('computes signal-month candle low→high and open→close %', () => {
    const monthly = [
      mb('2025-05', 100),
      mb('2025-06', 110),
      mb('2025-07', 115),
      mb('2025-08', 130),
    ];
    // override May OHLC
    monthly[0] = {
      date: '2025-05-28',
      monthKey: '2025-05',
      open: 100,
      high: 120,
      low: 90,
      close: 110,
    };
    const candle = signalMonthCandlePcts(monthly, '2025-05');
    assert.equal(candle.lowToHighPct, Math.round(((120 - 90) / 90) * 10000) / 100);
    assert.equal(candle.openToClosePct, 10);

    const row = buildMomChangeRowFromMonthly(trade(), monthly);
    assert.equal(row.signalMonthLowToHighPct, candle.lowToHighPct);
    assert.equal(row.signalMonthOpenToClosePct, 10);
  });

  it('builds pullback MoM from pullback month until result', () => {
    const monthly = [
      mb('2025-08', 130),
      mb('2025-09', 100),
      mb('2025-10', 105),
      mb('2025-11', 140),
      mb('2025-12', 150),
    ];
    const row = buildPullbackMomRowFromMonthly(
      trade({ symbol: 'ABC' }),
      {
        cycleNumber: 1,
        targetDate: '2025-08-15',
        pullbackDate: '2025-09-10',
        result: 'TARGET',
        resultDate: '2025-11-20',
        daysFromPullback: 71,
      },
      monthly
    );
    assert.equal(row.pullbackMonth, 'SEP 2025');
    assert.equal(row.result, 'TARGET');
    assert.equal(row.resultMonth, 'NOV 2025');
    assert.equal(row.periods.length, 2);
    assert.equal(row.periods[0]!.label, 'SEP 2025-OCT 2025');
    assert.equal(row.periods[0]!.isBuyMonth, true);
    assert.equal(row.periods[1]!.isTargetMonth, true);
    assert.ok(!row.periods.some((p) => p.toKey === '2025-12'));
  });
});
