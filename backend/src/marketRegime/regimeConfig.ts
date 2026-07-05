import type { MarketRegime, RegimeThresholds } from './types.js';

/** Suggested capital deployment by current market regime (%). */
export const REGIME_SUGGESTED_ALLOCATION: Record<MarketRegime, number> = {
  BULL: 90,
  RECOVERY: 70,
  SIDEWAYS: 50,
  BEAR: 30,
};

export const DEFAULT_REGIME_THRESHOLDS: RegimeThresholds = {
  emaPeriod: 200,
  slopeLookback: 20,
  slopeBullMin: 0.0005,
  slopeBearMax: -0.0005,
  nearEmaPct: 2.5,
  atrPeriod: 14,
  atrSidewaysMaxPct: 1.8,
  swingLookback: 20,
  recoveryMaxDays: 30,
};

export function parseRegimeThresholds(body: unknown): RegimeThresholds {
  const b = (body ?? {}) as Record<string, unknown>;
  const t = { ...DEFAULT_REGIME_THRESHOLDS };
  const num = (key: keyof RegimeThresholds, min: number, max: number) => {
    const v = Number(b[key]);
    if (Number.isFinite(v) && v >= min && v <= max) {
      (t as Record<string, number>)[key] = v;
    }
  };
  num('emaPeriod', 50, 300);
  num('slopeLookback', 5, 60);
  num('slopeBullMin', 0, 0.05);
  num('slopeBearMax', -0.05, 0);
  num('nearEmaPct', 0.5, 10);
  num('atrPeriod', 5, 30);
  num('atrSidewaysMaxPct', 0.5, 5);
  num('swingLookback', 10, 60);
  num('recoveryMaxDays', 5, 90);
  return t;
}
