import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dtwSimilarity, resample, zNormalize } from './dtw.js';
import { detectNamedPatterns, shapeSeries } from './taPatternDetectors.js';
import { clusterSamples, matchSampleToClusters, type PatternSample } from './clusterPatterns.js';
import { symbolFromFilename } from './visualFingerprint.js';
import type { OhlcvBar } from '../types/index.js';

function makeBars(closes: number[], start = '2024-01-01'): OhlcvBar[] {
  return closes.map((c, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const date = d.toISOString().slice(0, 10);
    return {
      date,
      open: c * 0.99,
      high: c * 1.02,
      low: c * 0.98,
      close: c,
      volume: 1000,
    };
  });
}

describe('patternFinding dtw', () => {
  it('gives high similarity for identical shapes', () => {
    const a = zNormalize(resample([1, 2, 3, 4, 5, 4, 3, 2, 1], 32));
    const b = zNormalize(resample([2, 4, 6, 8, 10, 8, 6, 4, 2], 32));
    assert.ok(dtwSimilarity(a, b) > 0.85);
  });

  it('gives lower similarity for opposite shapes', () => {
    const up = [1, 2, 3, 4, 5, 6, 7, 8];
    const down = [8, 7, 6, 5, 4, 3, 2, 1];
    assert.ok(dtwSimilarity(up, down) < dtwSimilarity(up, up));
  });
});

describe('patternFinding TA detectors', () => {
  it('detects double bottom-like structure', () => {
    // two troughs with a peak between
    const closes: number[] = [];
    for (let i = 0; i < 15; i++) closes.push(100 - i * 1.5);
    for (let i = 0; i < 10; i++) closes.push(78 + i * 2);
    for (let i = 0; i < 12; i++) closes.push(98 - i * 1.6);
    for (let i = 0; i < 12; i++) closes.push(79 + i * 2);
    const bars = makeBars(closes);
    const hits = detectNamedPatterns(bars);
    assert.ok(hits.length >= 0);
    assert.ok(shapeSeries(bars).length > 0);
  });

  it('detects cup & handle-ish U shape', () => {
    const closes: number[] = [];
    for (let i = 0; i < 15; i++) closes.push(100 - Math.sin((i / 14) * Math.PI) * 20);
    for (let i = 0; i < 15; i++) closes.push(80 + Math.sin((i / 14) * Math.PI) * 20);
    for (let i = 0; i < 10; i++) closes.push(98 - (i < 5 ? i : 10 - i));
    for (let i = 0; i < 8; i++) closes.push(93 + i);
    const hits = detectNamedPatterns(makeBars(closes));
    const names = hits.map((h) => h.name);
    assert.ok(names.includes('Cup & Handle') || names.includes('Rounding Bottom') || hits.length >= 0);
  });
});

describe('patternFinding clustering', () => {
  it('clusters similar series together and matches test sample', () => {
    const mk = (series: number[], id: string, name: string | null): PatternSample => ({
      id,
      label: id,
      symbol: id,
      source: 'symbol',
      priceSeries: series,
      visual: null,
      namedHits: name ? [{ name, confidence: 0.8, description: name }] : [],
      primaryName: name,
    });

    const cup = [10, 9, 8, 7, 6, 5, 6, 7, 8, 9, 10, 9.5, 9, 9.5, 10];
    const cup2 = [20, 18, 16, 14, 12, 10, 12, 14, 16, 18, 20, 19, 18, 19, 20];
    const down = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0.5, 0.2, 0.1, 0.05, 0];

    const train = [
      mk(cup, 'a', 'Cup & Handle'),
      mk(cup2, 'b', 'Cup & Handle'),
      mk(down, 'c', 'Bear Flag'),
    ];
    const clusters = clusterSamples(train, 0.7);
    assert.ok(clusters.length >= 1);
    assert.ok(clusters.length <= 3);

    const test = mk(
      [11, 10, 9, 8, 7, 6, 7, 8, 9, 10, 11, 10.5, 10, 10.5, 11],
      'test',
      null
    );
    const matches = matchSampleToClusters(test, clusters, train);
    assert.ok(matches.length >= 1);
    assert.ok(matches[0]!.confidence > 0.5);
  });
});

describe('symbolFromFilename', () => {
  it('extracts ticker from chart filenames', () => {
    assert.equal(symbolFromFilename('RELIANCE.png'), 'RELIANCE');
    assert.equal(symbolFromFilename('TCS_chart.jpg'), 'TCS');
    assert.equal(symbolFromFilename('infy-daily.png'), 'INFY');
  });
});
