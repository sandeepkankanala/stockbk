import { dtwSimilarity } from './dtw.js';
import { resample, zNormalize } from './dtw.js';
import { visualSimilarity, type VisualFingerprint } from './visualFingerprint.js';

export interface PatternSample {
  id: string;
  label: string;
  symbol: string | null;
  source: 'image' | 'symbol';
  filename?: string;
  previewDataUrl?: string | null;
  priceSeries: number[];
  visual: VisualFingerprint | null;
  namedHits: Array<{ name: string; confidence: number; description: string }>;
  primaryName: string | null;
}

export interface PatternCluster {
  id: string;
  name: string;
  description: string;
  memberIds: string[];
  exemplarId: string;
  centroidSeries: number[];
  visualCentroid: VisualFingerprint | null;
  memberCount: number;
  namedVotes: Record<string, number>;
}

function fusedSimilarity(a: PatternSample, b: PatternSample): number {
  const hasPrice = a.priceSeries.length >= 8 && b.priceSeries.length >= 8;
  const hasVisual = a.visual != null && b.visual != null;
  if (hasPrice && hasVisual) {
    return (
      0.6 * dtwSimilarity(a.priceSeries, b.priceSeries) +
      0.4 * visualSimilarity(a.visual!, b.visual!)
    );
  }
  if (hasPrice) return dtwSimilarity(a.priceSeries, b.priceSeries);
  if (hasVisual) return visualSimilarity(a.visual!, b.visual!);
  return 0;
}

function averageSeriesEsm(seriesList: number[][], len = 64): number[] {
  if (seriesList.length === 0) return [];
  const normed = seriesList.map((s) => zNormalize(resample(s, len)));
  const out = new Array(len).fill(0) as number[];
  for (const s of normed) {
    for (let i = 0; i < len; i++) out[i]! += s[i]!;
  }
  return out.map((v) => v / normed.length);
}

function averageVisual(visuals: VisualFingerprint[]): VisualFingerprint | null {
  if (visuals.length === 0) return null;
  const len = visuals[0]!.silhouette.length;
  const sil = new Array(len).fill(0) as number[];
  const hist = new Array(16).fill(0) as number[];
  for (const v of visuals) {
    for (let i = 0; i < len; i++) sil[i]! += v.silhouette[i] ?? 0;
    for (let i = 0; i < 16; i++) hist[i]! += v.histogram[i] ?? 0;
  }
  return {
    silhouette: sil.map((x) => x / visuals.length),
    histogram: hist.map((x) => x / visuals.length),
    width: visuals[0]!.width,
    height: visuals[0]!.height,
  };
}

/**
 * Agglomerative clustering by fused DTW + visual similarity.
 */
