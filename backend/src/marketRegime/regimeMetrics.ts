import type { TradeResult } from '../types/index.js';
import type {
  MarketRegime,
  MonthlyRegimeStats,
  PortfolioRegimeStats,
  RegimeDay,
  RegimeInsight,
  StrategyComparisonRow,
  StrategyRegimeStats,
  TaggedTrade,
} from './types.js';

const REGIMES: MarketRegime[] = ['BULL', 'BEAR', 'SIDEWAYS', 'RECOVERY'];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function pct(count: number, total: number): number {
  return total === 0 ? 0 : round2((count / total) * 100);
}

function emptyStrategyStats(): StrategyRegimeStats {
  return {
    trades: 0,
    wins: 0,
    losses: 0,
    open: 0,
    winRatePct: 0,
    lossRatePct: 0,
    avgGainPct: 0,
    avgLossPct: 0,
    avgHoldingDays: 0,
    avgReturnPct: 0,
    medianReturnPct: 0,
    profitFactor: null,
    expectancyPct: 0,
    maxDrawdownPct: 0,
    largestWinnerPct: 0,
    largestLoserPct: 0,
    avgDaysToTarget: null,
    avgDaysToStopLoss: null,
    avgCashUtilizationPct: 0,
  };
}

function emptyPortfolioStats(): PortfolioRegimeStats {
  return {
    avgActivePositions: 0,
    maxActivePositions: 0,
    avgCashUtilizationPct: 0,
    avgCashRemainingPct: 100,
    portfolioCagrPct: null,
    portfolioReturnPct: 0,
    maxPortfolioDrawdownPct: 0,
    recoveryDays: null,
    maxConsecutiveWinners: 0,
    maxConsecutiveLosers: 0,
    longestCapitalLockDays: 0,
    avgCapitalLockDays: 0,
    portfolioVolatilityPct: 0,
    sharpeRatio: null,
    sortinoRatio: null,
    marRatio: null,
  };
}

export function isPrimaryTrade(t: TradeResult): boolean {
  return Boolean(
    t.buyDate && t.buyPrice != null && t.status === 'SUCCESS' && t.result !== 'NO_BREAKOUT' && t.result !== 'ERROR'
  );
}

export function isPullbackTrade(t: TradeResult): boolean {
  return Boolean(
    t.lowHitBuyAfterFtt === true &&
      t.lowHitBuyAfterFttDate &&
      t.buyDate &&
      t.targetHitDate &&
      t.firstHit === 'TARGET' &&
      t.status === 'SUCCESS' &&
      t.lowHitBuyAfterFttDate > t.targetHitDate
  );
}

function tradeReturnPct(t: TradeResult, pullback: boolean): number | null {
  if (pullback) {
    if (t.firstHitAfterPullback === 'TARGET') return t.targetHitDate ? null : null;
    const path = t.pricePath;
    if (!path?.length || !t.lowHitBuyAfterFttDate) return null;
    const after = path.filter((p) => p.date >= t.lowHitBuyAfterFttDate!);
    const last = after[after.length - 1];
    return last?.pct ?? null;
  }
  if (t.returnPercent != null) return t.returnPercent;
  if (t.result === 'TARGET') return null;
  if (t.result === 'STOPLOSS') return null;
  return t.pctFromBuyPrice;
}

function resolvedReturnPct(t: TradeResult, pullback: boolean, targetPct: number, stopPct: number): number | null {
  if (pullback) {
    if (t.firstHitAfterPullback === 'TARGET') return targetPct;
    if (t.firstHitAfterPullback === 'STOPLOSS') return -stopPct;
    const path = t.pricePath;
    if (!path?.length || !t.lowHitBuyAfterFttDate) return null;
    const after = path.filter((p) => p.date >= t.lowHitBuyAfterFttDate!);
    return after[after.length - 1]?.pct ?? null;
  }
  if (t.result === 'TARGET') return targetPct;
  if (t.result === 'STOPLOSS') return -stopPct;
  if (t.result === 'OPEN') return t.pctFromBuyPrice;
  return t.returnPercent ?? t.pctFromBuyPrice;
}

function isWin(t: TradeResult, pullback: boolean): boolean {
  if (pullback) return t.firstHitAfterPullback === 'TARGET';
  return t.result === 'TARGET' || t.firstHit === 'TARGET';
}

function isLoss(t: TradeResult, pullback: boolean): boolean {
  if (pullback) return t.firstHitAfterPullback === 'STOPLOSS';
  return t.result === 'STOPLOSS' || t.firstHit === 'STOPLOSS';
}

