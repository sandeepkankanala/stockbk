import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { OhlcvBar } from '../types/index.js';
import { analyzeFslRecoveryPath, analyzePullbackCycles } from './tradeCycleAnalysis.js';

function bar(date: string, high: number, low: number): OhlcvBar {
  return { date, open: 100, high, low, close: 100, volume: 1 };
}

describe('analyzePullbackCycles', () => {
  it('tracks two FTT pullback cycles and results', () => {
    const bars = [
      bar('2024-01-10', 131, 110), // initial FTT
      bar('2024-01-20', 110, 99), // PB1
      bar('2024-02-01', 131, 105), // PB1 target
      bar('2024-02-15', 108, 98), // PB2
      bar('2024-03-01', 110, 69), // PB2 stop
    ];

    const cycles = analyzePullbackCycles(
      bars,
      'TARGET',
      '2024-01-10',
      100,
      130,
      70,
      'STOPLOSS_FIRST'
    );

    assert.deepEqual(cycles, [
      {
        cycleNumber: 1,
        targetDate: '2024-01-10',
        pullbackDate: '2024-01-20',
        result: 'TARGET',
        resultDate: '2024-02-01',
        daysFromPullback: 12,
      },
      {
        cycleNumber: 2,
        targetDate: '2024-02-01',
        pullbackDate: '2024-02-15',
        result: 'STOPLOSS',
        resultDate: '2024-03-01',
        daysFromPullback: 15,
      },
    ]);
  });

  it('reports OPEN after a pullback with no later boundary', () => {
    const cycles = analyzePullbackCycles(
      [bar('2024-01-10', 131, 110), bar('2024-01-20', 110, 99)],
      'TARGET',
      '2024-01-10',
      100,
      130,
      70,
      'STOPLOSS_FIRST'
    );
    assert.equal(cycles.length, 1);
    assert.equal(cycles[0]!.result, 'OPEN');
    assert.equal(cycles[0]!.resultDate, null);
  });

  it('uses same-day mode after pullback', () => {
    const bars = [
      bar('2024-01-10', 131, 110),
      bar('2024-01-20', 110, 99),
      bar('2024-02-01', 131, 69),
    ];
    assert.equal(
      analyzePullbackCycles(
        bars,
        'TARGET',
        '2024-01-10',
        100,
        130,
        70,
        'STOPLOSS_FIRST'
      )[0]!.result,
      'STOPLOSS'
    );
    assert.equal(
      analyzePullbackCycles(
        bars,
        'TARGET',
        '2024-01-10',
        100,
        130,
        70,
        'TARGET_FIRST'
      )[0]!.result,
      'TARGET'
    );
  });
});

describe('analyzeFslRecoveryPath', () => {
  it('tracks FSL recovery, target, then later FSL', () => {
    const path = analyzeFslRecoveryPath(
      [
        bar('2024-01-10', 90, 69),
        bar('2024-01-20', 101, 80),
        bar('2024-02-01', 131, 100),
        bar('2024-03-01', 100, 69),
      ],
      'STOPLOSS',
      '2024-01-10',
      100,
      130,
      70
    );

    assert.deepEqual(path, {
      fslDate: '2024-01-10',
      recoveryDate: '2024-01-20',
      targetAfterRecovery: true,
      targetAfterRecoveryDate: '2024-02-01',
      fslAfterRecoveryTarget: true,
      fslAfterRecoveryTargetDate: '2024-03-01',
    });
  });

  it('returns a partial path when recovery has not happened', () => {
    const path = analyzeFslRecoveryPath(
      [bar('2024-01-10', 90, 69), bar('2024-02-01', 95, 80)],
      'STOPLOSS',
      '2024-01-10',
      100,
      130,
      70
    );
    assert.equal(path?.recoveryDate, null);
    assert.equal(path?.targetAfterRecovery, false);
    assert.equal(path?.fslAfterRecoveryTarget, false);
  });
});
