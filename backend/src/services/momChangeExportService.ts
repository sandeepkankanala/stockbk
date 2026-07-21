import ExcelJS from 'exceljs';
import pLimit from 'p-limit';
import type { TradeResult } from '../types/index.js';
import { dayjs } from '../utils/dateParser.js';
import { aggregateDailyToMonthly, type MonthlyBar } from '../scanner/monthlyBars.js';
import { yahooFinanceService } from './yahooFinanceService.js';
import { config } from '../config/defaults.js';

export interface MomPeriod {
  /** YYYY-MM of from month */
  fromKey: string;
  /** YYYY-MM of to month */
  toKey: string;
  label: string;
  pctChg: number;
  /** Period ends in pullback/buy start marker month */
  isBuyMonth: boolean;
  /** Period ends in target/result marker month */
  isTargetMonth: boolean;
  /** Period ends in stoploss result month (pullback path) */
  isStoplossMonth?: boolean;
}

export interface MomChangeRow {
  symbol: string;
  signalMonth: string;
  signalMonthKey: string;
  /** (high − low) / low × 100 for signal-month candle */
  signalMonthLowToHighPct: number | null;
  /** (close − open) / open × 100 for signal-month candle */
  signalMonthOpenToClosePct: number | null;
  buyMonth: string | null;
  buyMonthKey: string | null;
  targetMonth: string | null;
  targetMonthKey: string | null;
  endReason: 'TARGET' | 'STOPLOSS' | 'OPEN' | 'NO_BUY' | 'NO_DATA';
  periods: MomPeriod[];
  error?: string;
}

export interface PullbackMomChangeRow {
  symbol: string;
  cycleNumber: 1 | 2;
  pullbackDate: string;
  pullbackMonth: string;
  pullbackMonthKey: string;
  result: 'TARGET' | 'STOPLOSS' | 'OPEN';
  resultDate: string | null;
  resultMonth: string | null;
  resultMonthKey: string | null;
  periods: MomPeriod[];
  error?: string;
}

const BUY_FILL = '1A237E';
const TARGET_FILL = '1B5E20';
const STOPLOSS_FILL = 'B71C1C';
const BUY_AND_TARGET_FILL = '4A148C';
const HEADER_FILL = '263238';
const PULLBACK_FILL = '0D47A1';

export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

export function formatMonthLabel(key: string): string {
  const d = dayjs(`${key}-01`);
  return d.isValid() ? d.format('MMM YYYY').toUpperCase() : key.toUpperCase();
}

export function periodLabel(fromKey: string, toKey: string): string {
  return `${formatMonthLabel(fromKey)}-${formatMonthLabel(toKey)}`;
}

/** Signal-month candle: (high−low)/low and (close−open)/open as %. */
export function signalMonthCandlePcts(monthly: MonthlyBar[], signalKey: string): {
  lowToHighPct: number | null;
  openToClosePct: number | null;
} {
  const bar = monthly.find((m) => m.monthKey === signalKey);
  if (!bar) return { lowToHighPct: null, openToClosePct: null };
  const lowToHighPct =
    bar.low > 0 ? Math.round(((bar.high - bar.low) / bar.low) * 10000) / 100 : null;
  const openToClosePct =
    bar.open > 0 ? Math.round(((bar.close - bar.open) / bar.open) * 10000) / 100 : null;
  return { lowToHighPct, openToClosePct };
}

function resolveEndIso(trade: TradeResult): { endIso: string | null; reason: MomChangeRow['endReason'] } {
  if (!trade.buyDate || trade.result === 'NO_BREAKOUT') {
    return { endIso: null, reason: 'NO_BUY' };
  }
  if (trade.firstHit === 'TARGET' && trade.targetHitDate) {
    return { endIso: trade.targetHitDate, reason: 'TARGET' };
  }
  if (trade.firstHit === 'STOPLOSS' && trade.stoplossHitDate) {
    return { endIso: trade.stoplossHitDate, reason: 'STOPLOSS' };
  }
  if (trade.resultDate) {
    return { endIso: trade.resultDate, reason: trade.result === 'OPEN' ? 'OPEN' : 'OPEN' };
  }
  return { endIso: dayjs().format('YYYY-MM-DD'), reason: 'OPEN' };
}

