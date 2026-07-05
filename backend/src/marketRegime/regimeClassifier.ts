import type { OhlcvBar } from '../types/index.js';
import { computeEmaSeries } from '../scanner/emaUtils.js';
import type { RegimeDay, RegimeThresholds, MarketRegime } from './types.js';

function computeAtrSeries(bars: OhlcvBar[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(bars.length).fill(null);
  if (bars.length <= period) return out;

  const trs: number[] = [];
  for (let i = 1; i < bars.length; i++) {
    const h = bars[i]!.high;
    const l = bars[i]!.low;
    const pc = bars[i - 1]!.close;
    trs.push(Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)));
  }

  let sum = 0;
  for (let i = 0; i < period; i++) sum += trs[i]!;
  let atr = sum / period;
  out[period] = atr;

  for (let i = period + 1; i < bars.length; i++) {
    atr = (atr * (period - 1) + trs[i - 1]!) / period;
    out[i] = atr;
  }
  return out;
}

function swingStructure(
  bars: OhlcvBar[],
  index: number,
  lookback: number
): { higherHighs: boolean; higherLows: boolean; lowerHighs: boolean; lowerLows: boolean } {
  const start = Math.max(0, index - lookback);
  const slice = bars.slice(start, index + 1);
  if (slice.length < 4) {
    return { higherHighs: false, higherLows: false, lowerHighs: false, lowerLows: false };
  }
  const mid = Math.floor(slice.length / 2);
  const first = slice.slice(0, mid);
  const second = slice.slice(mid);
  const maxH1 = Math.max(...first.map((b) => b.high));
  const maxH2 = Math.max(...second.map((b) => b.high));
  const minL1 = Math.min(...first.map((b) => b.low));
  const minL2 = Math.min(...second.map((b) => b.low));
  return {
    higherHighs: maxH2 > maxH1,
    higherLows: minL2 > minL1,
    lowerHighs: maxH2 < maxH1,
    lowerLows: minL2 < minL1,
  };
}

/** Classify each NIFTY trading day into a market regime. */
export function classifyMarketRegimes(
  bars: OhlcvBar[],
  thresholds: RegimeThresholds
): RegimeDay[] {
  if (bars.length < thresholds.emaPeriod + thresholds.slopeLookback) return [];

  const closes = bars.map((b) => b.close);
  const ema200 = computeEmaSeries(closes, thresholds.emaPeriod);
  const atr = computeAtrSeries(bars, thresholds.atrPeriod);

  const days: RegimeDay[] = [];
  let prevRegime: MarketRegime = 'SIDEWAYS';
  let daysSinceBear = 999;

  for (let i = thresholds.emaPeriod; i < bars.length; i++) {
    const bar = bars[i]!;
    const ema = ema200[i];
    if (ema == null) continue;

    const slopeIdx = i - thresholds.slopeLookback;
    const emaPast = slopeIdx >= 0 ? ema200[slopeIdx] : null;
    const emaSlope = emaPast != null && emaPast > 0 ? (ema - emaPast) / emaPast : null;

    const atrVal = atr[i];
    const atrPct = atrVal != null && bar.close > 0 ? (atrVal / bar.close) * 100 : null;

    const distEmaPct = ((bar.close - ema) / ema) * 100;
    const swing = swingStructure(bars, i, thresholds.swingLookback);

    let regime: MarketRegime = 'SIDEWAYS';

    const aboveEma = bar.close > ema;
    const belowEma = bar.close < ema;
    const nearEma = Math.abs(distEmaPct) <= thresholds.nearEmaPct;
    const slopeUp = emaSlope != null && emaSlope >= thresholds.slopeBullMin;
    const slopeDown = emaSlope != null && emaSlope <= thresholds.slopeBearMax;
    const lowVol = atrPct != null && atrPct <= thresholds.atrSidewaysMaxPct;

    if (prevRegime === 'BEAR') daysSinceBear += 1;
    else if (aboveEma && daysSinceBear < thresholds.recoveryMaxDays) {
      /* keep counting from recent bear */
    } else {
      daysSinceBear = 999;
    }

    const recoveryPhase =
      aboveEma &&
      daysSinceBear <= thresholds.recoveryMaxDays &&
      (prevRegime === 'BEAR' || prevRegime === 'RECOVERY');

    if (recoveryPhase && !slopeUp) {
      regime = 'RECOVERY';
    } else if (aboveEma && slopeUp && (swing.higherHighs || swing.higherLows)) {
      regime = 'BULL';
      daysSinceBear = 999;
    } else if (belowEma && slopeDown && (swing.lowerHighs || swing.lowerLows)) {
      regime = 'BEAR';
      daysSinceBear = 0;
    } else if (nearEma && lowVol && !slopeUp && !slopeDown) {
      regime = 'SIDEWAYS';
    } else if (aboveEma && slopeUp) {
      regime = 'BULL';
      daysSinceBear = 999;
    } else if (belowEma && slopeDown) {
      regime = 'BEAR';
      if (daysSinceBear > 100) daysSinceBear = 0;
    } else if (recoveryPhase) {
      regime = 'RECOVERY';
    } else {
      regime = nearEma ? 'SIDEWAYS' : aboveEma ? 'BULL' : 'BEAR';
    }

    days.push({
      date: bar.date,
      close: bar.close,
      ema200: ema,
      emaSlope,
      atrPct,
      regime,
    });
    prevRegime = regime;
  }

  return days;
}

export function regimeByDate(days: RegimeDay[]): Map<string, MarketRegime> {
  return new Map(days.map((d) => [d.date, d.regime]));
}

/** Nearest on-or-before date regime lookup. */
export function lookupRegime(regimeMap: RegimeDay[], date: string): MarketRegime | null {
  if (regimeMap.length === 0) return null;
  let lo = 0;
  let hi = regimeMap.length - 1;
  let best: MarketRegime | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const d = regimeMap[mid]!;
    if (d.date <= date) {
      best = d.regime;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
}
