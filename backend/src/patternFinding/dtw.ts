/**
 * Dynamic Time Warping — exact shape similarity for price / chart series.
 * Uses Sakoe-Chiba band for speed while staying near-optimal for chart windows.
 */

export function zNormalize(series: number[]): number[] {
  if (series.length === 0) return [];
  const mean = series.reduce((s, v) => s + v, 0) / series.length;
  const variance = series.reduce((s, v) => s + (v - mean) ** 2, 0) / series.length;
  const std = Math.sqrt(variance);
  if (std < 1e-12) return series.map(() => 0);
  return series.map((v) => (v - mean) / std);
}

export function resample(series: number[], targetLen: number): number[] {
  if (series.length === 0 || targetLen <= 0) return [];
  if (series.length === targetLen) return [...series];
  if (targetLen === 1) return [series[series.length - 1]!];
  const out: number[] = [];
  for (let i = 0; i < targetLen; i++) {
    const t = (i / (targetLen - 1)) * (series.length - 1);
    const lo = Math.floor(t);
    const hi = Math.min(series.length - 1, Math.ceil(t));
    const frac = t - lo;
    out.push(series[lo]! * (1 - frac) + series[hi]! * frac);
  }
  return out;
}

/** Classic DTW distance with optional Sakoe-Chiba window (fraction of length). */
export function dtwDistance(
  a: number[],
  b: number[],
  windowFrac = 0.15
): number {
  const n = a.length;
  const m = b.length;
  if (n === 0 || m === 0) return Infinity;

  const window = Math.max(1, Math.floor(Math.max(n, m) * windowFrac));
  const prev = new Float64Array(m + 1).fill(Infinity);
  const curr = new Float64Array(m + 1).fill(Infinity);
  prev[0] = 0;

  for (let i = 1; i <= n; i++) {
    curr.fill(Infinity);
    const jStart = Math.max(1, i - window);
    const jEnd = Math.min(m, i + window);
    for (let j = jStart; j <= jEnd; j++) {
      const cost = (a[i - 1]! - b[j - 1]!) ** 2;
      curr[j] = cost + Math.min(prev[j]!, curr[j - 1]!, prev[j - 1]!);
    }
    prev.set(curr);
  }
  return Math.sqrt(prev[m]!);
}

/** Similarity in [0, 1] from DTW distance on z-normalized resampled series. */
export function dtwSimilarity(
  a: number[],
  b: number[],
  targetLen = 64
): number {
  const na = zNormalize(resample(a, targetLen));
  const nb = zNormalize(resample(b, targetLen));
  const dist = dtwDistance(na, nb);
  // Soft map: distance 0 → 1, larger → toward 0
  return Math.max(0, Math.min(1, 1 / (1 + dist / Math.sqrt(targetLen))));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < n; i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  if (na < 1e-12 || nb < 1e-12) return 0;
  return Math.max(0, Math.min(1, (dot / Math.sqrt(na * nb) + 1) / 2));
}
