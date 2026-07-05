import { v4 as uuidv4 } from 'uuid';
import pLimit from 'p-limit';
import { config } from '../config/defaults.js';
import type { InputRow } from '../types/index.js';
import { processWeeklySignal, buildWeeklyBacktestSummary } from './weeklyBacktestEngine.js';
import type { WeeklyBacktestConfig, WeeklyBacktestJobState } from './types.js';

/** Mark stuck jobs failed so a new run can start. */
const STALE_JOB_MS = 45 * 60 * 1000;

class WeeklyBacktestJobManager {
  private jobs = new Map<string, WeeklyBacktestJobState>();
  private activeJobId: string | null = null;
  private cancelledJobIds = new Set<string>();

  getJob(jobId: string): WeeklyBacktestJobState | undefined {
    return this.jobs.get(jobId);
  }

  getActiveJob(): WeeklyBacktestJobState | null {
    if (!this.activeJobId) return null;
    const job = this.jobs.get(this.activeJobId);
    if (!job) {
      this.activeJobId = null;
      return null;
    }
    this.releaseIfStale(job, this.activeJobId);
    if (job.status === 'queued' || job.status === 'running') {
      return job;
    }
    this.activeJobId = null;
    return null;
  }

  cancelActiveJob(): WeeklyBacktestJobState | null {
    const active = this.getActiveJob();
    if (!active) return null;

    this.cancelledJobIds.add(active.jobId);
    active.status = 'failed';
    active.errorMessage = 'Cancelled by user';
    active.completedAt = new Date().toISOString();
    if (this.activeJobId === active.jobId) {
      this.activeJobId = null;
    }
    return active;
  }

  private releaseIfStale(job: WeeklyBacktestJobState, jobId: string): void {
    if (job.status !== 'queued' && job.status !== 'running') return;

    const ageMs = Date.now() - new Date(job.startedAt).getTime();
    if (ageMs <= STALE_JOB_MS) return;

    this.cancelledJobIds.add(jobId);
    job.status = 'failed';
    job.errorMessage = 'Job timed out. Cancel and run again.';
    job.completedAt = new Date().toISOString();
    if (this.activeJobId === jobId) {
      this.activeJobId = null;
    }
  }

  async startJob(rows: InputRow[], jobConfig: WeeklyBacktestConfig): Promise<WeeklyBacktestJobState> {
    const existing = this.getActiveJob();
    if (existing) {
      throw Object.assign(new Error('A weekly backtest job is already running'), {
        code: 'WEEKLY_BACKTEST_RUNNING',
        activeJobId: existing.jobId,
      });
    }

    const jobId = uuidv4();
    const startedAt = new Date().toISOString();
    const job: WeeklyBacktestJobState = {
      jobId,
      status: 'queued',
      config: jobConfig,
      progress: {
        total: rows.length,
        completed: 0,
        currentSymbol: '',
        percentComplete: 0,
      },
      results: [],
      summary: null,
      errorMessage: null,
      startedAt,
      completedAt: null,
    };

    this.jobs.set(jobId, job);
    this.activeJobId = jobId;
    void this.runJob(jobId, rows);
    return job;
  }

  private async runJob(jobId: string, rows: InputRow[]): Promise<void> {
    const job = this.jobs.get(jobId);
    if (!job) return;

    job.status = 'running';

    try {
      const limit = pLimit(config.symbolConcurrency);
      const tasks = rows.map((row) =>
        limit(async () => {
          if (this.cancelledJobIds.has(jobId)) return;

          job.progress.currentSymbol = row.symbol;
          const result = await processWeeklySignal(row, job.config);
          if (this.cancelledJobIds.has(jobId)) return;

          job.results.push(result);
          job.progress.completed += 1;
          job.progress.percentComplete = Math.round((job.progress.completed / job.progress.total) * 100);
        })
      );

      await Promise.all(tasks);

      if (this.cancelledJobIds.has(jobId)) return;

      job.summary = buildWeeklyBacktestSummary(job.results, job.config);
      job.status = 'completed';
      job.completedAt = new Date().toISOString();
      job.progress.percentComplete = 100;
      job.progress.currentSymbol = '';
    } catch (error) {
      if (!this.cancelledJobIds.has(jobId)) {
        job.status = 'failed';
        job.errorMessage = error instanceof Error ? error.message : String(error);
        job.completedAt = new Date().toISOString();
      }
    } finally {
      this.cancelledJobIds.delete(jobId);
      if (this.activeJobId === jobId) {
        this.activeJobId = null;
      }
    }
  }
}

export const weeklyBacktestJobManager = new WeeklyBacktestJobManager();