/**
 * MoM %chg = (nextMonthClose − prevMonthClose) / prevMonthClose × 100
 * from startKey through endKey (inclusive).
 */
export function buildMomPeriods(
  monthly: MonthlyBar[],
  startKey: string,
  endKey: string,
  buyKey: string | null,
  targetKey: string | null,
  stoplossKey: string | null = null
): MomPeriod[] {
  const inRange = monthly.filter((m) => m.monthKey >= startKey && m.monthKey <= endKey);
  if (inRange.length < 2) return [];

  const periods: MomPeriod[] = [];
  for (let i = 0; i < inRange.length - 1; i++) {
    const from = inRange[i]!;
    const to = inRange[i + 1]!;
    if (from.close <= 0) continue;
    const pctChg = Math.round(((to.close - from.close) / from.close) * 10000) / 100;
    periods.push({
      fromKey: from.monthKey,
      toKey: to.monthKey,
      label: periodLabel(from.monthKey, to.monthKey),
      pctChg,
      isBuyMonth: buyKey != null && to.monthKey === buyKey,
      isTargetMonth: targetKey != null && to.monthKey === targetKey,
      isStoplossMonth: stoplossKey != null && to.monthKey === stoplossKey,
    });
  }
  return periods;
}

export function buildMomChangeRowFromMonthly(
  trade: TradeResult,
  monthly: MonthlyBar[],
  error?: string
): MomChangeRow {
  const signalKey = monthKey(trade.minDate);
  const buyKey = trade.buyDate ? monthKey(trade.buyDate) : null;
  const targetKey =
    trade.firstHit === 'TARGET' && trade.targetHitDate ? monthKey(trade.targetHitDate) : null;
  const { endIso, reason } = resolveEndIso(trade);
  const candle = signalMonthCandlePcts(monthly, signalKey);

  const base = {
    symbol: trade.symbol,
    signalMonth: formatMonthLabel(signalKey),
    signalMonthKey: signalKey,
    signalMonthLowToHighPct: candle.lowToHighPct,
    signalMonthOpenToClosePct: candle.openToClosePct,
    buyMonth: buyKey ? formatMonthLabel(buyKey) : null,
    buyMonthKey: buyKey,
  };

  if (error) {
    return {
      ...base,
      targetMonth: targetKey ? formatMonthLabel(targetKey) : null,
      targetMonthKey: targetKey,
      endReason: reason,
      periods: [],
      error,
    };
  }

  if (!endIso || reason === 'NO_BUY') {
    return {
      ...base,
      targetMonth: null,
      targetMonthKey: null,
      endReason: 'NO_BUY',
      periods: [],
    };
  }

  const endKey = monthKey(endIso);
  const periods = buildMomPeriods(monthly, signalKey, endKey, buyKey, targetKey);

  return {
    ...base,
    targetMonth: targetKey ? formatMonthLabel(targetKey) : null,
    targetMonthKey: targetKey,
    endReason: reason,
    periods,
    error: periods.length === 0 ? 'Insufficient monthly data' : undefined,
  };
}

async function loadMonthlyForTrade(trade: TradeResult): Promise<{ monthly: MonthlyBar[]; error?: string }> {
  const { bars, error } = await yahooFinanceService.fetchForSymbol(trade.symbol, trade.minDate);
  if (error || bars.length === 0) {
    return { monthly: [], error: error ?? 'No price data' };
  }
  return { monthly: aggregateDailyToMonthly(bars) };
}

