import ExcelJS from 'exceljs';
import type { PullbackCycleEvent, TradeResult } from '../types/index.js';
import { diffDays } from '../utils/dateParser.js';

const SIGNAL_HEADERS = [
  'Signal Date',
  'Symbol',
  'Buy Price',
  'Buy Date',
  'SB Diff (Months)',
  'Result',
  'Result Hit Date',
  'Result Diff (Days)',
  'Pullback 1 Date',
  'Pullback 1 Result',
  'Pullback 1 Result Date',
  'Pullback 1 Date Diff (Days)',
  'Pullback 2 Date',
  'Pullback 2 Result',
  'Pullback 2 Result Date',
  'Pullback 2 Date Diff (Days)',
] as const;

const FSL_HEADERS = [
  'Signal Date',
  'Symbol',
  'Buy Price',
  'Buy Date',
  'FSL Date',
  'FSL Diff (Days)',
  'Reverse Back To Buy Date',
  'Recovery Diff From FSL (Days)',
  'Target After Recovery',
  'Target After Recovery Date',
  'FSL Again After Recovery Target',
  'FSL Again Date',
] as const;

function isoToDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day) return null;
  return new Date(Date.UTC(year, month - 1, day));
}

function calendarMonthDiff(from: string | null, to: string | null): number | null {
  if (!from || !to) return null;
  const [fromYear, fromMonth] = from.split('-').map(Number);
  const [toYear, toMonth] = to.split('-').map(Number);
  if (!fromYear || !fromMonth || !toYear || !toMonth) return null;
  return (toYear - fromYear) * 12 + (toMonth - fromMonth);
}

function signalResult(trade: TradeResult): string {
  if (!trade.buyDate || trade.result === 'NO_BREAKOUT') return 'NO BUY';
  if (trade.firstHit === 'TARGET') return 'FTT';
  if (trade.firstHit === 'STOPLOSS') return 'FSL';
  return 'OPEN/SIDEWAYS';
}

function cycle(trade: TradeResult, number: 1 | 2): PullbackCycleEvent | null {
  return trade.pullbackCycles?.find((item) => item.cycleNumber === number) ?? null;
}

export function signalTradeRow(trade: TradeResult): unknown[] {
  const pb1 = cycle(trade, 1);
  const pb2 = cycle(trade, 2);
  const resultHitDate = trade.firstHitDate;

  return [
    isoToDate(trade.minDate),
    trade.symbol,
    trade.buyPrice,
    isoToDate(trade.buyDate),
    calendarMonthDiff(trade.minDate, trade.buyDate),
    signalResult(trade),
    isoToDate(resultHitDate),
    resultHitDate ? diffDays(trade.minDate, resultHitDate) : null,
    isoToDate(pb1?.pullbackDate),
    pb1?.result ?? null,
    isoToDate(pb1?.resultDate),
    pb1?.resultDate && trade.firstHitDate
      ? diffDays(trade.firstHitDate, pb1.resultDate)
      : null,
    isoToDate(pb2?.pullbackDate),
    pb2?.result ?? null,
    isoToDate(pb2?.resultDate),
    pb2?.resultDate && pb1?.resultDate
      ? diffDays(pb1.resultDate, pb2.resultDate)
      : null,
  ];
}

export function fslRecoveryRow(trade: TradeResult): unknown[] {
  const path = trade.fslRecoveryPath;
  const fslDate = path?.fslDate ?? trade.stoplossHitDate;
  const recoveryDate = path?.recoveryDate ?? trade.recoveryDate;

  return [
    isoToDate(trade.minDate),
    trade.symbol,
    trade.buyPrice,
    isoToDate(trade.buyDate),
    isoToDate(fslDate),
    fslDate ? diffDays(trade.minDate, fslDate) : null,
    isoToDate(recoveryDate),
    fslDate && recoveryDate ? diffDays(fslDate, recoveryDate) : null,
    path?.targetAfterRecovery ? 'YES' : 'NO',
    isoToDate(path?.targetAfterRecoveryDate),
    path?.fslAfterRecoveryTarget ? 'YES' : 'NO',
    isoToDate(path?.fslAfterRecoveryTargetDate),
  ];
}

function styleSheet(
  sheet: ExcelJS.Worksheet,
  dateColumns: number[],
  widths: number[]
): void {
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: sheet.columnCount },
  };

  const header = sheet.getRow(1);
  header.font = { bold: true };
  header.alignment = { vertical: 'middle', horizontal: 'center' };
  header.height = 24;

  sheet.columns.forEach((column, index) => {
    column.width = widths[index] ?? 18;
  });
  for (const columnNumber of dateColumns) {
    sheet.getColumn(columnNumber).numFmt = 'dd mmm yyyy';
  }
}

export async function buildSignalPullbackWorkbook(results: TradeResult[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'NSE Breakout Backtest';
  workbook.created = new Date();

  const sorted = results
    .filter((trade) => trade.result !== 'ERROR')
    .sort(
      (a, b) =>
        a.minDate.localeCompare(b.minDate) || a.symbol.localeCompare(b.symbol)
    );

  const signalSheet = workbook.addWorksheet('Signal & Pullbacks');
  signalSheet.addRow([...SIGNAL_HEADERS]);
  for (const trade of sorted) signalSheet.addRow(signalTradeRow(trade));
  styleSheet(
    signalSheet,
    [1, 4, 7, 9, 11, 13, 15],
    [15, 18, 13, 15, 16, 18, 17, 18, 17, 18, 20, 23, 17, 18, 20, 23]
  );

  const fslSheet = workbook.addWorksheet('FSL Recovery');
  fslSheet.addRow([...FSL_HEADERS]);
  for (const trade of sorted.filter((item) => item.firstHit === 'STOPLOSS')) {
    fslSheet.addRow(fslRecoveryRow(trade));
  }
  styleSheet(
    fslSheet,
    [1, 4, 5, 7, 10, 12],
    [15, 18, 13, 15, 15, 17, 24, 27, 22, 25, 31, 19]
  );

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export { FSL_HEADERS, SIGNAL_HEADERS };
