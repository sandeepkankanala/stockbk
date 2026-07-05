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
