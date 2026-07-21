import type { OhlcvBar } from '../types/index.js';

export interface NamedPatternHit {
  name: string;
  confidence: number;
  description: string;
  startDate: string;
  endDate: string;
}

interface Pivot {
  index: number;
  date: string;
  price: number;
  kind: 'H' | 'L';
}

function findPivots(bars: OhlcvBar[], order = 3): Pivot[] {
  const pivots: Pivot[] = [];
  for (let i = order; i < bars.length - order; i++) {
    const bar = bars[i]!;
    let isHigh = true;
    let isLow = true;
    for (let k = 1; k <= order; k++) {
      if (bars[i - k]!.high >= bar.high || bars[i + k]!.high >= bar.high) isHigh = false;
      if (bars[i - k]!.low <= bar.low || bars[i + k]!.low <= bar.low) isLow = false;
    }
    if (isHigh) pivots.push({ index: i, date: bar.date, price: bar.high, kind: 'H' });
    else if (isLow) pivots.push({ index: i, date: bar.date, price: bar.low, kind: 'L' });
  }
  return pivots;
}

function pctDiff(a: number, b: number): number {
  if (b === 0) return Infinity;
  return Math.abs(a - b) / b;
}

/**
 * Geometric detectors for classic TA patterns on OHLC windows.
 * Returns best hits sorted by confidence.
 */
