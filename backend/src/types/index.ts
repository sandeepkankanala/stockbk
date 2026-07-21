export type SameDayHitMode = 'STOPLOSS_FIRST' | 'TARGET_FIRST';

export type TradeResultType = 'TARGET' | 'STOPLOSS' | 'NO_BREAKOUT' | 'OPEN' | 'ERROR';

export type JobStatus = 'queued' | 'running' | 'completed' | 'failed';

export interface InputRow {
  date: string;
  symbol: string;
  rowIndex: number;
}

export interface InvalidRow {
  rowIndex: number;
  rawDate: string;
  symbol: string;
  reason: string;
}

export interface ParsedUpload {
  validRows: InputRow[];
  invalidRows: InvalidRow[];
  duplicatesRemoved: number;
}

export interface ScannerSymbolInvalidRow {
  rowIndex: number;
  rawSymbol: string;
  reason: string;
}

export interface ParsedScannerSymbolList {
  symbols: string[];
  invalidRows: ScannerSymbolInvalidRow[];
  duplicatesRemoved: number;
}

export interface UploadRecord {
  uploadId: string;
  parsed: ParsedUpload;
  createdAt: string;
}

export interface SymbolJob {
  symbol: string;
  minDate: string;
  yahooSymbol: string;
}

export interface OhlcvBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface PricePathPoint {
  date: string;
  pct: number;
  /** Index close (benchmark series only). */
  close?: number;
}

export interface AthEventPoint {
  date: string;
  pct: number;
}

export interface BenchmarkSeries {
  label: string;
  startDate: string;
  /** First index close on/after startDate (for deriving price from %). */
  baseClose?: number;
  points: PricePathPoint[];
}

export interface SymbolDateEntry {
  date: string;
  kept: boolean;
  monthsFromMin: number;
  monthsFromLastKept: number;
  reason: string;
}

export interface SymbolDuplicateNote {
  symbol: string;
  minDate: string;
  entries: SymbolDateEntry[];
  results?: Array<{
    minDate: string;
    result: string;
    buyDate: string | null;
    pctFromBuyPrice: number | null;
  }>;
}

export interface BacktestConfig {
  targetPercent: number;
  stoplossPercent: number;
  sameDayHitMode: SameDayHitMode;
  investmentAmount: number;
  nearBuyPlusPct: number;
  nearBuyMinusPct: number;
}

export interface PullbackCycleEvent {
  cycleNumber: 1 | 2;
  /** Target that starts this cycle (initial FTT for cycle 1). */
  targetDate: string;
  /** First later date whose low touches the original buy price. */
  pullbackDate: string;
  result: 'TARGET' | 'STOPLOSS' | 'OPEN';
  resultDate: string | null;
  daysFromPullback: number | null;
}

export interface FslRecoveryPath {
  fslDate: string;
  recoveryDate: string | null;
  targetAfterRecovery: boolean;
  targetAfterRecoveryDate: string | null;
  fslAfterRecoveryTarget: boolean;
  fslAfterRecoveryTargetDate: string | null;
}

