import type { Request, Response, NextFunction } from 'express';
import { fetchNifty50Benchmark } from '../services/benchmarkService.js';
import { AppError } from '../middleware/errorHandler.js';

export async function getNiftyBenchmark(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const startDate = req.query.startDate as string;
    if (!startDate || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      next(new AppError('startDate query (YYYY-MM-DD) is required', 'INVALID_REQUEST', 400));
      return;
    }

    const result = await fetchNifty50Benchmark(startDate);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
