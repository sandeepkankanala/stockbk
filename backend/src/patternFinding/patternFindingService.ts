import { v4 as uuidv4 } from 'uuid';
import { dayjs, todayIso } from '../utils/dateParser.js';
import { yahooFinanceService } from '../services/yahooFinanceService.js';
import {
  clusterSamples,
  matchSampleToClusters,
  type PatternCluster,
  type PatternSample,
} from './clusterPatterns.js';
import { detectNamedPatterns, shapeSeries } from './taPatternDetectors.js';
import {
  computeVisualFingerprint,
  symbolFromFilename,
} from './visualFingerprint.js';
import {
  createPatternSession,
  getPatternSession,
  savePatternSession,
  type PatternSession,
} from './patternStore.js';

const MAX_PREVIEW_BYTES = 80_000;

export interface ChartUpload {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
}

function toPreviewDataUrl(file: ChartUpload): string | null {
  if (file.buffer.length > MAX_PREVIEW_BYTES) return null;
  const mime = file.mimetype || 'image/png';
  if (!mime.startsWith('image/')) return null;
  return `data:${mime};base64,${file.buffer.toString('base64')}`;
}

async function buildSampleFromSymbol(
  symbol: string,
  lookbackDays: number,
  extras?: Partial<Pick<PatternSample, 'source' | 'filename' | 'previewDataUrl' | 'visual' | 'label'>>
): Promise<PatternSample> {
  const periodStart = dayjs(todayIso()).subtract(lookbackDays + 30, 'day').format('YYYY-MM-DD');
  const { bars, error } = await yahooFinanceService.fetchForSymbol(symbol, periodStart);
  const base = {
    id: uuidv4(),
    label: extras?.label ?? symbol,
    symbol,
    source: extras?.source ?? ('symbol' as const),
    filename: extras?.filename,
    previewDataUrl: extras?.previewDataUrl ?? null,
    visual: extras?.visual ?? null,
  };

  if (error || bars.length === 0) {
    return {
      ...base,
      priceSeries: extras?.visual?.silhouette ?? [],
      namedHits: [],
      primaryName: null,
    };
  }

  const windowBars =
    bars.length > lookbackDays ? bars.slice(-Math.min(bars.length, lookbackDays)) : bars;
  const namedHits = detectNamedPatterns(windowBars).map((h) => ({
    name: h.name,
    confidence: h.confidence,
    description: h.description,
  }));

  return {
    ...base,
    priceSeries: shapeSeries(windowBars, lookbackDays),
    namedHits,
    primaryName: namedHits[0]?.name ?? null,
  };
}

async function buildSampleFromImage(
  file: ChartUpload,
  lookbackDays: number
): Promise<PatternSample> {
  const visual = computeVisualFingerprint(file.buffer, file.mimetype || file.originalname);
  const symbol = symbolFromFilename(file.originalname);
  const previewDataUrl = toPreviewDataUrl(file);

  if (symbol) {
    const sample = await buildSampleFromSymbol(symbol, lookbackDays, {
      source: 'image',
      filename: file.originalname,
      previewDataUrl,
      visual,
      label: `${symbol} (${file.originalname})`,
    });
    return sample;
  }

  return {
    id: uuidv4(),
    label: file.originalname,
    symbol: null,
    source: 'image',
    filename: file.originalname,
    previewDataUrl,
    priceSeries: visual?.silhouette ?? [],
    visual,
    namedHits: [],
    primaryName: null,
  };
}

function publicSample(s: PatternSample) {
  return {
    id: s.id,
    label: s.label,
    symbol: s.symbol,
    source: s.source,
    filename: s.filename,
    previewDataUrl: s.previewDataUrl,
    primaryName: s.primaryName,
    namedHits: s.namedHits,
    hasPriceSeries: s.priceSeries.length >= 8,
    hasVisual: s.visual != null,
  };
}

function publicCluster(c: PatternCluster, samples: PatternSample[]) {
  const members = c.memberIds
    .map((id) => samples.find((s) => s.id === id))
    .filter((s): s is PatternSample => s != null)
    .map((s) => ({ id: s.id, label: s.label, symbol: s.symbol, primaryName: s.primaryName }));
  const exemplar = samples.find((s) => s.id === c.exemplarId);
  return {
    id: c.id,
    name: c.name,
    description: c.description,
    memberCount: c.memberCount,
    namedVotes: c.namedVotes,
    members,
    exemplar: exemplar
      ? {
          id: exemplar.id,
          label: exemplar.label,
          previewDataUrl: exemplar.previewDataUrl,
          primaryName: exemplar.primaryName,
        }
      : null,
  };
}