export function buildPullbackMomRowFromMonthly(
  trade: TradeResult,
  cycle: NonNullable<TradeResult['pullbackCycles']>[number],
  monthly: MonthlyBar[],
  error?: string
): PullbackMomChangeRow {
  const pullbackKey = monthKey(cycle.pullbackDate);
  const resultKey = cycle.resultDate ? monthKey(cycle.resultDate) : null;
  const endIso =
    cycle.resultDate ??
    (cycle.result === 'OPEN' ? dayjs().format('YYYY-MM-DD') : cycle.pullbackDate);
  const endKey = monthKey(endIso);

  const targetKey = cycle.result === 'TARGET' ? resultKey : null;
  const stoplossKey = cycle.result === 'STOPLOSS' ? resultKey : null;

  if (error) {
    return {
      symbol: trade.symbol,
      cycleNumber: cycle.cycleNumber,
      pullbackDate: cycle.pullbackDate,
      pullbackMonth: formatMonthLabel(pullbackKey),
      pullbackMonthKey: pullbackKey,
      result: cycle.result,
      resultDate: cycle.resultDate,
      resultMonth: resultKey ? formatMonthLabel(resultKey) : null,
      resultMonthKey: resultKey,
      periods: [],
      error,
    };
  }

  // Highlight: first MoM out of pullback month (from=pullback); result TARGET/SL as end month
  const periods = buildMomPeriods(
    monthly,
    pullbackKey,
    endKey,
    null,
    targetKey,
    stoplossKey
  ).map((p) => ({
    ...p,
    isBuyMonth: p.fromKey === pullbackKey,
  }));

  return {
    symbol: trade.symbol,
    cycleNumber: cycle.cycleNumber,
    pullbackDate: cycle.pullbackDate,
    pullbackMonth: formatMonthLabel(pullbackKey),
    pullbackMonthKey: pullbackKey,
    result: cycle.result,
    resultDate: cycle.resultDate,
    resultMonth: resultKey ? formatMonthLabel(resultKey) : null,
    resultMonthKey: resultKey,
    periods,
    error: periods.length === 0 ? 'Insufficient monthly data' : undefined,
  };
}

export async function buildMomChangeRows(results: TradeResult[]): Promise<MomChangeRow[]> {
  const limit = pLimit(config.symbolConcurrency);
  const actionable = results.filter(
    (r) => r.status === 'SUCCESS' && r.buyDate && r.result !== 'NO_BREAKOUT' && r.result !== 'ERROR'
  );

  return Promise.all(
    actionable.map((trade) =>
      limit(async () => {
        const { monthly, error } = await loadMonthlyForTrade(trade);
        return buildMomChangeRowFromMonthly(trade, monthly, error);
      })
    )
  );
}

export async function buildPullbackMomChangeRows(
  results: TradeResult[]
): Promise<PullbackMomChangeRow[]> {
  const limit = pLimit(config.symbolConcurrency);
  const withCycles = results.filter(
    (r) => r.status === 'SUCCESS' && (r.pullbackCycles?.length ?? 0) > 0
  );

  const nested = await Promise.all(
    withCycles.map((trade) =>
      limit(async () => {
        const { monthly, error } = await loadMonthlyForTrade(trade);
        return (trade.pullbackCycles ?? []).map((cycle) =>
          buildPullbackMomRowFromMonthly(trade, cycle, monthly, error)
        );
      })
    )
  );

  return nested.flat().sort((a, b) => {
    const sym = a.symbol.localeCompare(b.symbol);
    if (sym !== 0) return sym;
    return a.cycleNumber - b.cycleNumber || a.pullbackDate.localeCompare(b.pullbackDate);
  });
}

function applyPeriodFill(cell: ExcelJS.Cell, period: MomPeriod | undefined): void {
  if (!period) return;
  if (period.isBuyMonth && period.isTargetMonth) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${BUY_AND_TARGET_FILL}` } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  } else if (period.isBuyMonth && period.isStoplossMonth) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${BUY_AND_TARGET_FILL}` } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  } else if (period.isBuyMonth) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${PULLBACK_FILL}` } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  } else if (period.isTargetMonth) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${TARGET_FILL}` } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  } else if (period.isStoplossMonth) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${STOPLOSS_FILL}` } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  }
}

function styleHeaderRow(row: ExcelJS.Row): void {
  row.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${HEADER_FILL}` } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { horizontal: 'center', wrapText: true };
  });
}

