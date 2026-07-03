import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../middleware/errorHandler.js';
import {
  exportMonthlyActivityExcel,
  exportPositionTradesExcel,
  runPositionSimulation,
} from '../positionManagement/positionService.js';
import type { PositionSimulationRequest } from '../positionManagement/types.js';
import { parseLookbackPeriod } from '../positionManagement/lookback.js';

function parseSimulationRequest(body: Record<string, unknown>): PositionSimulationRequest {
  const strategyId = body.strategyId as PositionSimulationRequest['strategyId'];
  if (strategyId !== 'COMPLETE_EXIT' && strategyId !== 'PARTIAL_PROFIT_BOOKING') {
    throw new AppError('Invalid strategyId', 'INVALID_STRATEGY', 400);
  }

  const investmentPerTrade = Number(body.investmentPerTrade);
  const targetPercent = Number(body.targetPercent);
  const stoplossPercent = Number(body.stoplossPercent);

  if (!body.backtestJobId || typeof body.backtestJobId !== 'string') {
    throw new AppError('backtestJobId is required', 'INVALID_REQUEST', 400);
  }
  if (!Number.isFinite(investmentPerTrade) || investmentPerTrade <= 0) {
    throw new AppError('investmentPerTrade must be > 0', 'INVALID_REQUEST', 400);
  }
  if (!Number.isFinite(targetPercent) || targetPercent < 0 || targetPercent > 100) {
    throw new AppError('targetPercent must be 0–100', 'INVALID_REQUEST', 400);
  }
  if (!Number.isFinite(stoplossPercent) || stoplossPercent < 0 || stoplossPercent > 100) {
    throw new AppError('stoplossPercent must be 0–100', 'INVALID_REQUEST', 400);
  }

  return {
    backtestJobId: body.backtestJobId,
    strategyId,
    investmentPerTrade,
    targetPercent,
    stoplossPercent,
    sameDayHitMode:
      body.sameDayHitMode === 'TARGET_FIRST' ? 'TARGET_FIRST' : 'STOPLOSS_FIRST',
    profitBookingMethod:
      body.profitBookingMethod === 'SELL_PERCENT' ? 'SELL_PERCENT' : 'RECOVER_INVESTMENT',
    sellPercent: body.sellPercent != null ? Number(body.sellPercent) : 50,
    lookbackPeriod: parseLookbackPeriod(body.lookbackPeriod),
  };
}

export async function simulatePosition(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const request = parseSimulationRequest(req.body as Record<string, unknown>);
    const result = await runPositionSimulation(request);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function exportPositionExcel(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const request = parseSimulationRequest(req.body as Record<string, unknown>);
    const result = await runPositionSimulation(request);
    const buffer = await exportPositionTradesExcel(result);
    const label = request.strategyId === 'COMPLETE_EXIT' ? 'case1' : 'case2';
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="position-${label}-${request.backtestJobId}.xlsx"`
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

export async function exportMonthlyActivity(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rows = req.body?.rows;
    if (!Array.isArray(rows)) {
      throw new AppError('rows array is required', 'INVALID_REQUEST', 400);
    }
    const buffer = await exportMonthlyActivityExcel(rows);
    res.setHeader('Content-Disposition', 'attachment; filename="monthly-buy-exit-activity.xlsx"');
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}
