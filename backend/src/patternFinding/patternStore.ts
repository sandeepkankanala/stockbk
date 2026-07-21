import { v4 as uuidv4 } from 'uuid';
import type { PatternCluster, PatternSample } from './clusterPatterns.js';
import { config } from '../config/defaults.js';

export interface PatternSession {
  id: string;
  createdAt: number;
  lookbackDays: number;
  trainSamples: PatternSample[];
  clusters: PatternCluster[];
  status: 'empty' | 'trained';
}

const sessions = new Map<string, PatternSession>();

function pruneExpired(): void {
  const now = Date.now();
  for (const [id, s] of sessions) {
    if (now - s.createdAt > config.uploadExpiryMs) sessions.delete(id);
  }
}

export function createPatternSession(lookbackDays = 90): PatternSession {
  pruneExpired();
  const session: PatternSession = {
    id: uuidv4(),
    createdAt: Date.now(),
    lookbackDays,
    trainSamples: [],
    clusters: [],
    status: 'empty',
  };
  sessions.set(session.id, session);
  return session;
}

export function getPatternSession(id: string): PatternSession | null {
  pruneExpired();
  return sessions.get(id) ?? null;
}

export function savePatternSession(session: PatternSession): void {
  sessions.set(session.id, session);
}

export function deletePatternSession(id: string): void {
  sessions.delete(id);
}
