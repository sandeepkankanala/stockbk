import type { Request, Response, NextFunction } from 'express';
import { jobManagerService } from '../services/jobManagerService.js';
import { analyzeMarketRegime } from '../marketRegime/regimeAnalysisService.js';
import { getCurrentNiftyMarketStatus } from '../marketRegime/currentMarketStatus.js';
import { DEFAULT_REGIME_THRESHOLDS } from '../marketRegime/regimeConfig.js';
import { AppError } from '../middleware/errorHandler.js';

export async function analyzeMarketRegimeHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const jobId = (req.body?.jobId ?? req.query.jobId) as string;
    if (!jobId) {
      next(new AppError('jobId is required', 'MISSING_JOB_ID', 400));
      return;
    }

    const job = jobManagerService.getJob(jobId);
    if (!job) {
      next(new AppError('Job not found', 'JOB_NOT_FOUND', 404));
      return;
    }
    if (job.status !== 'completed') {
      next(new AppError('Backtest job must be completed', 'JOB_NOT_READY', 400));
      return;
    }
    if (!job.results?.length || !job.config) {
      next(new AppError('No backtest results to analyze', 'NO_RESULTS', 400));
      return;
    }

    const analysis = await analyzeMarketRegime(job.results, job.config, req.body?.thresholds);
    res.status(200).json(analysis);
  } catch (error) {
    next(error);
  }
}

export function getDefaultRegimeThresholds(_req: Request, res: Response): void {
  res.status(200).json(DEFAULT_REGIME_THRESHOLDS);
}

export async function getNiftyMarketStatusHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const forceRefresh = req.query.refresh === 'true' || req.query.refresh === '1';
    const status = await getCurrentNiftyMarketStatus(req.query, { forceRefresh });
    res.status(200).json(status);
  } catch (error) {
    next(error);
  }
}