function isOpen(t: TradeResult, pullback: boolean): boolean {
  if (pullback) return !t.firstHitAfterPullback && isPullbackTrade(t);
  return t.result === 'OPEN';
}

export function buildStrategyRegimeStats(
  trades: TradeResult[],
  regime: MarketRegime,
  tagged: TaggedTrade[],
  pullback: boolean,
  targetPct: number,
  stopPct: number,
  investmentAmount: number
): StrategyRegimeStats {
  const keys = new Set(
    tagged
      .filter((t) => t.marketRegime === regime && t.isPullback === pullback)
      .map((t) => `${t.symbol}|${t.minDate}`)
  );
  const subset = trades.filter((t) => {
    if (!keys.has(`${t.symbol}|${t.minDate}`)) return false;
    return pullback ? isPullbackTrade(t) : isPrimaryTrade(t);
  });
  if (subset.length === 0) return emptyStrategyStats();

  const returns = subset
    .map((t) => resolvedReturnPct(t, pullback, targetPct, stopPct))
    .filter((r): r is number => r != null);
  const wins = subset.filter((t) => isWin(t, pullback));
  const losses = subset.filter((t) => isLoss(t, pullback));
  const open = subset.filter((t) => isOpen(t, pullback));

  const gainPcts = returns.filter((r) => r > 0);
  const lossPcts = returns.filter((r) => r < 0);
  const grossProfit = gainPcts.reduce((s, v) => s + v, 0);
  const grossLoss = Math.abs(lossPcts.reduce((s, v) => s + v, 0));

  const daysList = subset
    .map((t) => (pullback ? t.firstHitAfterPullbackDays : t.days))
    .filter((d): d is number => d != null);

  const targetDays = subset
    .filter((t) => isWin(t, pullback))
    .map((t) => (pullback ? t.firstHitAfterPullbackDays : t.targetHitDays))
    .filter((d): d is number => d != null);
  const slDays = subset
    .filter((t) => isLoss(t, pullback))
    .map((t) => (pullback ? t.firstHitAfterPullbackDays : t.stoplossHitDays))
    .filter((d): d is number => d != null);

  const winRate = pct(wins.length, subset.length);
  const lossRate = pct(losses.length, subset.length);
  const avgReturn = returns.length ? round2(returns.reduce((s, v) => s + v, 0) / returns.length) : 0;
  const expectancy =
    returns.length > 0
      ? round2((winRate / 100) * (gainPcts.length ? grossProfit / gainPcts.length : 0) +
          (lossRate / 100) * (lossPcts.length ? grossLoss / lossPcts.length : 0) * -1)
      : 0;

  let peak = 0;
  let cum = 0;
  let maxDd = 0;
  for (const r of returns) {
    cum += r;
    if (cum > peak) peak = cum;
    if (peak > 0) maxDd = Math.max(maxDd, peak - cum);
  }

  const invested = subset.length * investmentAmount;
  const utilization = invested > 0 ? round2((subset.filter((t) => !isOpen(t, pullback)).length / subset.length) * 100) : 0;

  return {
    trades: subset.length,
    wins: wins.length,
    losses: losses.length,
    open: open.length,
    winRatePct: winRate,
    lossRatePct: lossRate,
    avgGainPct: gainPcts.length ? round2(grossProfit / gainPcts.length) : 0,
    avgLossPct: lossPcts.length ? round2(grossLoss / lossPcts.length) : 0,
    avgHoldingDays: daysList.length ? round2(daysList.reduce((s, v) => s + v, 0) / daysList.length) : 0,
    avgReturnPct: avgReturn,
    medianReturnPct: round2(median(returns)),
    profitFactor: grossLoss > 0 ? round2(grossProfit / grossLoss) : grossProfit > 0 ? null : null,
    expectancyPct: expectancy,
    maxDrawdownPct: round2(maxDd),
    largestWinnerPct: gainPcts.length ? round2(Math.max(...gainPcts)) : 0,
    largestLoserPct: lossPcts.length ? round2(Math.min(...lossPcts)) : 0,
    avgDaysToTarget: targetDays.length ? round2(targetDays.reduce((s, v) => s + v, 0) / targetDays.length) : null,
    avgDaysToStopLoss: slDays.length ? round2(slDays.reduce((s, v) => s + v, 0) / slDays.length) : null,
    avgCashUtilizationPct: utilization,
  };
}