export interface TradeResult {
  symbol: string;
  minDate: string;
  buyPrice: number | null;
  buyDate: string | null;
  targetPrice: number | null;
  stoplossPrice: number | null;
  result: TradeResultType;
  resultDate: string | null;
  days: number | null;
  status: 'SUCCESS' | 'ERROR';
  errorMessage: string | null;
  monthHighDate: string | null;
  breakoutCandleHigh: number | null;
  exitPrice: number | null;
  latestClosePrice: number | null;
  pctFromBuyPrice: number | null;
  distToNearBand: number | null;
  investmentAmount: number | null;
  exitValue: number | null;
  pnl: number | null;
  returnPercent: number | null;
  stoplossHitTillDate: boolean | null;
  stoplossHitDate: string | null;
  stoplossHitDays: number | null;
  targetHitTillDate: boolean | null;
  targetHitDate: string | null;
  targetHitDays: number | null;
  firstHit: 'TARGET' | 'STOPLOSS' | null;
  firstHitDate: string | null;
  firstHitDays: number | null;
  stoplossAfterTargetHit: boolean | null;
  stoplossAfterTargetDate: string | null;
  targetAfterStoplossHit: boolean | null;
  targetAfterStoplossDate: string | null;
  recoveredToBuyAfterSl: boolean | null;
  recoveryDate: string | null;
  secondStoplossHit: boolean | null;
  secondStoplossHitDate: string | null;
  newAthAfterFtt: boolean | null;
  lowHitBuyAfterFtt: boolean | null;
  lowHitSlAfterFtt: boolean | null;
  targetAfterPullbackHit: boolean | null;
  targetAfterPullbackDate: string | null;
  stoplossAfterPullbackHit: boolean | null;
  stoplossAfterPullbackDate: string | null;
  firstHitAfterPullback: 'TARGET' | 'STOPLOSS' | null;
  firstHitAfterPullbackDate: string | null;
  firstHitAfterPullbackDays: number | null;
  targetAfterRecovery: boolean | null;
  newAthAfterRecoveryTarget: boolean | null;
  newAthAfterFttDate: string | null;
  lowHitBuyAfterFttDate: string | null;
  targetAfterRecoveryDate: string | null;
  newAthAfterRecoveryTargetDate: string | null;
  signalMonthLowPrice: number | null;
  signalMonthLowDate: string | null;
  hitSignalMonthLow: boolean | null;
  hitSignalMonthLowDate: string | null;
  hitSignalMonthLowAfterPullback: boolean | null;
  hitSignalMonthLowAfterPullbackDate: string | null;
  pullbackCycleCount: number | null;
  /** Max % fall below monthly 50 EMA from buy until first target/SL hit (or till latest bar if still OPEN). */
  maxFallFromMonthlyEma50BeforeFirstHit: number | null;
  /** Max % fall below ATH/LOW midpoint (pre-signal) from buy until first target/SL hit (or till latest bar if still OPEN). */
  maxFallFromMidpointBeforeFirstHit: number | null;
  /** ATH/LOW midpoint price before signal: (ATH + LOW) / 2. */
  midpointPrice: number | null;
  /** (latest close − ATH/LOW midpoint) / midpoint × 100. */
  pctFromMidpoint: number | null;
  /** On SL hit date: Nifty 50 close above daily 50 EMA? */
  niftyAboveEma50OnSlHit: boolean | null;
  /** On SL hit date: Nifty 50 close above daily 200 EMA? */
  niftyAboveEma200OnSlHit: boolean | null;
  /** Signal-month candle: (high − low) / low × 100. */
  signalMonthLowToHighPct: number | null;
  /** Signal-month candle: (close − open) / open × 100. */
  signalMonthOpenToClosePct: number | null;
  /** First two authoritative FTT → pullback cycles. */
  pullbackCycles?: PullbackCycleEvent[] | null;
  /** Authoritative first-FSL recovery path. */
  fslRecoveryPath?: FslRecoveryPath | null;
  pricePath: PricePathPoint[] | null;
  athEvents: AthEventPoint[] | null;
  prediction?: TradePrediction | null;
}

export interface Scenario2Summary {
  eligibleTrades: number;
  recoveredToBuyCount: number;
  recoveredToBuyPct: number;
  secondStoplossHitCount: number;
  secondStoplossHitPct: number;
}

export interface TimingStats {
  count: number;
  minDays: number | null;
  maxDays: number | null;
  avgDays: number | null;
  minMonths: number | null;
  maxMonths: number | null;
  avgMonths: number | null;
}

export interface CaseDashboardStats {
  firstHitCount: number;
  firstHitPct: number;
  followUpCount: number;
  followUpPct: number;
  daysToFirstTarget: TimingStats;
  daysToFirstStoploss: TimingStats;
}

export interface DashboardTreeNode {
  id: string;
  label: string;
  count: number;
  pct: number;
  pctOfParent: number | null;
  isLeaf: boolean;
  children?: DashboardTreeNode[];
  toFirstTarget: TimingStats;
  toFirstStoploss: TimingStats;
  afterPriorHit: TimingStats | null;
}

export interface DashboardAnalytics {
  totalStocks: number;
  actionableStocks: number;
  neverHitStoploss: { count: number; pct: number };
  overall: {
    daysToFirstTarget: TimingStats;
    daysToFirstStoploss: TimingStats;
  };
  case1: CaseDashboardStats;
  case2: CaseDashboardStats;
}

export type PredictionConfidence = 'LOW' | 'MEDIUM' | 'HIGH';

