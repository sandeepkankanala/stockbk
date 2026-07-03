import ExcelJS from 'exceljs';
import { AppError } from '../middleware/errorHandler.js';
import { jobManagerService } from '../services/jobManagerService.js';
import type { PositionSimulationRequest, PositionStrategyResult } from './types.js';
import { simulateFromBacktestResults } from './positionEngine.js';

export async function runPositionSimulation(
  request: PositionSimulationRequest
): Promise<PositionStrategyResult> {
  const job = jobManagerService.getJob(request.backtestJobId);
  if (!job) {
    throw new AppError('Backtest job not found', 'JOB_NOT_FOUND', 404);
  }
  if (job.status !== 'completed') {
    throw new AppError('Backtest job not completed', 'JOB_NOT_READY', 409);
  }

  return simulateFromBacktestResults(job.results, request);
}

export async function exportPositionTradesExcel(result: PositionStrategyResult): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Trade Log');

  sheet.columns = [
    { header: 'Position ID', key: 'positionId', width: 22 },
    { header: 'Trade ID', key: 'tradeId', width: 22 },
    { header: 'Symbol', key: 'symbol', width: 14 },
    { header: 'Buy Date', key: 'buyDate', width: 14 },
    { header: 'Buy Price', key: 'buyPrice', width: 12 },
    { header: 'Exit Date', key: 'exitDate', width: 14 },
    { header: 'Exit Price', key: 'exitPrice', width: 12 },
    { header: 'Shares Sold', key: 'sharesSold', width: 12 },
    { header: 'Remaining Shares', key: 'remainingShares', width: 16 },
    { header: 'Investment', key: 'investment', width: 14 },
    { header: 'Sale Value', key: 'saleValue', width: 14 },
    { header: 'Remaining Investment', key: 'remainingInvestment', width: 18 },
    { header: 'Realized Profit', key: 'realizedProfit', width: 14 },
    { header: 'P&L', key: 'pnl', width: 12 },
    { header: 'Return %', key: 'returnPercent', width: 10 },
    { header: 'Exit Reason', key: 'exitReason', width: 16 },
    { header: 'Exit Type', key: 'exitType', width: 16 },
    { header: 'Status', key: 'status', width: 10 },
  ];

  for (const row of result.trades) {
    sheet.addRow(row);
  }

  const metricsSheet = workbook.addWorksheet('Metrics');
  const m = result.metrics;
  const metricRows: [string, string | number | null][] = [
    ['Strategy', result.strategyId],
    ['Total Invested', m.totalInvested],
    ['Total Exit Value', m.totalExitValue],
    ['Current Value (Open)', m.currentValueOpenPositions],
    ['Net Profit', m.netProfit],
    ['Total Return %', m.totalReturnPct],
    ['XIRR %', m.xirrPercent],
    ['Win Rate %', m.winRate],
    ['Average Win', m.averageWin],
    ['Average Loss', m.averageLoss],
    ['Max Drawdown %', m.maxDrawdownPct],
    ['Active Positions', m.activePositions],
    ['Completed Trades', m.completedTrades],
    ['Realized Profit', m.realizedProfit],
    ['Unrealized Profit', m.unrealizedProfit],
    ['Portfolio Value', m.portfolioValue],
    ['Remaining Shares', m.remainingShares],
    ['Cash Available', m.cashAvailable],
  ];

  metricsSheet.columns = [
    { header: 'Metric', key: 'metric', width: 28 },
    { header: 'Value', key: 'value', width: 20 },
  ];
  for (const [metric, value] of metricRows) {
    metricsSheet.addRow({ metric, value });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export async function exportMonthlyActivityExcel(
  rows: Array<{
    month: string;
    buyCount: number;
    pullbackCount: number;
    exitCount: number;
    runningActive: number;
  }>
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Monthly Activity');
  sheet.columns = [
    { header: 'Month-Year', key: 'month', width: 14 },
    { header: 'Buy Signal Count', key: 'buyCount', width: 18 },
    { header: 'Pullback Buy Count', key: 'pullbackCount', width: 18 },
    { header: 'Exit Count', key: 'exitCount', width: 12 },
    { header: 'Running Active Positions', key: 'runningActive', width: 24 },
  ];
  for (const row of rows) {
    sheet.addRow({
      month: row.month,
      buyCount: row.buyCount,
      pullbackCount: row.pullbackCount,
      exitCount: row.exitCount,
      runningActive: row.runningActive,
    });
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
