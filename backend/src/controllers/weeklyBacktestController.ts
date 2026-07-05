import type { Request, Response, NextFunction } from 'express';
import { weeklyBacktestJobManager } from '../weeklyBacktest/weeklyBacktestJobManager.js';
import { excelParserService } from '../services/excelParserService.js';
import type { WeeklyBacktestConfig } from '../weeklyBacktest/types.js';
import { AppError } from '../middleware/errorHandler.js';

function parsePercent(value: unknown, field: string): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0 || num > 100) {
    throw new AppError(`${field} must be between 0 and 100`, 'INVALID_CONFIG', 400);
  }
  return num;
}

export async function runWeeklyBacktestHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.file) {
      next(new AppError('No file uploaded', 'NO_FILE', 400));
      return;
    }

    const targetPercent = parsePercent(req.body?.targetPercent ?? req.body?.target, 'targetPercent');
    const stoplossPercent = parsePercent(
      req.body?.stoplossPercent ?? req.body?.stoploss,
      'stoplossPercent'
    );

    const parsed = await excelParserService.parseWeeklySignalUpload(
      req.file.buffer,
      req.file.originalname
    );
    if (parsed.validRows.length === 0) {
      next(new AppError('No valid Date + Symbol rows in file', 'NO_ROWS', 400));
      return;
    }

    const config: WeeklyBacktestConfig = { targetPercent, stoplossPercent };
    const job = await weeklyBacktestJobManager.startJob(parsed.validRows, config);

    res.status(202).json({
      jobId: job.jobId,
      status: job.status,
      validRows: parsed.validRows.length,
      invalidRows: parsed.invalidRows.length,
      duplicatesRemoved: parsed.duplicatesRemoved,
      config,
      progress: job.progress,
    });
  } catch (error) {
    if (error instanceof AppError) {
      next(error);
      return;
    }
    if (error instanceof Error && (error as { code?: string }).code === 'WEEKLY_BACKTEST_RUNNING') {
      const activeJobId = (error as { activeJobId?: string }).activeJobId;
      res.status(409).json({
        code: 'WEEKLY_BACKTEST_RUNNING',
        message: error.message,
        activeJobId: activeJobId ?? null,
      });
      return;
    }
    next(error);
  }
}

export function getWeeklyBacktestActive(
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const active = weeklyBacktestJobManager.getActiveJob();
  if (!active) {
    res.status(200).json({ active: false, job: null });
    return;
  }

  res.status(200).json({
    active: true,
    job: {
      jobId: active.jobId,
      status: active.status,
      config: active.config,
      progress: active.progress,
      results: active.results,
      summary: active.summary,
      errorMessage: active.errorMessage,
    },
  });
}

export function cancelWeeklyBacktest(_req: Request, res: Response): void {
  const cancelled = weeklyBacktestJobManager.cancelActiveJob();
  res.status(200).json({
    cancelled: cancelled != null,
    jobId: cancelled?.jobId ?? null,
  });
}

export function getWeeklyBacktestStatus(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const jobId = req.query.jobId as string;
  if (!jobId) {
    next(new AppError('jobId query parameter is required', 'MISSING_JOB_ID', 400));
    return;
  }

  const job = weeklyBacktestJobManager.getJob(jobId);
  if (!job) {
    next(new AppError('Weekly backtest job not found', 'JOB_NOT_FOUND', 404));
    return;
  }

  res.status(200).json({
    jobId: job.jobId,
    status: job.status,
    config: job.config,
    progress: job.progress,
    results: job.results,
    summary: job.summary,
    errorMessage: job.errorMessage,
  });
}
