import type { PricePathPoint, SameDayHitMode, TradeResult } from '../types/index.js';
import type { PositionLookbackPeriod } from './lookback.js';

export type PositionStrategyId = 'COMPLETE_EXIT' | 'PARTIAL_PROFIT_BOOKING';

export type ProfitBookingMethod = 'RECOVER_INVESTMENT' | 'SELL_PERCENT';

export type PositionExitReason =
  | 'TARGET'
  | 'STOPLOSS'
  | 'OPEN'
  | 'PARTIAL_TARGET'
  | 'FINAL_STOP_LOSS';

export interface PositionManagementConfig {
  investmentPerTrade: number;
  targetPercent: number;
  stoplossPercent: number;
  sameDayHitMode: SameDayHitMode;
}

export interface PartialProfitConfig extends PositionManagementConfig {
  profitBookingMethod: ProfitBookingMethod;
  /** 0–100, used when profitBookingMethod is SELL_PERCENT */
  sellPercent: number;
}

export interface PositionSignal {
  symbol: string;
  minDate: string;
  buyDate: string;
  buyPrice: number;
  pricePath: PricePathPoint[] | null;
  latestClosePrice: number | null;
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
  exitReason: PositionExitReason;
  exitType: 'PARTIAL_TARGET' | 'FINAL_STOP_LOSS' | 'FULL_EXIT' | 'OPEN';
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
  config: PositionManagementConfig | PartialProfitConfig;
  trades: PositionTradeLog[];
  metrics: PositionPortfolioMetrics;
}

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

export function extractPositionSignals(results: TradeResult[]): PositionSignal[] {
  return results
    .filter(
      (r) =>
        r.buyDate != null &&
        r.buyPrice != null &&
        r.buyPrice > 0 &&
        r.status === 'SUCCESS' &&
        r.result !== 'NO_BREAKOUT' &&
        r.result !== 'ERROR'
    )
    .map((r) => ({
      symbol: r.symbol,
      minDate: r.minDate,
      buyDate: r.buyDate!,
      buyPrice: r.buyPrice!,
      pricePath: r.pricePath,
      latestClosePrice: r.latestClosePrice,
    }));
}