export function buildPortfolioRegimeStats(
  trades: TradeResult[],
  regime: MarketRegime,
  tagged: TaggedTrade[],
  investmentAmount: number,
  regimeDays: RegimeDay[]
): PortfolioRegimeStats {
  const regimeDates = new Set(regimeDays.filter((d) => d.regime === regime).map((d) => d.date));
  const primaryTagged = tagged.filter((t) => t.marketRegime === regime && !t.isPullback);
  if (primaryTagged.length === 0) return emptyPortfolioStats();

  const events: Array<{ date: string; delta: number }> = [];
  for (const tt of primaryTagged) {
    const trade = trades.find((t) => t.symbol === tt.symbol && t.minDate === tt.minDate);
    if (!trade?.buyDate) continue;
    events.push({ date: trade.buyDate, delta: -investmentAmount });
    const exitDate = trade.resultDate ?? trade.firstHitDate;
    if (exitDate && (trade.result === 'TARGET' || trade.result === 'STOPLOSS')) {
      const exitVal =
        trade.exitValue ??
        investmentAmount * (1 + (trade.result === 'TARGET' ? 0.3 : -0.3));
      events.push({ date: exitDate, delta: exitVal });
    }
  }
  events.sort((a, b) => a.date.localeCompare(b.date));

  const activeByDate = new Map<string, number>();
  const openPositions: Array<{ buy: string; exit: string | null }> = [];
  for (const tt of primaryTagged) {
    const trade = trades.find((t) => t.symbol === tt.symbol && t.minDate === tt.minDate);
    if (!trade?.buyDate) continue;
    openPositions.push({
      buy: trade.buyDate,
      exit: trade.resultDate ?? trade.firstHitDate ?? null,
    });
  }

  let maxActive = 0;
  const activeCounts: number[] = [];
  for (const day of regimeDays.filter((d) => d.regime === regime)) {
    const active = openPositions.filter(
      (p) => p.buy <= day.date && (!p.exit || p.exit >= day.date)
    ).length;
    activeCounts.push(active);
    maxActive = Math.max(maxActive, active);
  }

  let cash = 0;
  let invested = 0;
  const equity: number[] = [];
  for (const e of events) {
    if (!regimeDates.has(e.date)) continue;
    cash += e.delta;
    if (e.delta < 0) invested += -e.delta;
    equity.push(cash + invested);
  }

  let peak = equity[0] ?? 0;
  let maxDd = 0;
  for (const v of equity) {
    if (v > peak) peak = v;
    if (peak > 0) maxDd = Math.max(maxDd, ((peak - v) / peak) * 100);
  }

  const returns = equity.slice(1).map((v, i) => {
    const prev = equity[i]!;
    return prev !== 0 ? ((v - prev) / Math.abs(prev)) * 100 : 0;
  });
  const avgRet = returns.length ? returns.reduce((s, v) => s + v, 0) / returns.length : 0;
  const std = returns.length
    ? Math.sqrt(returns.reduce((s, v) => s + (v - avgRet) ** 2, 0) / returns.length)
    : 0;
  const downside = returns.filter((r) => r < 0);
  const downStd = downside.length
    ? Math.sqrt(downside.reduce((s, v) => s + v ** 2, 0) / downside.length)
    : 0;

  const lockDurations = openPositions
    .filter((p) => p.exit)
    .map((p) => {
      const buy = new Date(p.buy).getTime();
      const exit = new Date(p.exit!).getTime();
      return Math.max(0, Math.round((exit - buy) / 86400000));
    });

  const sorted = primaryTagged
    .map((t) => trades.find((tr) => tr.symbol === t.symbol && tr.minDate === t.minDate))
    .filter(Boolean) as TradeResult[];
  let maxW = 0;
  let maxL = 0;
  let cw = 0;
  let cl = 0;
  for (const t of sorted) {
    if (isWin(t, false)) {
      cw += 1;
      cl = 0;
      maxW = Math.max(maxW, cw);
    } else if (isLoss(t, false)) {
      cl += 1;
      cw = 0;
      maxL = Math.max(maxL, cl);
    }
  }

  const totalInvested = primaryTagged.length * investmentAmount;
  const totalReturn = equity.length ? equity[equity.length - 1]! - (equity[0] ?? 0) : 0;

  return {
    avgActivePositions: activeCounts.length
      ? round2(activeCounts.reduce((s, v) => s + v, 0) / activeCounts.length)
      : 0,
    maxActivePositions: maxActive,
    avgCashUtilizationPct: totalInvested > 0 ? round2((invested / totalInvested) * 100) : 0,
    avgCashRemainingPct: totalInvested > 0 ? round2(100 - (invested / totalInvested) * 100) : 100,
    portfolioCagrPct: null,
    portfolioReturnPct: totalInvested > 0 ? round2((totalReturn / totalInvested) * 100) : 0,
    maxPortfolioDrawdownPct: round2(maxDd),
    recoveryDays: null,
    maxConsecutiveWinners: maxW,
    maxConsecutiveLosers: maxL,
    longestCapitalLockDays: lockDurations.length ? Math.max(...lockDurations) : 0,
    avgCapitalLockDays: lockDurations.length
      ? round2(lockDurations.reduce((s, v) => s + v, 0) / lockDurations.length)
      : 0,
    portfolioVolatilityPct: round2(std),
    sharpeRatio: std > 0 ? round2((avgRet / std) * Math.sqrt(252)) : null,
    sortinoRatio: downStd > 0 ? round2((avgRet / downStd) * Math.sqrt(252)) : null,
    marRatio: maxDd > 0 && totalInvested > 0 ? round2(totalReturn / totalInvested / (maxDd / 100)) : null,
  };
}