export function detectNamedPatterns(bars: OhlcvBar[]): NamedPatternHit[] {
  if (bars.length < 20) return [];
  const pivots = findPivots(bars, 3);
  const hits: NamedPatternHit[] = [];
  const start = bars[0]!.date;
  const end = bars[bars.length - 1]!.date;

  // Double Top / Double Bottom
  const highs = pivots.filter((p) => p.kind === 'H');
  const lows = pivots.filter((p) => p.kind === 'L');
  for (let i = 0; i < highs.length - 1; i++) {
    for (let j = i + 1; j < highs.length; j++) {
      const a = highs[i]!;
      const b = highs[j]!;
      if (b.index - a.index < 5) continue;
      if (pctDiff(a.price, b.price) > 0.03) continue;
      const midLows = lows.filter((l) => l.index > a.index && l.index < b.index);
      if (midLows.length === 0) continue;
      const trough = Math.min(...midLows.map((l) => l.price));
      if (trough >= a.price * 0.98) continue;
      const conf = Math.max(0.55, 1 - pctDiff(a.price, b.price) * 10);
      hits.push({
        name: 'Double Top',
        confidence: Math.round(conf * 100) / 100,
        description: 'Two similar peaks with a pullback trough between them (bearish reversal).',
        startDate: a.date,
        endDate: b.date,
      });
    }
  }
  for (let i = 0; i < lows.length - 1; i++) {
    for (let j = i + 1; j < lows.length; j++) {
      const a = lows[i]!;
      const b = lows[j]!;
      if (b.index - a.index < 5) continue;
      if (pctDiff(a.price, b.price) > 0.03) continue;
      const midHighs = highs.filter((h) => h.index > a.index && h.index < b.index);
      if (midHighs.length === 0) continue;
      const peak = Math.max(...midHighs.map((h) => h.price));
      if (peak <= a.price * 1.02) continue;
      const conf = Math.max(0.55, 1 - pctDiff(a.price, b.price) * 10);
      hits.push({
        name: 'Double Bottom',
        confidence: Math.round(conf * 100) / 100,
        description: 'Two similar troughs with a bounce between them (bullish reversal).',
        startDate: a.date,
        endDate: b.date,
      });
    }
  }

  // Head & Shoulders / Inverse
  for (let i = 0; i < highs.length - 2; i++) {
    const left = highs[i]!;
    const head = highs[i + 1]!;
    const right = highs[i + 2]!;
    if (head.price <= left.price || head.price <= right.price) continue;
    if (pctDiff(left.price, right.price) > 0.05) continue;
    if (head.index - left.index < 3 || right.index - head.index < 3) continue;
    const conf =
      0.6 +
      0.2 * (1 - pctDiff(left.price, right.price) / 0.05) +
      0.15 * Math.min(1, (head.price - Math.max(left.price, right.price)) / head.price / 0.08);
    hits.push({
      name: 'Head & Shoulders',
      confidence: Math.round(Math.min(0.95, conf) * 100) / 100,
      description: 'Left shoulder, higher head, right shoulder — classic bearish reversal.',
      startDate: left.date,
      endDate: right.date,
    });
  }
  for (let i = 0; i < lows.length - 2; i++) {
    const left = lows[i]!;
    const head = lows[i + 1]!;
    const right = lows[i + 2]!;
    if (head.price >= left.price || head.price >= right.price) continue;
    if (pctDiff(left.price, right.price) > 0.05) continue;
    if (head.index - left.index < 3 || right.index - head.index < 3) continue;
    const conf =
      0.6 +
      0.2 * (1 - pctDiff(left.price, right.price) / 0.05) +
      0.15 * Math.min(1, (Math.min(left.price, right.price) - head.price) / head.price / 0.08);
    hits.push({
      name: 'Inverse Head & Shoulders',
      confidence: Math.round(Math.min(0.95, conf) * 100) / 100,
      description: 'Left trough, deeper head, right trough — bullish reversal.',
      startDate: left.date,
      endDate: right.date,
    });
  }

  // Ascending / Descending triangle (higher lows + flat highs, or lower highs + flat lows)
  if (highs.length >= 2 && lows.length >= 2) {
    const lastHighs = highs.slice(-4);
    const lastLows = lows.slice(-4);
    if (lastHighs.length >= 2 && lastLows.length >= 2) {
      const flatHigh =
        pctDiff(lastHighs[0]!.price, lastHighs[lastHighs.length - 1]!.price) < 0.025;
      const risingLows = lastLows.every((l, idx) => idx === 0 || l.price >= lastLows[idx - 1]!.price * 0.995);
      if (flatHigh && risingLows) {
        hits.push({
          name: 'Ascending Triangle',
          confidence: 0.72,
          description: 'Flat resistance with rising support — bullish continuation bias.',
          startDate: lastLows[0]!.date,
          endDate: end,
        });
      }
      const flatLow = pctDiff(lastLows[0]!.price, lastLows[lastLows.length - 1]!.price) < 0.025;
      const fallingHighs = lastHighs.every(
        (h, idx) => idx === 0 || h.price <= lastHighs[idx - 1]!.price * 1.005
      );
      if (flatLow && fallingHighs) {
        hits.push({
          name: 'Descending Triangle',
          confidence: 0.72,
          description: 'Flat support with falling resistance — bearish continuation bias.',
          startDate: lastHighs[0]!.date,
          endDate: end,
        });
      }
    }
  }

  // Cup & Handle (simplified U-shape + shallow pullback)
  if (bars.length >= 40) {
    const n = bars.length;
    const left = bars.slice(0, Math.floor(n * 0.3));
    const mid = bars.slice(Math.floor(n * 0.3), Math.floor(n * 0.7));
    const right = bars.slice(Math.floor(n * 0.7));
    const leftHigh = Math.max(...left.map((b) => b.high));
    const midLow = Math.min(...mid.map((b) => b.low));
    const rightHigh = Math.max(...right.map((b) => b.high));
    const depth = (leftHigh - midLow) / leftHigh;
    if (depth > 0.08 && depth < 0.45 && pctDiff(leftHigh, rightHigh) < 0.06) {
      const handle = right.slice(0, Math.max(5, Math.floor(right.length * 0.5)));
      const handleLow = Math.min(...handle.map((b) => b.low));
      const handleDepth = (rightHigh - handleLow) / rightHigh;
      if (handleDepth > 0.02 && handleDepth < depth * 0.6) {
        hits.push({
          name: 'Cup & Handle',
          confidence: Math.round((0.65 + Math.min(0.25, depth)) * 100) / 100,
          description: 'Rounded base (cup) followed by a shallow pullback (handle).',
          startDate: start,
          endDate: end,
        });
      }
    }
  }

  // Rounding bottom / top via curvature of closes
  if (bars.length >= 30) {
    const closes = bars.map((b) => b.close);
    const third = Math.floor(closes.length / 3);
    const a = avg(closes.slice(0, third));
    const b = avg(closes.slice(third, third * 2));
    const c = avg(closes.slice(third * 2));
    if (b < a * 0.97 && b < c * 0.97 && pctDiff(a, c) < 0.08) {
      hits.push({
        name: 'Rounding Bottom',
        confidence: 0.68,
        description: 'U-shaped recovery — gradual bullish base.',
        startDate: start,
        endDate: end,
      });
    }
    if (b > a * 1.03 && b > c * 1.03 && pctDiff(a, c) < 0.08) {
      hits.push({
        name: 'Rounding Top',
        confidence: 0.68,
        description: 'Inverted U distribution — gradual bearish top.',
        startDate: start,
        endDate: end,
      });
    }
  }

  // Flag / pennant: strong impulse then tight consolidation
  if (bars.length >= 25) {
    const impulse = bars.slice(0, Math.floor(bars.length * 0.4));
    const flag = bars.slice(Math.floor(bars.length * 0.4));
    const impulseRet =
      (impulse[impulse.length - 1]!.close - impulse[0]!.close) / impulse[0]!.close;
    const flagRange =
      (Math.max(...flag.map((b) => b.high)) - Math.min(...flag.map((b) => b.low))) /
      flag[0]!.close;
    if (Math.abs(impulseRet) > 0.1 && flagRange < 0.08) {
      hits.push({
        name: impulseRet > 0 ? 'Bull Flag' : 'Bear Flag',
        confidence: 0.7,
        description: 'Sharp impulse followed by tight consolidation — continuation pattern.',
        startDate: impulse[0]!.date,
        endDate: end,
      });
    }
  }

  // Deduplicate by name keeping highest confidence
  const best = new Map<string, NamedPatternHit>();
  for (const h of hits) {
    const prev = best.get(h.name);
    if (!prev || h.confidence > prev.confidence) best.set(h.name, h);
  }
  return [...best.values()].sort((a, b) => b.confidence - a.confidence);
}

function avg(xs: number[]): number {
  if (xs.length === 0) return 0;
  return xs.reduce((s, v) => s + v, 0) / xs.length;
}

/** Close series for DTW (last lookback bars). */
export function closesForWindow(bars: OhlcvBar[], lookback = 60): number[] {
  const slice = bars.length > lookback ? bars.slice(-lookback) : bars;
  return slice.map((b) => b.close);
}

/** Multi-channel shape: normalized close + range. */
export function shapeSeries(bars: OhlcvBar[], lookback = 60): number[] {
  const slice = bars.length > lookback ? bars.slice(-lookback) : bars;
  if (slice.length === 0) return [];
  const closes = slice.map((b) => b.close);
  const ranges = slice.map((b) => b.high - b.low);
  const base = closes[0] || 1;
  return closes.map((c, i) => (c - base) / base + 0.15 * ((ranges[i] || 0) / base));
}