export function clusterSamples(
  samples: PatternSample[],
  similarityThreshold = 0.72
): PatternCluster[] {
  if (samples.length === 0) return [];

  type Node = { memberIds: string[]; samples: PatternSample[] };
  const nodes: Node[] = samples.map((s) => ({ memberIds: [s.id], samples: [s] }));

  const pairSim = (a: Node, b: Node): number => {
    let best = 0;
    for (const sa of a.samples) {
      for (const sb of b.samples) {
        best = Math.max(best, fusedSimilarity(sa, sb));
      }
    }
    return best;
  };

  while (nodes.length > 1) {
    let bestI = -1;
    let bestJ = -1;
    let best = -1;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const sim = pairSim(nodes[i]!, nodes[j]!);
        if (sim > best) {
          best = sim;
          bestI = i;
          bestJ = j;
        }
      }
    }
    if (best < similarityThreshold || bestI < 0) break;
    const a = nodes[bestI]!;
    const b = nodes[bestJ]!;
    const merged: Node = {
      memberIds: [...a.memberIds, ...b.memberIds],
      samples: [...a.samples, ...b.samples],
    };
    nodes.splice(bestJ, 1);
    nodes.splice(bestI, 1);
    nodes.push(merged);
  }

  return nodes.map((node, idx) => {
    const votes: Record<string, number> = {};
    for (const s of node.samples) {
      const name = s.primaryName ?? s.namedHits[0]?.name;
      if (name) votes[name] = (votes[name] ?? 0) + (s.namedHits[0]?.confidence ?? 0.5);
    }
    const votedName = Object.entries(votes).sort((x, y) => y[1] - x[1])[0]?.[0];
    const name = votedName ?? `Custom Pattern ${idx + 1}`;
    const description =
      votedName != null
        ? node.samples.find(
            (s) => s.primaryName === votedName || s.namedHits[0]?.name === votedName
          )?.namedHits[0]?.description ??
          `Cluster of ${node.samples.length} similar chart shapes matching ${votedName}.`
        : `Unsupervised cluster of ${node.samples.length} similar chart shapes (DTW + visual).`;

    let exemplar = node.samples[0]!;
    let bestScore = -1;
    for (const cand of node.samples) {
      const score =
        node.samples.reduce(
          (sum, other) => sum + (other.id === cand.id ? 0 : fusedSimilarity(cand, other)),
          0
        ) / Math.max(1, node.samples.length - 1);
      if (score > bestScore) {
        bestScore = score;
        exemplar = cand;
      }
    }

    return {
      id: `cluster-${idx + 1}`,
      name,
      description,
      memberIds: node.memberIds,
      exemplarId: exemplar.id,
      centroidSeries: averageSeriesEsm(
        node.samples.map((s) => s.priceSeries).filter((s) => s.length >= 8)
      ),
      visualCentroid: averageVisual(
        node.samples.map((s) => s.visual).filter((v): v is VisualFingerprint => v != null)
      ),
      memberCount: node.samples.length,
      namedVotes: votes,
    };
  });
}

export function matchSampleToClusters(
  sample: PatternSample,
  clusters: PatternCluster[],
  trainSamples: PatternSample[]
): Array<{
  clusterId: string;
  patternName: string;
  confidence: number;
  dtwScore: number;
  visualScore: number | null;
  matchedExemplarLabel: string;
}> {
  const byId = new Map(trainSamples.map((s) => [s.id, s]));
  const results = clusters.map((cluster) => {
    const exemplar = byId.get(cluster.exemplarId);
    let dtwScore = 0;
    let visualScore: number | null = null;

    if (sample.priceSeries.length >= 8 && cluster.centroidSeries.length >= 8) {
      dtwScore = dtwSimilarity(sample.priceSeries, cluster.centroidSeries);
    } else if (exemplar && sample.priceSeries.length >= 8 && exemplar.priceSeries.length >= 8) {
      dtwScore = dtwSimilarity(sample.priceSeries, exemplar.priceSeries);
    }

    if (sample.visual && cluster.visualCentroid) {
      visualScore = visualSimilarity(sample.visual, cluster.visualCentroid);
    } else if (sample.visual && exemplar?.visual) {
      visualScore = visualSimilarity(sample.visual, exemplar.visual);
    }

    let confidence: number;
    if (visualScore != null && dtwScore > 0) {
      confidence = 0.6 * dtwScore + 0.4 * visualScore;
    } else if (dtwScore > 0) {
      confidence = dtwScore;
    } else if (visualScore != null) {
      confidence = visualScore;
    } else {
      confidence = 0;
    }

    if (sample.primaryName && sample.primaryName === cluster.name) {
      confidence = Math.min(0.99, confidence + 0.08);
    }

    return {
      clusterId: cluster.id,
      patternName: cluster.name,
      confidence: Math.round(confidence * 1000) / 1000,
      dtwScore: Math.round(dtwScore * 1000) / 1000,
      visualScore: visualScore != null ? Math.round(visualScore * 1000) / 1000 : null,
      matchedExemplarLabel: exemplar?.label ?? cluster.name,
    };
  });

  return results.sort((a, b) => b.confidence - a.confidence);
}