export function buildMonthlyRegimeStats(
  trades: TradeResult[],
  tagged: TaggedTrade[],
  regimeDays: RegimeDay[],
  investmentAmount: number
): MonthlyRegimeStats[] {
  const byMonth = new Map<string, MonthlyRegimeStats>();

  for (const t of trades) {
    if (!isPrimaryTrade(t) || !t.buyDate) continue;
    const sortKey = t.buyDate.slice(0, 7);
    const regime =
      tagged.find((tg) => tg.symbol === t.symbol && tg.minDate === t.minDate && !tg.isPullback)
        ?.marketRegime ?? 'SIDEWAYS';
    const row = byMonth.get(sortKey) ?? {
      month: sortKey,
      sortKey,
      regime,
      trades: 0,
      exits: 0,
      pullbacks: 0,
      newSignals: 0,
      avgPortfolioSize: 0,
      avgInvestedCapital: 0,
      avgIdleCash: 0,
    };
    row.newSignals += 1;
    row.trades += 1;
    if (t.result === 'TARGET' || t.result === 'STOPLOSS') {
      const exitKey = (t.resultDate ?? t.firstHitDate ?? '').slice(0, 7);
      if (exitKey) {
        const exitRow = byMonth.get(exitKey) ?? {
          month: exitKey,
          sortKey: exitKey,
          regime,
          trades: 0,
          exits: 0,
          pullbacks: 0,
          newSignals: 0,
          avgPortfolioSize: 0,
          avgInvestedCapital: 0,
          avgIdleCash: 0,
        };
        exitRow.exits += 1;
        byMonth.set(exitKey, exitRow);
      }
    }
    if (isPullbackTrade(t) && t.lowHitBuyAfterFttDate) {
      const pbKey = t.lowHitBuyAfterFttDate.slice(0, 7);
      const pbRow = byMonth.get(pbKey) ?? {
        month: pbKey,
        sortKey: pbKey,
        regime,
        trades: 0,
        exits: 0,
        pullbacks: 0,
        newSignals: 0,
        avgPortfolioSize: 0,
        avgInvestedCapital: 0,
        avgIdleCash: 0,
      };
      pbRow.pullbacks += 1;
      byMonth.set(pbKey, pbRow);
    }
    byMonth.set(sortKey, row);
  }

  for (const [sortKey, row] of byMonth) {
    const openCount = row.trades;
    row.avgPortfolioSize = openCount;
    row.avgInvestedCapital = openCount * investmentAmount;
    row.avgIdleCash = Math.max(0, investmentAmount * 10 - row.avgInvestedCapital);
    const day = regimeDays.find((d) => d.date.startsWith(sortKey));
    if (day) row.regime = day.regime;
    byMonth.set(sortKey, row);
  }

  return [...byMonth.values()].sort((a, b) => a.sortKey.localeCompare(b.sortKey));
}