export async function trainFromCharts(
  files: ChartUpload[],
  lookbackDays = 90,
  similarityThreshold = 0.72
): Promise<{
  sessionId: string;
  sampleCount: number;
  clusterCount: number;
  samples: ReturnType<typeof publicSample>[];
  clusters: ReturnType<typeof publicCluster>[];
}> {
  if (files.length === 0) {
    throw new Error('Upload at least one chart image');
  }
  if (files.length > 80) {
    throw new Error('Maximum 80 training charts per session');
  }

  const session = createPatternSession(lookbackDays);
  const samples: PatternSample[] = [];
  for (const file of files) {
    samples.push(await buildSampleFromImage(file, lookbackDays));
  }

  const usable = samples.filter((s) => s.priceSeries.length >= 8 || s.visual != null);
  const clusters = clusterSamples(usable, similarityThreshold);
  session.trainSamples = samples;
  session.clusters = clusters;
  session.status = 'trained';
  savePatternSession(session);

  return {
    sessionId: session.id,
    sampleCount: samples.length,
    clusterCount: clusters.length,
    samples: samples.map(publicSample),
    clusters: clusters.map((c) => publicCluster(c, samples)),
  };
}

export async function trainFromSymbols(
  symbols: string[],
  lookbackDays = 90,
  similarityThreshold = 0.72
): Promise<{
  sessionId: string;
  sampleCount: number;
  clusterCount: number;
  samples: ReturnType<typeof publicSample>[];
  clusters: ReturnType<typeof publicCluster>[];
}> {
  const cleaned = [...new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))];
  if (cleaned.length === 0) throw new Error('Provide at least one symbol');
  if (cleaned.length > 80) throw new Error('Maximum 80 symbols per session');

  const session = createPatternSession(lookbackDays);
  const samples: PatternSample[] = [];
  for (const symbol of cleaned) {
    samples.push(await buildSampleFromSymbol(symbol, lookbackDays));
  }

  const usable = samples.filter((s) => s.priceSeries.length >= 8);
  const clusters = clusterSamples(usable, similarityThreshold);
  session.trainSamples = samples;
  session.clusters = clusters;
  session.status = 'trained';
  savePatternSession(session);

  return {
    sessionId: session.id,
    sampleCount: samples.length,
    clusterCount: clusters.length,
    samples: samples.map(publicSample),
    clusters: clusters.map((c) => publicCluster(c, samples)),
  };
}

export async function classifyCharts(
  sessionId: string,
  files: ChartUpload[]
): Promise<{
  sessionId: string;
  results: Array<{
    label: string;
    symbol: string | null;
    primaryName: string | null;
    namedHits: PatternSample['namedHits'];
    previewDataUrl: string | null | undefined;
    topMatches: ReturnType<typeof matchSampleToClusters>;
    bestMatch: ReturnType<typeof matchSampleToClusters>[number] | null;
  }>;
}> {
  const session = getPatternSession(sessionId);
  if (!session || session.status !== 'trained' || session.clusters.length === 0) {
    throw new Error('Train a pattern session first');
  }
  if (files.length === 0) throw new Error('Upload at least one test chart');
  if (files.length > 80) throw new Error('Maximum 80 test charts');

  const results = [];
  for (const file of files) {
    const sample = await buildSampleFromImage(file, session.lookbackDays);
    const topMatches = matchSampleToClusters(sample, session.clusters, session.trainSamples).slice(
      0,
      5
    );
    results.push({
      label: sample.label,
      symbol: sample.symbol,
      primaryName: sample.primaryName,
      namedHits: sample.namedHits,
      previewDataUrl: sample.previewDataUrl,
      topMatches,
      bestMatch: topMatches[0] ?? null,
    });
  }

  return { sessionId, results };
}

export async function classifySymbols(
  sessionId: string,
  symbols: string[]
): Promise<{
  sessionId: string;
  results: Array<{
    label: string;
    symbol: string | null;
    primaryName: string | null;
    namedHits: PatternSample['namedHits'];
    previewDataUrl: string | null | undefined;
    topMatches: ReturnType<typeof matchSampleToClusters>;
    bestMatch: ReturnType<typeof matchSampleToClusters>[number] | null;
  }>;
}> {
  const session = getPatternSession(sessionId);
  if (!session || session.status !== 'trained' || session.clusters.length === 0) {
    throw new Error('Train a pattern session first');
  }
  const cleaned = [...new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))];
  if (cleaned.length === 0) throw new Error('Provide at least one symbol');

  const results = [];
  for (const symbol of cleaned) {
    const sample = await buildSampleFromSymbol(symbol, session.lookbackDays);
    const topMatches = matchSampleToClusters(sample, session.clusters, session.trainSamples).slice(
      0,
      5
    );
    results.push({
      label: sample.label,
      symbol: sample.symbol,
      primaryName: sample.primaryName,
      namedHits: sample.namedHits,
      previewDataUrl: sample.previewDataUrl,
      topMatches,
      bestMatch: topMatches[0] ?? null,
    });
  }

  return { sessionId, results };
}

export function getSessionSummary(sessionId: string): PatternSession | null {
  return getPatternSession(sessionId);
}
