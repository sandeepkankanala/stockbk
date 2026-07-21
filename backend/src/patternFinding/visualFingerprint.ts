import { PNG } from 'pngjs';
import jpeg from 'jpeg-js';
import { cosineSimilarity, dtwSimilarity, resample, zNormalize } from './dtw.js';

export interface VisualFingerprint {
  /** Column-average brightness silhouette (chart shape proxy). */
  silhouette: number[];
  /** Coarse grayscale histogram (16 bins). */
  histogram: number[];
  width: number;
  height: number;
}

interface RgbaImage {
  width: number;
  height: number;
  data: Buffer | Uint8Array;
}

function decodeImage(buffer: Buffer, mimeOrName: string): RgbaImage | null {
  const lower = mimeOrName.toLowerCase();
  try {
    if (lower.includes('png') || lower.endsWith('.png')) {
      const png = PNG.sync.read(buffer);
      return { width: png.width, height: png.height, data: png.data };
    }
    if (
      lower.includes('jpeg') ||
      lower.includes('jpg') ||
      lower.endsWith('.jpg') ||
      lower.endsWith('.jpeg')
    ) {
      const decoded = jpeg.decode(buffer, { useTArray: true, formatAsRGBA: true });
      return { width: decoded.width, height: decoded.height, data: decoded.data };
    }
  } catch {
    return null;
  }
  return null;
}

function grayscaleAt(img: RgbaImage, x: number, y: number): number {
  const i = (y * img.width + x) * 4;
  const r = img.data[i] ?? 0;
  const g = img.data[i + 1] ?? 0;
  const b = img.data[i + 2] ?? 0;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/** Downsample chart image into silhouette + histogram fingerprint. */
export function computeVisualFingerprint(
  buffer: Buffer,
  mimeOrName: string,
  cols = 64,
  rows = 48
): VisualFingerprint | null {
  const img = decodeImage(buffer, mimeOrName);
  if (!img || img.width < 8 || img.height < 8) return null;

  // Sample a grid across the image (ignore very bright borders somewhat via full grid)
  const grid: number[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: number[] = [];
    const y = Math.min(img.height - 1, Math.floor(((r + 0.5) / rows) * img.height));
    for (let c = 0; c < cols; c++) {
      const x = Math.min(img.width - 1, Math.floor(((c + 0.5) / cols) * img.width));
      row.push(grayscaleAt(img, x, y));
    }
    grid.push(row);
  }

  // Silhouette: for each column, find the darkest pixel row (candles/lines are darker)
  const silhouette: number[] = [];
  for (let c = 0; c < cols; c++) {
    let minVal = 255;
    let minRow = rows / 2;
    for (let r = 0; r < rows; r++) {
      const v = grid[r]![c]!;
      if (v < minVal) {
        minVal = v;
        minRow = r;
      }
    }
    // Invert row index so higher price ≈ higher value
    silhouette.push(1 - minRow / Math.max(1, rows - 1));
  }

  const histogram = new Array(16).fill(0) as number[];
  let total = 0;
  for (const row of grid) {
    for (const v of row) {
      const bin = Math.min(15, Math.floor((v / 256) * 16));
      histogram[bin]!++;
      total++;
    }
  }
  for (let i = 0; i < histogram.length; i++) {
    histogram[i] = total > 0 ? histogram[i]! / total : 0;
  }

  return {
    silhouette: zNormalize(resample(silhouette, 64)),
    histogram,
    width: img.width,
    height: img.height,
  };
}

export function visualSimilarity(a: VisualFingerprint, b: VisualFingerprint): number {
  const shape = dtwSimilarity(a.silhouette, b.silhouette, 64);
  const tone = cosineSimilarity(a.histogram, b.histogram);
  return Math.round((0.75 * shape + 0.25 * tone) * 1000) / 1000;
}

/** Guess ticker from chart filename: RELIANCE.png, TCS_chart.jpg, nifty50-1y.png */
export function symbolFromFilename(filename: string): string | null {
  const base = filename.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');
  const cleaned = base
    .replace(/[_\-.\s]+(chart|daily|weekly|monthly|1y|3y|5y|6m|candles?|nse|bse).*$/i, '')
    .replace(/[_\-.\s]+/g, '')
    .toUpperCase();
  if (!/^[A-Z][A-Z0-9.&-]{0,20}$/.test(cleaned)) return null;
  if (cleaned.length < 2) return null;
  return cleaned;
}
