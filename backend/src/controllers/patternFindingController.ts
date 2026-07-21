import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler.js';
import {
  classifyCharts,
  classifySymbols,
  getSessionSummary,
  trainFromCharts,
  trainFromSymbols,
} from '../patternFinding/patternFindingService.js';

function parseLookback(raw: unknown): number {
  const n = Number(raw ?? 90);
  if (!Number.isFinite(n) || n < 20 || n > 365) return 90;
  return Math.round(n);
}

function parseThreshold(raw: unknown): number {
  const n = Number(raw ?? 0.72);
  if (!Number.isFinite(n) || n < 0.5 || n > 0.95) return 0.72;
  return n;
}

function parseSymbols(body: unknown): string[] {
  if (!body || typeof body !== 'object') return [];
  const obj = body as Record<string, unknown>;
  if (Array.isArray(obj.symbols)) {
    return obj.symbols.map(String);
  }
  if (typeof obj.symbolsText === 'string') {
    return obj.symbolsText
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

export async function trainPatternsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const lookbackDays = parseLookback(req.body?.lookbackDays);
    const threshold = parseThreshold(req.body?.similarityThreshold);
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    const symbols = parseSymbols(req.body);

    if (files.length > 0) {
      const result = await trainFromCharts(
        files.map((f) => ({
          buffer: f.buffer,
          originalname: f.originalname,
          mimetype: f.mimetype,
        })),
        lookbackDays,
        threshold
      );
      res.json({ success: true, ...result });
      return;
    }

    if (symbols.length > 0) {
      const result = await trainFromSymbols(symbols, lookbackDays, threshold);
      res.json({ success: true, ...result });
      return;
    }

    throw new AppError(
      'Upload chart images (PNG/JPG) or provide symbols for training',
      'INVALID_REQUEST',
      400
    );
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
      return;
    }
    next(
      new AppError(
        err instanceof Error ? err.message : 'Pattern training failed',
        'PATTERN_TRAIN_FAILED',
        400
      )
    );
  }
}

export async function classifyPatternsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const sessionId = String(req.body?.sessionId ?? req.query.sessionId ?? '');
    if (!sessionId) {
      throw new AppError('sessionId is required', 'INVALID_REQUEST', 400);
    }

    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    const symbols = parseSymbols(req.body);

    if (files.length > 0) {
      const result = await classifyCharts(
        sessionId,
        files.map((f) => ({
          buffer: f.buffer,
          originalname: f.originalname,
          mimetype: f.mimetype,
        }))
      );
      res.json({ success: true, ...result });
      return;
    }

    if (symbols.length > 0) {
      const result = await classifySymbols(sessionId, symbols);
      res.json({ success: true, ...result });
      return;
    }

    throw new AppError(
      'Upload test chart images or provide symbols to classify',
      'INVALID_REQUEST',
      400
    );
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
      return;
    }
    next(
      new AppError(
        err instanceof Error ? err.message : 'Pattern classification failed',
        'PATTERN_CLASSIFY_FAILED',
        400
      )
    );
  }
}

export async function getPatternSessionHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const sessionId = String(req.query.sessionId ?? '');
    if (!sessionId) {
      throw new AppError('sessionId is required', 'INVALID_REQUEST', 400);
    }
    const session = getSessionSummary(sessionId);
    if (!session) {
      throw new AppError('Pattern session not found or expired', 'NOT_FOUND', 404);
    }
    res.json({
      success: true,
      sessionId: session.id,
      status: session.status,
      lookbackDays: session.lookbackDays,
      sampleCount: session.trainSamples.length,
      clusterCount: session.clusters.length,
      clusters: session.clusters.map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        memberCount: c.memberCount,
        namedVotes: c.namedVotes,
      })),
    });
  } catch (err) {
    next(err);
  }
}
