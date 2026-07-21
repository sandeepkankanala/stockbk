import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import type { TradeResult } from '../types/index.js';
import {
  buildSignalPullbackWorkbook,
  FSL_HEADERS,
  SIGNAL_HEADERS,
} from './signalPullbackExportService.js';

function trade(overrides: Partial<TradeResult>): TradeResult {
  return {
    symbol: 'ABC',
    minDate: '2021-05-02',
    buyPrice: 100,
    buyDate: '2021-06-15',
    result: 'TARGET',
    resultDate: '2021-07-01',
    firstHit: 'TARGET',
    firstHitDate: '2021-07-01',
    pullbackCycles: [],
    fslRecoveryPath: null,
    ...overrides,
  } as TradeResult;
}

describe('buildSignalPullbackWorkbook', () => {
  it('creates requested sheets, headers, result labels, cycles, and date differences', async () => {
    const results = [
      trade({
        pullbackCycles: [
          {
            cycleNumber: 1,
            targetDate: '2021-07-01',
            pullbackDate: '2021-07-15',
            result: 'TARGET',
            resultDate: '2021-08-01',
            daysFromPullback: 17,
          },
          {
            cycleNumber: 2,
            targetDate: '2021-08-01',
            pullbackDate: '2021-08-20',
            result: 'STOPLOSS',
            resultDate: '2021-09-01',
            daysFromPullback: 12,
          },
        ],
      }),
      trade({
        symbol: 'FSLCO',
        minDate: '2021-05-10',
        firstHit: 'STOPLOSS',
        firstHitDate: '2021-07-10',
        result: 'STOPLOSS',
        resultDate: '2021-07-10',
        stoplossHitDate: '2021-07-10',
        fslRecoveryPath: {
          fslDate: '2021-07-10',
          recoveryDate: '2021-08-01',
          targetAfterRecovery: true,
          targetAfterRecoveryDate: '2021-09-01',
          fslAfterRecoveryTarget: true,
          fslAfterRecoveryTargetDate: '2021-10-01',
        },
      }),
      trade({
        symbol: 'OPENCO',
        firstHit: null,
        firstHitDate: null,
        result: 'OPEN',
        resultDate: null,
      }),
      trade({
        symbol: 'NOBUY',
        buyPrice: 110,
        buyDate: null,
        firstHit: null,
        firstHitDate: null,
        result: 'NO_BREAKOUT',
        resultDate: null,
      }),
      trade({ symbol: 'ERR', result: 'ERROR' }),
    ];

    const buffer = await buildSignalPullbackWorkbook(results);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);

    assert.deepEqual(workbook.worksheets.map((sheet) => sheet.name), [
      'Signal & Pullbacks',
      'FSL Recovery',
    ]);

    const signal = workbook.getWorksheet('Signal & Pullbacks')!;
    assert.deepEqual(signal.getRow(1).values.slice(1), [...SIGNAL_HEADERS]);
    assert.equal(signal.rowCount, 5); // header + 4 non-error trades

    const abc = signal
      .getRows(2, signal.rowCount - 1)!
      .find((row) => row.getCell(2).value === 'ABC')!;
    assert.equal(abc.getCell(3).value, 100);
    assert.equal(abc.getCell(5).value, 1); // May → June
    assert.equal(abc.getCell(6).value, 'FTT');
    assert.equal(abc.getCell(8).value, 60); // Jul 1 − May 2
    assert.equal(abc.getCell(10).value, 'TARGET');
    assert.equal(abc.getCell(12).value, 31); // PB1 result − initial FTT
    assert.equal(abc.getCell(14).value, 'STOPLOSS');
    assert.equal(abc.getCell(16).value, 31); // PB2 result − PB1 result
    assert.equal(abc.getCell(1).numFmt, 'dd mmm yyyy');

    const open = signal
      .getRows(2, signal.rowCount - 1)!
      .find((row) => row.getCell(2).value === 'OPENCO')!;
    assert.equal(open.getCell(6).value, 'OPEN/SIDEWAYS');

    const noBuy = signal
      .getRows(2, signal.rowCount - 1)!
      .find((row) => row.getCell(2).value === 'NOBUY')!;
    assert.equal(noBuy.getCell(6).value, 'NO BUY');
    assert.equal(noBuy.getCell(4).value, null);

    const fsl = workbook.getWorksheet('FSL Recovery')!;
    assert.deepEqual(fsl.getRow(1).values.slice(1), [...FSL_HEADERS]);
    assert.equal(fsl.rowCount, 2);
    assert.equal(fsl.getRow(2).getCell(2).value, 'FSLCO');
    assert.equal(fsl.getRow(2).getCell(6).value, 61);
    assert.equal(fsl.getRow(2).getCell(8).value, 22);
    assert.equal(fsl.getRow(2).getCell(9).value, 'YES');
    assert.equal(fsl.getRow(2).getCell(11).value, 'YES');
  });

  it('keeps an empty FSL sheet with headers', async () => {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await buildSignalPullbackWorkbook([trade({})]));
    assert.equal(workbook.getWorksheet('FSL Recovery')!.rowCount, 1);
  });
});