export interface TradePrediction {
  symbol: string;
  minDate: string;
  buyDate: string | null;
  actualResult?: TradeResultType;
  targetProbability: number;
  predictedClass: 'TARGET' | 'STOPLOSS';
  confidence: PredictionConfidence;
  topReasons: string[];
  featureContributions: Record<string, number>;
  predictionMatch?: boolean;
  fundamentals?: FundamentalSnapshot | null;
}

export interface FundamentalSnapshot {
  quarter: string;
  quarterDateKey: string;
  netProfitCr: number;
  qoqChangePct: number | null;
  qoqPriorQuarter: string | null;
  yoyChangePct: number | null;
  yoyPriorQuarter: string | null;
  source: 'screener.in';
  view: 'consolidated' | 'standalone';
  asOfDate: string;
}

export interface ModelMetrics {
  trainSize: number;
  testSize: number;
  accuracy: number;
  precision: number;
  recall: number;
  auc: number;
}

export interface ModelInfo {
  version: string;
  trainedAt: string;
  featureNames: string[];
  metrics: ModelMetrics;
  trainingJobId: string | null;
}

export interface MLPredictionSummary {
  totalPredictions: number;
  highConfidence: number;
  predictedTargets: number;
  predictedStoplosses: number;
  accuracyOnClosed: number | null;
  modelMetrics: ModelMetrics;
}

export interface FinanceSummary {
  investmentPerTrade: number;
  totalInvested: number;
  totalExitValue: number;
  totalPnl: number;
  roiPercent: number;
  cagrPercent: number | null;
  periodStart: string | null;
  periodEnd: string | null;
  periodYears: number | null;
}

export interface JobProgress {
  total: number;
  completed: number;
  currentSymbol: string;
  percentComplete: number;
  startedAt: string;
  etaSeconds: number | null;
}

export interface BestWorstTrade {
  symbol: string;
  days: number;
  result: TradeResultType;
}

export interface DashboardSummary {
  totalSymbols: number;
  targetHits: number;
  stoplossHits: number;
  noBreakouts: number;
  openTrades: number;
  errors: number;
  winRate: number;
  averageHoldingDays: number;
  medianHoldingDays: number;
  bestTrade: BestWorstTrade | null;
  worstTrade: BestWorstTrade | null;
  stoplossHitTillDateCount: number;
  stoplossHitTillDatePct: number;
  scenario2: Scenario2Summary | null;
  analytics: DashboardAnalytics | null;
  mindmapTree: DashboardTreeNode | null;
  finance: FinanceSummary | null;
}

export interface JobState {
  jobId: string;
  uploadId: string;
  status: JobStatus;
  progress: JobProgress;
  config: BacktestConfig;
  upload: ParsedUpload;
  results: TradeResult[];
  summary: DashboardSummary | null;
  benchmark: BenchmarkSeries | null;
  duplicateSymbolNotes: SymbolDuplicateNote[];
  errorMessage?: string;
}

export interface ApiError {
  code: string;
  message: string;
  fields?: Record<string, string>;
}

export interface ScannerSignal {
  symbol: string;
  company: string;
  signalDate: string;
  entryPrice: number;
  currentPrice: number;
  returnPct: number;
  return3mPct: number | null;
  return6mPct: number | null;
  return12mPct: number | null;
  maxGainPct: number | null;
  maxDrawdownPct: number | null;
}

export type ScannerPeriod = '6m' | '1y' | '3y' | '5y' | 'all';

export type ScannerUniverse =
  | 'nifty100'
  | 'nifty500'
  | 'all'
  | 'us100'
  | 'bitcoin20'
  | 'commodities'
  | 'custom';

export type ScannerSector =
  | 'all'
  | 'banking'
  | 'it'
  | 'pharma'
  | 'auto'
  | 'fmcg'
  | 'energy'
  | 'metal'
  | 'infra'
  | 'realty'
  | 'telecom'
  | 'chemicals';

export interface ScannerJobState {
  jobId: string;
  period: ScannerPeriod;
  universe: ScannerUniverse;
  sector: ScannerSector;
  customSymbols?: string[];
  status: JobStatus;
  progress: JobProgress;
  signals: ScannerSignal[];
  signalsFoundCount?: number;
  errorMessage?: string;
  startedAt: string;
  completedAt?: string;
}
