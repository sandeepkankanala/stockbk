import type {
  PositionManagementConfig,
  PositionSignal,
  PositionStrategyResult,
  PositionTradeLog,
} from '../types.js';
import { findPathHits, markToMarketPrice } from '../pathEvaluator.js';
import { computePortfolioMetrics } from '../metrics.js';
import { roundPrice } from '../../backtest/priceUtils.js';

export const COMPLETE_EXIT_STRATEGY_ID = 'COMPLETE_EXIT' as const;

function positionId(signal: PositionSignal): string {
  return `${signal.symbol}:${signal.minDate}`;
}

function buildOpenLog(
  signal: PositionSignal,
  config: PositionManagementConfig,
  shares: number,
  mtmPrice: number
): PositionTradeLog {
  const investment = config.investmentPerTrade;
  const currentValue = roundPrice(shares * mtmPrice, 2);
  const unrealized = roundPrice(currentValue - investment, 2);

  return {
    positionId: positionId(signal),
    tradeId: `${positionId(signal)}:0`,
    symbol: signal.symbol,
    buyDate: signal.buyDate,
    buyPrice: signal.buyPrice,
    exitDate: null,
    exitPrice: mtmPrice,
    shares,
    sharesSold: 0,
    remainingShares: shares,
    investment,
    exitValue: currentValue,
    saleValue: 0,
    remainingInvestment: investment,
    realizedProfit: 0,
    pnl: unrealized,
    returnPercent: investment > 0 ? roundPrice((unrealized / investment) * 100, 2) : null,
    exitReason: 'OPEN',
    exitType: 'OPEN',
    status: 'OPEN',
  };
}

function buildClosedLog(
  signal: PositionSignal,
  config: PositionManagementConfig,
  shares: number,
  exitDate: string,
  exitPrice: number,
  exitReason: 'TARGET' | 'STOPLOSS'
): PositionTradeLog {
  const investment = config.investmentPerTrade;
  const saleValue = roundPrice(shares * exitPrice, 2);
  const pnl = roundPrice(saleValue - investment, 2);

  return {
    positionId: positionId(signal),
    tradeId: `${positionId(signal)}:0`,
    symbol: signal.symbol,
    buyDate: signal.buyDate,
    buyPrice: signal.buyPrice,
    exitDate,
    exitPrice,
    shares,
    sharesSold: shares,
    remainingShares: 0,
    investment,
    exitValue: saleValue,
    saleValue,
    remainingInvestment: 0,
    realizedProfit: pnl,
    pnl,
    returnPercent: investment > 0 ? roundPrice((pnl / investment) * 100, 2) : null,
    exitReason,
    exitType: 'FULL_EXIT',
    status: 'CLOSED',
  };
}

export function runCompleteExitStrategy(
  signals: PositionSignal[],
  config: PositionManagementConfig
): PositionStrategyResult {
  const trades: PositionTradeLog[] = [];

  for (const signal of signals) {
    const shares = roundPrice(config.investmentPerTrade / signal.buyPrice, 6);
    const hits = findPathHits(
      signal.buyDate,
      signal.buyPrice,
      signal.pricePath,
      config.targetPercent,
      config.stoplossPercent,
      config.sameDayHitMode
    );

    if (hits.length === 0) {
      const mtm = markToMarketPrice(signal.buyPrice, signal.pricePath, signal.latestClosePrice);
      trades.push(buildOpenLog(signal, config, shares, mtm));
      continue;
    }

    const hit = hits[0];
    trades.push(
      buildClosedLog(signal, config, shares, hit.date, hit.price, hit.type)
    );
  }

  return {
    strategyId: COMPLETE_EXIT_STRATEGY_ID,
    config,
    trades,
    metrics: computePortfolioMetrics(trades, config.investmentPerTrade),
  };
}
