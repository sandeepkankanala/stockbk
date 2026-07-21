import { yahooFinanceService } from '../services/yahooFinanceService.js';
import { classifyMarketRegimes } from './regimeClassifier.js';
import {
  DEFAULT_REGIME_THRESHOLDS,
  parseRegimeThresholds,
  REGIME_SUGGESTED_ALLOCATION,
} from './regimeConfig.js';
import type { EmaTrend, NiftyMarketStatus, RegimeDay, RegimeThresholds } from './types.js';

function emaTrendFromSlope(slope: number | null, thresholds: RegimeThresholds): EmaTrend {
  if (slope == null) return 'FLAT';
  if (slope >= thresholds.slopeBullMin) return 'RISING';
  if (slope <= thresholds.slopeBearMax) return 'FALLING';
  return 'FLAT';
}

function regimeDurationDays(regimeDays: RegimeDay[]): { since: string; days: number } {
  if (regimeDays.length === 0) return { since: '', days: 0 };
  const latest = regimeDays[regimeDays.length - 1]!;
  let since = latest.date;
  for (let i = regimeDays.length - 2; i >= 0; i--) {
    const day = regimeDays[i]!;
    if (day.regime !== latest.regime) break;
    since = day.date;
  }
  const start = new Date(since);
  const end = new Date(latest.date);
  const days = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);
  return { since, days };
}

export async function getCurrentNiftyMarketStatus(
  thresholdsInput?: unknown,
  options?: { forceRefresh?: boolean }
): Promise<NiftyMarketStatus> {
  const thresholds: RegimeThresholds = thresholdsInput
    ? parseRegimeThresholds(thresholdsInput)
    : DEFAULT_REGIME_THRESHOLDS;

  const fetchStart = new Date();
  fetchStart.setFullYear(fetchStart.getFullYear() - 2);
  const { bars, error } = await yahooFinanceService.fetchHistoricalData(
    '^NSEI',
    fetchStart.toISOString().slice(0, 10),
    { forceRefresh: options?.forceRefresh === true }
  );
  if (error) {
    throw new Error(error);
  }

  const regimeDays = classifyMarketRegimes(bars, thresholds);
  if (regimeDays.length === 0) {
    throw new Error('Insufficient NIFTY data for market status');
  }

  const latest = regimeDays[regimeDays.length - 1]!;
  const { since, days } = regimeDurationDays(regimeDays);
  const ema200 = latest.ema200 ?? latest.close;

  return {
    currentRegime: latest.regime,
    currentPrice: Math.round(latest.close),
    ema200: Math.round(ema200),
    aboveEma200: latest.close > ema200,
    emaTrend: emaTrendFromSlope(latest.emaSlope, thresholds),
    regimeSince: since,
    daysInRegime: days,
    suggestedAllocationPct: REGIME_SUGGESTED_ALLOCATION[latest.regime],
    asOfDate: latest.date,
  };
}
