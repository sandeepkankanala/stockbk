export const LAST_BACKTEST_JOB_ID_KEY = 'lastBacktestJobId';

export function persistLastBacktestJobId(jobId: string): void {
  localStorage.setItem(LAST_BACKTEST_JOB_ID_KEY, jobId);
}

export function readLastBacktestJobId(): string {
  return localStorage.getItem(LAST_BACKTEST_JOB_ID_KEY) ?? '';
}