function writeMomSheet(
  workbook: ExcelJS.Workbook,
  rows: MomChangeRow[]
): void {
  const maxPeriods = rows.reduce((m, r) => Math.max(m, r.periods.length), 0);
  const sheet = workbook.addWorksheet('MoM Change', {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 2 }],
  });

  sheet.addRow(['MoM % Change — previous month close → next month close (signal → target)']);
  const legend = sheet.addRow([
    'Legend:',
    'Dark blue = buy month',
    'Dark green = target month',
    'Purple = buy & target same month',
  ]);
  legend.getCell(2).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: `FF${BUY_FILL}` },
  };
  legend.getCell(2).font = { color: { argb: 'FFFFFFFF' }, bold: true };
  legend.getCell(3).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: `FF${TARGET_FILL}` },
  };
  legend.getCell(3).font = { color: { argb: 'FFFFFFFF' }, bold: true };
  legend.getCell(4).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: `FF${BUY_AND_TARGET_FILL}` },
  };
  legend.getCell(4).font = { color: { argb: 'FFFFFFFF' }, bold: true };

  styleHeaderRow(
    sheet.addRow([
      'Symbol',
      'Signal Month',
      '%chg (Low→High) Signal Month Candle',
      '%chg (Open→Close) Signal Month Candle',
      'Buy Month',
      'Target Month',
      'Ends At',
      ...Array.from({ length: maxPeriods }, (_, i) => `+${i + 1} %chg`),
    ])
  );

  for (const row of rows) {
    const values: (string | number | null)[] = [
      row.symbol,
      row.signalMonth,
      row.signalMonthLowToHighPct,
      row.signalMonthOpenToClosePct,
      row.buyMonth,
      row.targetMonth,
      row.error ? `${row.endReason} (${row.error})` : row.endReason,
    ];
    for (let i = 0; i < maxPeriods; i++) {
      const p = row.periods[i];
      values.push(p ? p.pctChg : null);
    }
    const excelRow = sheet.addRow(values);
    for (let i = 0; i < maxPeriods; i++) {
      const cell = excelRow.getCell(8 + i);
      // Signal MoM uses classic buy fill (not pullback blue)
      const p = row.periods[i];
      if (p?.isBuyMonth && p.isTargetMonth) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: `FF${BUY_AND_TARGET_FILL}` },
        };
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      } else if (p?.isBuyMonth) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${BUY_FILL}` } };
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      } else if (p?.isTargetMonth) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${TARGET_FILL}` } };
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      }
      if (p) cell.alignment = { horizontal: 'center' };
    }
  }

  sheet.getColumn(1).width = 14;
  sheet.getColumn(2).width = 14;
  sheet.getColumn(3).width = 22;
  sheet.getColumn(4).width = 24;
  sheet.getColumn(5).width = 14;
  sheet.getColumn(6).width = 14;
  sheet.getColumn(7).width = 12;
  for (let i = 0; i < maxPeriods; i++) sheet.getColumn(8 + i).width = 12;
}

