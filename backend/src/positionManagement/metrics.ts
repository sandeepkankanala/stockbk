import { roundPrice } from '../backtest/priceUtils.js';
import type { CashFlow } from './xirr.js';
import { computeXirrPercent } from './xirr.js';
import type { PositionPortfolioMetrics, PositionTradeLog } from './types.js';

interface Snapshot {
  date: string;
  value: number;
}

function buildEquitySnapshots(
  trades: PositionTradeLog[],
  investmentPerTrade: number
): Snapshot[] {
  const events = new Map<string, number>();
  const invested = new Set<string>();

  for (const t of trades) {
    if (!invested.has(t.positionId)) {
      invested.add(t.positionId);
      events.set(t.buyDate, (events.get(t.buyDate) ?? 0) - investmentPerTrade);
    }
    if (t.exitDate && t.saleValue > 0) {
      events.set(t.exitDate, (events.get(t.exitDate) ?? 0) + t.saleValue);
    }
  }

  const dates = [...events.keys()].sort();
  let cumulative = 0;
  const snapshots: Snapshot[] = [];

  for (const date of dates) {
    cumulative += events.get(date) ?? 0;
    snapshots.push({ date, value: cumulative });
  }

  return snapshots;
}

function computeMaxDrawdownPct(snapshots: Snapshot[]): number {
  if (snapshots.length === 0) return 0;
  let peak = snapshots[0].value;
  let maxDd = 0;

  for (const snap of snapshots) {
    if (snap.value > peak) peak = snap.value;
    if (peak > 0) {
      const dd = ((peak - snap.value) / peak) * 100;
      if (dd > maxDd) maxDd = dd;
    }
  }

  return roundPrice(maxDd, 2);
}

export function computePortfolioMetrics(
  trades: PositionTradeLog[],
  investmentPerTrade: number
): PositionPortfolioMetrics {
  const positionIds = new Set(trades.map((t) => t.positionId));
  const totalInvested = roundPrice(positionIds.size * investmentPerTrade, 2);

  const closed = trades.filter((t) => t.status === 'CLOSED' && t.exitDate != null);
  const openLogs = trades.filter((t) => t.status === 'OPEN');
  const openPositionIds = new Set(openLogs.map((t) => t.positionId));

  const cashAvailable = roundPrice(
    trades.reduce((sum, t) => sum + (t.saleValue > 0 ? t.saleValue : 0), 0),
    2
  );

  const currentValueOpenPositions = roundPrice(
    openLogs.reduce((sum, t) => sum + t.remainingShares * (t.exitPrice ?? t.buyPrice), 0),
    2
  );

  const totalExitValue = roundPrice(cashAvailable + currentValueOpenPositions, 2);
  const realizedProfit = roundPrice(trades.reduce((sum, t) => sum + t.realizedProfit, 0), 2);
  const unrealizedProfit = roundPrice(
    openLogs.reduce(
      (sum, t) =>
        sum + t.remainingShares * (t.exitPrice ?? t.buyPrice) - t.remainingInvestment,
      0
    ),
    2
  );

  const netProfit = roundPrice(realizedProfit + unrealizedProfit, 2);
  const totalReturnPct =
    totalInvested > 0 ? roundPrice((netProfit / totalInvested) * 100, 2) : 0;

  const portfolioValue = roundPrice(cashAvailable + currentValueOpenPositions, 2);
  const remainingShares = roundPrice(
    openLogs.reduce((sum, t) => sum + t.remainingShares, 0),
    4
  );

  const closedPnls = closed.map((t) => t.pnl ?? 0);
  const wins = closedPnls.filter((p) => p > 0);
  const losses = closedPnls.filter((p) => p < 0);

  const winRate =
    closed.length > 0 ? roundPrice((wins.length / closed.length) * 100, 2) : 0;
  const averageWin =
    wins.length > 0 ? roundPrice(wins.reduce((s, v) => s + v, 0) / wins.length, 2) : 0;
  const averageLoss =
    losses.length > 0 ? roundPrice(losses.reduce((s, v) => s + v, 0) / losses.length, 2) : 0;

  const cashFlows: CashFlow[] = [];
  const investedPositions = new Set<string>();
  for (const t of trades) {
    if (!investedPositions.has(t.positionId)) {
      investedPositions.add(t.positionId);
      cashFlows.push({ date: t.buyDate, amount: -investmentPerTrade });
    }
    if (t.exitDate && t.saleValue > 0) {
      cashFlows.push({ date: t.exitDate, amount: t.saleValue });
    }
  }

  const xirrPercent = computeXirrPercent(cashFlows);
  const maxDrawdownPct = computeMaxDrawdownPct(
    buildEquitySnapshots(trades, investmentPerTrade)
  );

  return {
    totalInvested,
    totalExitValue,
    currentValueOpenPositions,
    netProfit,
    totalReturnPct,
    xirrPercent,
    winRate,
    averageWin,
    averageLoss,
    maxDrawdownPct,
    activePositions: openPositionIds.size,
    completedTrades: closed.filter(
      (t) => t.exitType === 'FULL_EXIT' || t.exitType === 'FINAL_STOP_LOSS'
    ).length,
    realizedProfit,
    unrealizedProfit,
    portfolioValue,
    remainingShares,
    cashAvailable,
  };
}
