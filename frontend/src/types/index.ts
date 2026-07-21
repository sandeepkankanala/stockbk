export type SameDayHitMode = 'STOPLOSS_FIRST' | 'TARGET_FIRST';

export type TradeResultType = 'TARGET' | 'STOPLOSS' | 'NO_BREAKOUT' | 'OPEN' | 'ERROR';

export type JobStatus = 'queued' | 'running' | 'completed' | 'failed';

export interface InvalidRow {
  rowIndex: number;
  rawDate: string;
  symbol: string;
  reason: string;
}

export interface UploadResponse {
  uploadId: string;
  totalRows: number;
  validRows: number;
  invalidRows: InvalidRow[];
  duplicatesRemoved: number;
  preview: { date: string; symbol: string }[];
}

export interface BacktestConfig {
  targetPercent: number;
  stoplossPercent: number;
  sameDayHitMode: SameDayHitMode;
  investmentAmount: number;
  nearBuyPlusPct: number;
  nearBuyMinusPct: number;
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

export interface PullbackCycleEvent {
  cycleNumber: 1 | 2;
  targetDate: string;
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
  signalMonthLowPrice?: number | null;
  signalMonthLowDate?: string | null;
  hitSignalMonthLow?: boolean | null;
  hitSignalMonthLowDate?: string | null;
  hitSignalMonthLowAfterPullback?: boolean | null;
  hitSignalMonthLowAfterPullbackDate?: string | null;
  pullbackCycleCount?: number | null;
  maxFallFromMonthlyEma50BeforeFirstHit?: number | null;
  maxFallFromMidpointBeforeFirstHit?: number | null;
  midpointPrice?: number | null;
  pctFromMidpoint?: number | null;
  /** On SL hit date: Nifty 50 close above daily 50 EMA? */
  niftyAboveEma50OnSlHit?: boolean | null;
  /** On SL hit date: Nifty 50 close above daily 200 EMA? */
  niftyAboveEma200OnSlHit?: boolean | null;
  /** Signal-month candle: (high − low) / low × 100. */
  signalMonthLowToHighPct?: number | null;
  /** Signal-month candle: (close − open) / open × 100. */
  signalMonthOpenToClosePct?: number | null;
  pullbackCycles?: PullbackCycleEvent[] | null;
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

export interface MlAnalyzeResponse {
  jobId: string;
  model: ModelInfo;
  predictions: TradePrediction[];
  summary: MLPredictionSummary;
  results: TradeResult[];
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

export interface StatusResponse {
  jobId: string;
  status: JobStatus;
  progress: JobProgress;
  errorMessage?: string;
}

export interface ResultsResponse {
  jobId: string;
  status: JobStatus;
  results: TradeResult[];
  summary: DashboardSummary | null;
  config: BacktestConfig | null;
  benchmark: BenchmarkSeries | null;
  duplicateSymbolNotes: SymbolDuplicateNote[];
  invalidRows: InvalidRow[];
  errorMessage?: string;
}

export interface BacktestStartResponse {
  jobId: string;
  status: JobStatus;
  symbolCount: number;
}

export interface BacktestRequest extends BacktestConfig {
  uploadId: string;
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

export interface ScannerStartResponse {
  jobId: string;
  status: JobStatus;
  period: ScannerPeriod;
  universe: ScannerUniverse;
  sector: ScannerSector;
  progress: JobProgress;
}

export interface ScannerSymbolOption {
  symbol: string;
  company: string;
}

export interface ScannerStatusResponse {
  jobId: string;
  status: JobStatus;
  period: ScannerPeriod;
  universe: ScannerUniverse;
  sector: ScannerSector;
  progress: JobProgress;
  signalCount: number;
  signalsFoundCount?: number;
  signals?: ScannerSignal[];
  errorMessage?: string;
}

export interface ScannerResultsResponse {
  jobId: string;
  status: JobStatus;
  period: ScannerPeriod;
  universe: ScannerUniverse;
  sector: ScannerSector;
  signals: ScannerSignal[];
  errorMessage?: string;
}

export interface ScannerOptionsResponse {
  universes: Array<{ id: ScannerUniverse; label: string; estimatedCount: number }>;
  sectors: Array<{ id: ScannerSector; label: string }>;
}

export interface ScannerRunRequest {
  period: ScannerPeriod;
  universe: ScannerUniverse;
  sector: ScannerSector;
  symbols?: string[];
}

export interface ScannerSymbolSearchResponse {
  results: ScannerSymbolOption[];
}

export interface ScannerSymbolInvalidRow {
  rowIndex: number;
  rawSymbol: string;
  reason: string;
}

export interface ScannerSymbolUploadResponse {
  symbols: ScannerSymbolOption[];
  symbolCount: number;
  invalidRows: ScannerSymbolInvalidRow[];
  duplicatesRemoved: number;
}

export type PositionStrategyId = 'COMPLETE_EXIT' | 'PARTIAL_PROFIT_BOOKING';
export type ProfitBookingMethod = 'RECOVER_INVESTMENT' | 'SELL_PERCENT';

export interface PositionManagementInputs {
  investmentPerTrade: number;
  targetPercent: number;
  stoplossPercent: number;
  sameDayHitMode: SameDayHitMode;
  profitBookingMethod: ProfitBookingMethod;
  sellPercent: number;
}

export interface PositionTradeLog {
  positionId: string;
  tradeId: string;
  symbol: string;
  buyDate: string;
  buyPrice: number;
  exitDate: string | null;
  exitPrice: number | null;
  shares: number;
  sharesSold: number;
  remainingShares: number;
  investment: number;
  exitValue: number | null;
  saleValue: number;
  remainingInvestment: number;
  realizedProfit: number;
  pnl: number | null;
  returnPercent: number | null;
  exitReason: string;
  exitType: string;
  status: 'OPEN' | 'CLOSED';
}

export interface PositionPortfolioMetrics {
  totalInvested: number;
  totalExitValue: number;
  currentValueOpenPositions: number;
  netProfit: number;
  totalReturnPct: number;
  xirrPercent: number | null;
  winRate: number;
  averageWin: number;
  averageLoss: number;
  maxDrawdownPct: number;
  activePositions: number;
  completedTrades: number;
  realizedProfit: number;
  unrealizedProfit: number;
  portfolioValue: number;
  remainingShares: number;
  cashAvailable: number;
}

export interface PositionStrategyResult {
  strategyId: PositionStrategyId;
  config: PositionManagementInputs;
  trades: PositionTradeLog[];
  metrics: PositionPortfolioMetrics;
}

export type PositionLookbackPeriod = '1y' | '3y' | '5y' | 'all';

export interface PositionSimulationRequest {
  backtestJobId: string;
  strategyId: PositionStrategyId;
  investmentPerTrade: number;
  targetPercent: number;
  stoplossPercent: number;
  sameDayHitMode?: SameDayHitMode;
  profitBookingMethod?: ProfitBookingMethod;
  sellPercent?: number;
  lookbackPeriod?: PositionLookbackPeriod;
}

export type WeeklyTradeResultType = 'TARGET' | 'STOPLOSS' | 'NO_BREAKOUT' | 'OPEN' | 'ERROR';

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

export interface WeeklyBacktestStartResponse {
  jobId: string;
  status: JobStatus;
  validRows: number;
  invalidRows: number;
  duplicatesRemoved: number;
  config: { targetPercent: number; stoplossPercent: number };
  progress: {
    total: number;
    completed: number;
    currentSymbol: string;
    percentComplete: number;
  };
}

export interface WeeklyBacktestStatusResponse {
  jobId: string;
  status: JobStatus;
  config: { targetPercent: number; stoplossPercent: number };
  progress: {
    total: number;
    completed: number;
    currentSymbol: string;
    percentComplete: number;
  };
  results: WeeklyTradeResult[];
  summary: WeeklyBacktestSummary | null;
  errorMessage: string | null;
}

export type MarketRegime = 'BULL' | 'BEAR' | 'SIDEWAYS' | 'RECOVERY';

export type EmaTrend = 'RISING' | 'FALLING' | 'FLAT';

export interface NiftyMarketStatus {
  currentRegime: MarketRegime;
  currentPrice: number;
  ema200: number;
  aboveEma200: boolean;
  emaTrend: EmaTrend;
  regimeSince: string;
  daysInRegime: number;
  suggestedAllocationPct: number;
  asOfDate: string;
}

export interface RegimeThresholds {
  emaPeriod: number;
  slopeLookback: number;
  slopeBullMin: number;
  slopeBearMax: number;
  nearEmaPct: number;
  atrPeriod: number;
  atrSidewaysMaxPct: number;
  swingLookback: number;
  recoveryMaxDays: number;
}

export interface RegimeDay {
  date: string;
  close: number;
  ema200: number | null;
  emaSlope: number | null;
  atrPct: number | null;
  regime: MarketRegime;
}

export interface TaggedTrade {
  tradeId: string;
  symbol: string;
  minDate: string;
  buyDate: string;
  marketRegime: MarketRegime;
  result: string;
  returnPercent: number | null;
  days: number | null;
  isPullback: boolean;
}

export interface StrategyRegimeStats {
  trades: number;
  wins: number;
  losses: number;
  open: number;
  winRatePct: number;
  lossRatePct: number;
  avgGainPct: number;
  avgLossPct: number;
  avgHoldingDays: number;
  avgReturnPct: number;
  medianReturnPct: number;
  profitFactor: number | null;
  expectancyPct: number;
  maxDrawdownPct: number;
  largestWinnerPct: number;
  largestLoserPct: number;
  avgDaysToTarget: number | null;
  avgDaysToStopLoss: number | null;
  avgCashUtilizationPct: number;
}

export interface PortfolioRegimeStats {
  avgActivePositions: number;
  maxActivePositions: number;
  avgCashUtilizationPct: number;
  avgCashRemainingPct: number;
  portfolioCagrPct: number | null;
  portfolioReturnPct: number;
  maxPortfolioDrawdownPct: number;
  recoveryDays: number | null;
  maxConsecutiveWinners: number;
  maxConsecutiveLosers: number;
  longestCapitalLockDays: number;
  avgCapitalLockDays: number;
  portfolioVolatilityPct: number;
  sharpeRatio: number | null;
  sortinoRatio: number | null;
  marRatio: number | null;
}

export interface MonthlyRegimeStats {
  month: string;
  sortKey: string;
  regime: MarketRegime;
  trades: number;
  exits: number;
  pullbacks: number;
  newSignals: number;
  avgPortfolioSize: number;
  avgInvestedCapital: number;
  avgIdleCash: number;
}

export interface StrategyComparisonRow {
  regime: MarketRegime;
  primary: StrategyRegimeStats;
  pullback: StrategyRegimeStats;
  betterStrategy: 'PRIMARY' | 'PULLBACK' | 'TIE';
  highlight: string;
}

export interface RegimeInsight {
  text: string;
  type: 'strength' | 'weakness' | 'neutral';
}

export interface RegimeAnalysisResponse {
  thresholds: RegimeThresholds;
  regimeTimeline: RegimeDay[];
  taggedTrades: TaggedTrade[];
  strategyByRegime: Record<MarketRegime, StrategyRegimeStats>;
  portfolioByRegime: Record<MarketRegime, PortfolioRegimeStats>;
  monthlyStats: MonthlyRegimeStats[];
  strategyComparison: StrategyComparisonRow[];
  insights: RegimeInsight[];
  chartData: {
    equityByRegime: Record<MarketRegime, Array<{ date: string; value: number }>>;
    portfolioVsNifty: Array<{ date: string; portfolioPct: number; niftyPct: number }>;
    drawdownCurve: Array<{ date: string; drawdownPct: number }>;
    monthlyHeatmap: Array<{ month: string; regime: MarketRegime; returnPct: number }>;
    cashUtilization: Array<{ date: string; utilizationPct: number }>;
    activePositions: Array<{ date: string; count: number }>;
    winRateByRegime: Array<{ regime: MarketRegime; winRatePct: number }>;
    profitFactorByRegime: Array<{ regime: MarketRegime; profitFactor: number }>;
    holdingPeriodDistribution: Array<{ bucket: string; count: number }>;
  };
  summary: {
    totalTrades: number;
    regimeCounts: Record<MarketRegime, number>;
    dateRange: { from: string; to: string };
  };
}

export interface PatternNamedHit {
  name: string;
  confidence: number;
  description: string;
}

export interface PatternSamplePublic {
  id: string;
  label: string;
  symbol: string | null;
  source: 'image' | 'symbol';
  filename?: string;
  previewDataUrl?: string | null;
  primaryName: string | null;
  namedHits: PatternNamedHit[];
  hasPriceSeries: boolean;
  hasVisual: boolean;
}

export interface PatternClusterPublic {
  id: string;
  name: string;
  description: string;
  memberCount: number;
  namedVotes: Record<string, number>;
  members?: Array<{
    id: string;
    label: string;
    symbol: string | null;
    primaryName: string | null;
  }>;
  exemplar?: {
    id: string;
    label: string;
    previewDataUrl?: string | null;
    primaryName: string | null;
  } | null;
}

export interface PatternMatchScore {
  clusterId: string;
  patternName: string;
  confidence: number;
  dtwScore: number;
  visualScore: number | null;
  matchedExemplarLabel: string;
}

export interface PatternTrainResponse {
  success: boolean;
  sessionId: string;
  sampleCount: number;
  clusterCount: number;
  samples: PatternSamplePublic[];
  clusters: PatternClusterPublic[];
}

export interface PatternClassifyResult {
  label: string;
  symbol: string | null;
  primaryName: string | null;
  namedHits: PatternNamedHit[];
  previewDataUrl?: string | null;
  topMatches: PatternMatchScore[];
  bestMatch: PatternMatchScore | null;
}

export interface PatternClassifyResponse {
  success: boolean;
  sessionId: string;
  results: PatternClassifyResult[];
}