function writePullbackMomSheet(
  workbook: ExcelJS.Workbook,
  rows: PullbackMomChangeRow[]
): void {
  const maxPeriods = rows.reduce((m, r) => Math.max(m, r.periods.length), 0);
  const sheet = workbook.addWorksheet('Pullback MoM Change', {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 2 }],
  });

  sheet.addRow([
    'Pullback MoM % Change — previous month close → next month close (pullback date → result)',
  ]);
  const legend = sheet.addRow([
    'Legend:',
    'Dark blue = pullback month',
    'Dark green = target result month',
    'Dark red = stoploss result month',
  ]);
  legend.getCell(2).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: `FF${PULLBACK_FILL}` },
  };
  legend.getCell(2).font = { color: { argb: 'FFFFFFFF' }, bold: true };
  legend.getCell(3).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: `FF${TARGET_FILL}` },
  };
  legend.getCell(3).font = { color: { argb: 'FFFFFFFF' }, bold: true };
  legend.getCell(4).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: `FF${STOPLOSS_FILL}` },
  };
  legend.getCell(4).font = { color: { argb: 'FFFFFFFF' }, bold: true };

  styleHeaderRow(
    sheet.addRow([
      'Symbol',
      'Pullback #',
      'Pullback Date',
      'Pullback Month',
      'Result',
      'Result Month',
      ...Array.from({ length: maxPeriods }, (_, i) => `+${i + 1} %chg`),
    ])
  );

  for (const row of rows) {
    const values: (string | number | null)[] = [
      row.symbol,
      row.cycleNumber,
      row.pullbackDate,
      row.pullbackMonth,
      row.error ? `${row.result} (${row.error})` : row.result,
      row.resultMonth,
    ];
    for (let i = 0; i < maxPeriods; i++) {
      const p = row.periods[i];
      values.push(p ? p.pctChg : null);
    }
    const excelRow = sheet.addRow(values);
    for (let i = 0; i < maxPeriods; i++) {
      const cell = excelRow.getCell(7 + i);
      applyPeriodFill(cell, row.periods[i]);
      if (row.periods[i]) cell.alignment = { horizontal: 'center' };
    }
  }

  sheet.getColumn(1).width = 14;
  sheet.getColumn(2).width = 12;
  sheet.getColumn(3).width = 14;
  sheet.getColumn(4).width = 14;
  sheet.getColumn(5).width = 12;
  sheet.getColumn(6).width = 14;
  for (let i = 0; i < maxPeriods; i++) sheet.getColumn(7 + i).width = 12;
}

export async function buildMomChangeWorkbook(results: TradeResult[]): Promise<Buffer> {
  const [rows, pullbackRows] = await Promise.all([
    buildMomChangeRows(results),
    buildPullbackMomChangeRows(results),
  ]);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'NSE Breakout Platform';
  writeMomSheet(workbook, rows);
  writePullbackMomSheet(workbook, pullbackRows);

  const legendSheet = workbook.addWorksheet('Legend');
  legendSheet.addRow(['Field', 'Meaning']);
  legendSheet.addRow(['Symbol', 'Stock ticker']);
  legendSheet.addRow(['Signal Month', 'Month of uploaded signal date (column A)']);
  legendSheet.addRow([
    '%chg (Low→High) Signal Month Candle',
    '(Signal month high − low) / low × 100',
  ]);
  legendSheet.addRow([
    '%chg (Open→Close) Signal Month Candle',
    '(Signal month close − open) / open × 100',
  ]);
  legendSheet.addRow(['Buy Month', 'Month when price crossed signal-month high (breakout)']);
  legendSheet.addRow(['Target Month', 'Month when +target% was first hit (FTT)']);
  legendSheet.addRow([
    'Pullback Date / Month',
    'Date/month when price fell back to buy after FTT (cycle 1 or 2)',
  ]);
  legendSheet.addRow([
    'Pullback Result',
    'TARGET / STOPLOSS / OPEN after the pullback to buy',
  ]);
  legendSheet.addRow([
    '+N %chg (signal sheet)',
    'Numeric MoM % only (prev→next month close), from signal month until target (or SL/open end)',
  ]);
  legendSheet.addRow([
    '+N %chg (pullback sheet)',
    'Numeric MoM % only (prev→next month close), from pullback month until pullback result month',
  ]);
  legendSheet.addRow(['Dark blue (signal)', 'Period ending in buy month']);
  legendSheet.addRow(['Dark blue (pullback)', 'Period ending in pullback month']);
  legendSheet.addRow(['Dark green', 'Period ending in target / target-result month']);
  legendSheet.addRow(['Dark red', 'Period ending in stoploss-result month (pullbacks)']);
  legendSheet.getColumn(1).width = 24;
  legendSheet.getColumn(2).width = 80;

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