export function buildStrategyComparison(
  strategyByRegime: Record<MarketRegime, StrategyRegimeStats>,
  pullbackByRegime: Record<MarketRegime, StrategyRegimeStats>
): StrategyComparisonRow[] {
  return REGIMES.map((regime) => {
    const primary = strategyByRegime[regime];
    const pullback = pullbackByRegime[regime];
    let better: StrategyComparisonRow['betterStrategy'] = 'TIE';
    const pScore = primary.expectancyPct * primary.trades;
    const pbScore = pullback.expectancyPct * pullback.trades;
    if (pScore > pbScore * 1.05) better = 'PRIMARY';
    else if (pbScore > pScore * 1.05) better = 'PULLBACK';

    const highlight =
      better === 'PRIMARY'
        ? `Primary strategy leads in ${regime.toLowerCase()} markets (${primary.winRatePct}% win rate).`
        : better === 'PULLBACK'
          ? `Pullback strategy leads in ${regime.toLowerCase()} markets (${pullback.winRatePct}% win rate).`
          : 'Both strategies perform similarly in this regime.';

    return { regime, primary, pullback, betterStrategy: better, highlight };
  });
}

export function generateRegimeInsights(
  strategyByRegime: Record<MarketRegime, StrategyRegimeStats>,
  portfolioByRegime: Record<MarketRegime, PortfolioRegimeStats>,
  comparison: StrategyComparisonRow[]
): RegimeInsight[] {
  const insights: RegimeInsight[] = [];

  let bestRegime: MarketRegime = 'BULL';
  let bestWin = -1;
  for (const r of REGIMES) {
    if (strategyByRegime[r].winRatePct > bestWin && strategyByRegime[r].trades >= 3) {
      bestWin = strategyByRegime[r].winRatePct;
      bestRegime = r;
    }
  }
  if (bestWin >= 0) {
    insights.push({
      text: `The strategy performs best during ${bestRegime.toLowerCase()} markets (${bestWin}% win rate).`,
      type: 'strength',
    });
  }

  const bear = strategyByRegime.BEAR;
  if (bear.trades > 0) {
    insights.push({
      text: `Bear markets generate ${bear.trades} trades with ${bear.maxDrawdownPct}% strategy drawdown.`,
      type: bear.maxDrawdownPct > 20 ? 'weakness' : 'neutral',
    });
  }

  const sideways = comparison.find((c) => c.regime === 'SIDEWAYS');
  if (sideways?.betterStrategy === 'PULLBACK') {
    insights.push({
      text: 'Pullback strategy outperforms breakout strategy during sideways markets.',
      type: 'strength',
    });
  }

  const bearUtil = portfolioByRegime.BEAR.avgCashUtilizationPct;
  if (bearUtil < 40) {
    insights.push({
      text: `Capital utilization falls below 40% during bear markets (${bearUtil}%).`,
      type: 'weakness',
    });
  }

  let maxDdRegime: MarketRegime = 'RECOVERY';
  let maxDd = 0;
  for (const r of REGIMES) {
    if (portfolioByRegime[r].maxPortfolioDrawdownPct > maxDd) {
      maxDd = portfolioByRegime[r].maxPortfolioDrawdownPct;
      maxDdRegime = r;
    }
  }
  if (maxDd > 0) {
    insights.push({
      text: `Maximum portfolio drawdown (${maxDd}%) occurs during ${maxDdRegime.toLowerCase()} phases.`,
      type: 'weakness',
    });
  }

  return insights;
}

export function tagTradesWithRegime(
  trades: TradeResult[],
  regimeDays: RegimeDay[],
  lookup: (days: RegimeDay[], date: string) => MarketRegime | null
): TaggedTrade[] {
  const tagged: TaggedTrade[] = [];
  trades.forEach((t, i) => {
    if (!isPrimaryTrade(t) || !t.buyDate) return;
    const regime = lookup(regimeDays, t.buyDate) ?? 'SIDEWAYS';
    tagged.push({
      tradeId: `${t.symbol}|${t.minDate}|${i}`,
      symbol: t.symbol,
      minDate: t.minDate,
      buyDate: t.buyDate,
      marketRegime: regime,
      result: t.result,
      returnPercent: t.returnPercent ?? t.pctFromBuyPrice,
      days: t.days,
      isPullback: false,
    });
    if (isPullbackTrade(t)) {
      tagged.push({
        tradeId: `${t.symbol}|${t.minDate}|${i}|pb`,
        symbol: t.symbol,
        minDate: t.minDate,
        buyDate: t.buyDate,
        marketRegime: regime,
        result: t.firstHitAfterPullback ?? 'OPEN',
        returnPercent: null,
        days: t.firstHitAfterPullbackDays,
        isPullback: true,
      });
    }
  });
  return tagged;
}

export { REGIMES, emptyStrategyStats, emptyPortfolioStats };
