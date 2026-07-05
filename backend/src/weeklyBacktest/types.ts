export type WeeklyTradeResultType = 'TARGET' | 'STOPLOSS' | 'NO_BREAKOUT' | 'OPEN' | 'ERROR';

export interface WeeklyBacktestConfig {
  targetPercent: number;
  stoplossPercent: number;
}

export interface WeeklyTradeResult {
  symbol: string;
  signalDate: string;
  weekHighDate: string | null;
  weekHighPrice: number | null;
  buyDate: string | null;
  buyPrice: number | null;
  targetPrice: number | null;
  stoplossPrice: number | null;
  result: WeeklyTradeResultType;
  resultDate: string | null;
  days: number | null;
  errorMessage: string | null;
}

export interface WeeklyBacktestSummary {
  totalSignals: number;
  processed: number;
  errors: number;
  noBreakout: number;
  targetFirst: number;
  stoplossFirst: number;
  open: number;
  targetFirstPct: number;
  stoplossFirstPct: number;
  resolvedCount: number;
  winRatePct: number;
  riskRewardLabel: string;
}

export interface WeeklyBacktestJobState {
  jobId: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  config: WeeklyBacktestConfig;
  progress: {
    total: number;
    completed: number;
    currentSymbol: string;
    percentComplete: number;
  };
  results: WeeklyTradeResult[];
  summary: WeeklyBacktestSummary | null;
  errorMessage: string | null;
  startedAt: string;
  completedAt: string | null;
}
