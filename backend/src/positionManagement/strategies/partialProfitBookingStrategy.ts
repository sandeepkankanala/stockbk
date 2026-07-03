import type {
  PartialProfitConfig,
  PositionSignal,
  PositionStrategyResult,
  PositionTradeLog,
} from '../types.js';
import {
  findPathHits,
  findStopAfterDate,
  levelPrices,
  markToMarketPrice,
} from '../pathEvaluator.js';
import { computePortfolioMetrics } from '../metrics.js';
import { roundPrice } from '../../backtest/priceUtils.js';

export const PARTIAL_PROFIT_STRATEGY_ID = 'PARTIAL_PROFIT_BOOKING' as const;

function positionId(signal: PositionSignal): string {
  return `${signal.symbol}:${signal.minDate}`;
}

function sharesToSellOnTarget(
  totalShares: number,
  targetPrice: number,
  investment: number,
  config: PartialProfitConfig
): number {
  if (config.profitBookingMethod === 'RECOVER_INVESTMENT') {
    const needed = investment / targetPrice;
    return roundPrice(Math.min(totalShares, needed), 6);
  }
  const pct = Math.min(100, Math.max(0, config.sellPercent));
  return roundPrice((totalShares * pct) / 100, 6);
}

export function runPartialProfitBookingStrategy(
  signals: PositionSignal[],
  config: PartialProfitConfig
): PositionStrategyResult {
  const trades: PositionTradeLog[] = [];

  for (const signal of signals) {
    const positionKey = positionId(signal);
    const totalShares = roundPrice(config.investmentPerTrade / signal.buyPrice, 6);
    const investment = config.investmentPerTrade;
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
      const currentValue = roundPrice(totalShares * mtm, 2);
      trades.push({
        positionId: positionKey,
        tradeId: `${positionKey}:0`,
        symbol: signal.symbol,
        buyDate: signal.buyDate,
        buyPrice: signal.buyPrice,
        exitDate: null,
        exitPrice: mtm,
        shares: totalShares,
        sharesSold: 0,
        remainingShares: totalShares,
        investment,
        exitValue: currentValue,
        saleValue: 0,
        remainingInvestment: investment,
        realizedProfit: 0,
        pnl: roundPrice(currentValue - investment, 2),
        returnPercent:
          investment > 0 ? roundPrice(((currentValue - investment) / investment) * 100, 2) : null,
        exitReason: 'OPEN',
        exitType: 'OPEN',
        status: 'OPEN',
      });
      continue;
    }

    const firstHit = hits[0];

    if (firstHit.type === 'STOPLOSS') {
      const saleValue = roundPrice(totalShares * firstHit.price, 2);
      const pnl = roundPrice(saleValue - investment, 2);
      trades.push({
        positionId: positionKey,
        tradeId: `${positionKey}:0`,
        symbol: signal.symbol,
        buyDate: signal.buyDate,
        buyPrice: signal.buyPrice,
        exitDate: firstHit.date,
        exitPrice: firstHit.price,
        shares: totalShares,
        sharesSold: totalShares,
        remainingShares: 0,
        investment,
        exitValue: saleValue,
        saleValue,
        remainingInvestment: 0,
        realizedProfit: pnl,
        pnl,
        returnPercent: investment > 0 ? roundPrice((pnl / investment) * 100, 2) : null,
        exitReason: 'FINAL_STOP_LOSS',
        exitType: 'FINAL_STOP_LOSS',
        status: 'CLOSED',
      });
      continue;
    }

    const { targetPrice } = levelPrices(
      signal.buyPrice,
      config.targetPercent,
      config.stoplossPercent
    );
    const soldShares = sharesToSellOnTarget(totalShares, targetPrice, investment, config);
    const remainingShares = roundPrice(totalShares - soldShares, 6);
    const partialSale = roundPrice(soldShares * targetPrice, 2);
    const costBasisSold = roundPrice((soldShares / totalShares) * investment, 2);
    const partialPnl = roundPrice(partialSale - costBasisSold, 2);
    const remainingInvestment = roundPrice(investment - costBasisSold, 2);

    trades.push({
      positionId: positionKey,
      tradeId: `${positionKey}:1`,
      symbol: signal.symbol,
      buyDate: signal.buyDate,
      buyPrice: signal.buyPrice,
      exitDate: firstHit.date,
      exitPrice: targetPrice,
      shares: totalShares,
      sharesSold: soldShares,
      remainingShares,
      investment,
      exitValue: partialSale,
      saleValue: partialSale,
      remainingInvestment,
      realizedProfit: partialPnl,
      pnl: partialPnl,
      returnPercent:
        costBasisSold > 0 ? roundPrice((partialPnl / costBasisSold) * 100, 2) : null,
      exitReason: 'PARTIAL_TARGET',
      exitType: 'PARTIAL_TARGET',
      status: remainingShares > 0 ? 'OPEN' : 'CLOSED',
    });

    if (remainingShares <= 0) continue;

    const stopHit = findStopAfterDate(
      firstHit.date,
      signal.buyPrice,
      signal.pricePath,
      config.stoplossPercent
    );

    if (stopHit) {
      const finalSale = roundPrice(remainingShares * stopHit.price, 2);
      const finalPnl = roundPrice(finalSale - remainingInvestment, 2);
      trades.push({
        positionId: positionKey,
        tradeId: `${positionKey}:2`,
        symbol: signal.symbol,
        buyDate: signal.buyDate,
        buyPrice: signal.buyPrice,
        exitDate: stopHit.date,
        exitPrice: stopHit.price,
        shares: remainingShares,
        sharesSold: remainingShares,
        remainingShares: 0,
        investment: remainingInvestment,
        exitValue: finalSale,
        saleValue: finalSale,
        remainingInvestment: 0,
        realizedProfit: finalPnl,
        pnl: finalPnl,
        returnPercent:
          remainingInvestment > 0 ? roundPrice((finalPnl / remainingInvestment) * 100, 2) : null,
        exitReason: 'FINAL_STOP_LOSS',
        exitType: 'FINAL_STOP_LOSS',
        status: 'CLOSED',
      });
      continue;
    }

    const mtm = markToMarketPrice(signal.buyPrice, signal.pricePath, signal.latestClosePrice);
    const openValue = roundPrice(remainingShares * mtm, 2);
    trades.push({
      positionId: positionKey,
      tradeId: `${positionKey}:open`,
      symbol: signal.symbol,
      buyDate: signal.buyDate,
      buyPrice: signal.buyPrice,
      exitDate: null,
      exitPrice: mtm,
      shares: remainingShares,
      sharesSold: 0,
      remainingShares,
      investment: remainingInvestment,
      exitValue: openValue,
      saleValue: 0,
      remainingInvestment,
      realizedProfit: 0,
      pnl: roundPrice(openValue - remainingInvestment, 2),
      returnPercent:
        remainingInvestment > 0
          ? roundPrice(((openValue - remainingInvestment) / remainingInvestment) * 100, 2)
          : null,
      exitReason: 'OPEN',
      exitType: 'OPEN',
      status: 'OPEN',
    });
  }

  return {
    strategyId: PARTIAL_PROFIT_STRATEGY_ID,
    config,
    trades,
    metrics: computePortfolioMetrics(trades, config.investmentPerTrade),
  };
}
