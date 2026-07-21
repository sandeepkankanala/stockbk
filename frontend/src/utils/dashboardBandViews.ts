import type { BacktestConfig, TradeResult } from '../types';
import { getDashboardResults } from './symbolDateSelection';
import { resolveFirstHitAfterPullback } from './investorDashboardBuilder';
import { resolveTradePbCount } from './signalPullbackSummary';
import {
  buildFslStockList,
  buildFttStockList,
  buildSlAfterPullbackList,
  buildTargetAfterPullbackList,
  computeHitDaysStats,
} from './fttFslStockLists';

export type BandSortMode = 'nearest' | 'highest' | 'lowest' | 'symbol';

export interface BandStockRow {
  symbol: string;
  signalDate: string;
  buyDate: string | null;
  buyPrice: number | null;
  /** Used for ±band membership filter only. */
  pctFromBuy: number;
  /**
   * How far current price is from signal-month high (buy price):
   * (latestClose − SMH) / SMH × 100.
   */
  smhPct: number | null;
  /**
   * How far current price is from target (same units as smh%):
   * smh% − target%  (= (close − targetPrice) / buy × 100).
   * Negative = below target; 0 = at target; positive = above.
   */
  tgtPct: number | null;
  daysSinceBuy: number | null;
  /** Signal-month candle: (high − low) / low × 100. */
  signalLowToHighPct: number | null;
  /** Signal-month candle: (close − open) / open × 100. */
  signalOpenToClosePct: number | null;
  pullbackDate: string | null;
  fttDate: string | null;
  pbCount: number | null;
  result: string;
}

/** Min / max / avg days from complete FTT & FSL cohorts (not band-filtered). */
export interface BandHitDaysSummary {
  targetLabel: string;
  stopLabel: string;
  target: { min: number | null; max: number | null; avg: number | null; count: number };
  stoploss: { min: number | null; max: number | null; avg: number | null; count: number };
}

export interface BandRiskReward {
  phaseLabel: string;
  targetLabel: string;
  stopLabel: string;
  openLabel: string;
  targetHits: number;
  stoplossHits: number;
  openPending: number;
  total: number;
  targetPct: number;
  stoplossPct: number;
  openPct: number;
}

export interface BandPanelData {
  id: 'boughtInBand' | 'fttPullbackInBand' | 'noBuyOpen';
  title: string;
  subtitle: string;
  rows: BandStockRow[];
  totalInUniverse: number;
  hitDaysSummary: BandHitDaysSummary | null;
  riskReward: BandRiskReward;
}

function diffDaysFromToday(isoDate: string): number {
  const ms = Date.now() - new Date(isoDate).getTime();
  return Math.max(0, Math.round(ms / 86400000));
}

function daysSinceBuyForTrade(trade: TradeResult): number | null {
  if (!trade.buyDate) return null;
  if (trade.days != null) return trade.days;
  return diffDaysFromToday(trade.buyDate);
}

function buildHitDaysSummary(
  targetLabel: string,
  stopLabel: string,
  targetRows: ReturnType<typeof buildFttStockList>,
  stopRows: ReturnType<typeof buildFslStockList>
): BandHitDaysSummary {
  return {
    targetLabel,
    stopLabel,
    target: computeHitDaysStats(targetRows),
    stoploss: computeHitDaysStats(stopRows),
  };
}

function toRow(trade: TradeResult, pct: number, config: BacktestConfig): BandStockRow {
  const smhPct = trade.pctFromBuyPrice ?? pct;
  return {
    symbol: trade.symbol,
    signalDate: trade.minDate,
    buyDate: trade.buyDate,
    buyPrice: trade.buyPrice,
    pctFromBuy: pct,
    smhPct,
    tgtPct: smhPct != null ? smhPct - config.targetPercent : null,
    daysSinceBuy: daysSinceBuyForTrade(trade),
    signalLowToHighPct: trade.signalMonthLowToHighPct ?? null,
    signalOpenToClosePct: trade.signalMonthOpenToClosePct ?? null,
    pullbackDate: trade.lowHitBuyAfterFttDate,
    fttDate: trade.firstHit === 'TARGET' ? trade.targetHitDate : null,
    pbCount: resolveTradePbCount(trade, config),
    result: trade.result,
  };
}

export function isWithinTargetStopBand(
  pct: number | null | undefined,
  targetPercent: number,
  stoplossPercent: number
): boolean {
  if (pct == null) return false;
  return pct >= -stoplossPercent && pct <= targetPercent;
}

export function sortBandRows(rows: BandStockRow[], mode: BandSortMode): BandStockRow[] {
  const sorted = [...rows];
  const cmpSmh = (
    a: BandStockRow,
    b: BandStockRow,
    compare: (av: number, bv: number) => number
  ): number => {
    const av = a.smhPct;
    const bv = b.smhPct;
    if (av == null && bv == null) return a.symbol.localeCompare(b.symbol);
    if (av == null) return 1;
    if (bv == null) return -1;
    return compare(av, bv) || a.symbol.localeCompare(b.symbol);
  };

  switch (mode) {
    case 'nearest':
      sorted.sort((a, b) => cmpSmh(a, b, (av, bv) => Math.abs(av) - Math.abs(bv)));
      break;
    case 'highest':
      sorted.sort((a, b) => cmpSmh(a, b, (av, bv) => bv - av));
      break;
    case 'lowest':
      sorted.sort((a, b) => cmpSmh(a, b, (av, bv) => av - bv));
      break;
    case 'symbol':
      sorted.sort((a, b) => a.symbol.localeCompare(b.symbol));
      break;
  }
  return sorted;
}

export function isBoughtPendingNoFttFsl(trade: TradeResult): boolean {
  if (!trade.buyDate || trade.result === 'ERROR' || trade.result === 'NO_BREAKOUT') {
    return false;
  }
  if (trade.firstHit === 'TARGET' || trade.firstHit === 'STOPLOSS') {
    return false;
  }
  if (trade.lowHitBuyAfterFtt === true && trade.lowHitBuyAfterFttDate) {
    return false;
  }
  return true;
}

function pct(count: number, total: number): number {
  return total > 0 ? Math.round((count / total) * 1000) / 10 : 0;
}

function buildRiskReward(
  phaseLabel: string,
  targetLabel: string,
  stopLabel: string,
  openLabel: string,
  targetHits: number,
  stoplossHits: number,
  openPending: number
): BandRiskReward {
  const total = targetHits + stoplossHits + openPending;
  return {
    phaseLabel,
    targetLabel,
    stopLabel,
    openLabel,
    targetHits,
    stoplossHits,
    openPending,
    total,
    targetPct: pct(targetHits, total),
    stoplossPct: pct(stoplossHits, total),
    openPct: pct(openPending, total),
  };
}

function isActionableBought(trade: TradeResult): boolean {
  return (
    trade.buyDate != null && trade.result !== 'ERROR' && trade.result !== 'NO_BREAKOUT'
  );
}

function isFttPullbackUniverse(trade: TradeResult): boolean {
  return (
    trade.buyDate != null &&
    trade.firstHit === 'TARGET' &&
    trade.lowHitBuyAfterFtt === true &&
    trade.lowHitBuyAfterFttDate != null
  );
}

function isNoBuyUniverse(trade: TradeResult): boolean {
  return (
    trade.result === 'NO_BREAKOUT' ||
    (trade.buyPrice != null && !trade.buyDate && trade.result !== 'ERROR')
  );
}

export function buildThreeBandPanels(
  results: TradeResult[],
  config: BacktestConfig
): BandPanelData[] {
  const { targetPercent, stoplossPercent } = config;
  const { rows } = getDashboardResults(results);

  const bought = rows.filter(
    (r) =>
      isBoughtPendingNoFttFsl(r) &&
      r.pctFromBuyPrice != null &&
      isWithinTargetStopBand(r.pctFromBuyPrice, targetPercent, stoplossPercent)
  );

  const fttPullback = rows.filter(
    (r) =>
      r.buyDate != null &&
      r.firstHit === 'TARGET' &&
      r.lowHitBuyAfterFtt === true &&
      r.lowHitBuyAfterFttDate != null &&
      r.pctFromBuyPrice != null &&
      isWithinTargetStopBand(r.pctFromBuyPrice, targetPercent, stoplossPercent)
  );

  const noBuy = rows.filter(
    (r) =>
      r.result === 'NO_BREAKOUT' ||
      (r.buyPrice != null && !r.buyDate && r.result !== 'ERROR')
  );

  const boughtUniverse = rows.filter((r) => isBoughtPendingNoFttFsl(r));
  const fttPullbackUniverse = rows.filter(isFttPullbackUniverse);
  const signalBuyUniverse = rows.filter(isActionableBought);
  const noBuyUniverse = rows.filter(isNoBuyUniverse);

  const phase1Ftt = signalBuyUniverse.filter((r) => r.firstHit === 'TARGET').length;
  const phase1Fsl = signalBuyUniverse.filter((r) => r.firstHit === 'STOPLOSS').length;
  const phase1Open = signalBuyUniverse.filter(
    (r) => r.firstHit !== 'TARGET' && r.firstHit !== 'STOPLOSS'
  ).length;

  const phase2Target = fttPullbackUniverse.filter(
    (r) => resolveFirstHitAfterPullback(r) === 'TARGET'
  ).length;
  const phase2Sl = fttPullbackUniverse.filter(
    (r) => resolveFirstHitAfterPullback(r) === 'STOPLOSS'
  ).length;
  const phase2Open = fttPullbackUniverse.filter(
    (r) => resolveFirstHitAfterPullback(r) === 'OPEN'
  ).length;

  const boughtRows = bought.map((t) => toRow(t, t.pctFromBuyPrice!, config));
  const fttPullbackRows = fttPullback.map((t) => toRow(t, t.pctFromBuyPrice!, config));
  const noBuyRows = noBuy
    .filter((t) => t.pctFromBuyPrice != null)
    .map((t) => toRow(t, t.pctFromBuyPrice!, config));

  const phase1HitDays = buildHitDaysSummary(
    'FTT (days to hit)',
    'FSL (days to hit)',
    buildFttStockList(rows),
    buildFslStockList(rows)
  );

  const phase2HitDays = buildHitDaysSummary(
    'Target after pullback (days)',
    'Stop loss after pullback (days)',
    buildTargetAfterPullbackList(rows),
    buildSlAfterPullbackList(rows)
  );

  return [
    {
      id: 'boughtInBand',
      title: 'Bought — in ± band',
      subtitle: `Bought, no FTT/FSL yet (excludes pullbacks); between −${stoplossPercent}% and +${targetPercent}% from buy`,
      rows: boughtRows,
      totalInUniverse: boughtUniverse.length,
      hitDaysSummary: phase1HitDays,
      riskReward: buildRiskReward(
        'Past — all signal buys (Phase 1)',
        'Hit target (FTT)',
        'Hit stop loss (FSL)',
        'Open / pending',
        phase1Ftt,
        phase1Fsl,
        phase1Open
      ),
    },
    {
      id: 'fttPullbackInBand',
      title: 'FTT → pullback — in ± band',
      subtitle: `Hit FTT, fell back to buy; in ± band. PBcount = times +${targetPercent}% was re-hit after fallback then price fell to buy again (0 = no re-hit or still above buy).`,
      rows: fttPullbackRows,
      totalInUniverse: fttPullbackUniverse.length,
      hitDaysSummary: phase2HitDays,
      riskReward: buildRiskReward(
        'Past — after pullback (Phase 2)',
        'Target after pullback',
        'Stop loss after pullback',
        'Open / pending',
        phase2Target,
        phase2Sl,
        phase2Open
      ),
    },
    {
      id: 'noBuyOpen',
      title: 'Signal — no buy yet',
      subtitle: 'Month-high buy price never touched; % is latest close vs signal month high',
      rows: noBuyRows,
      totalInUniverse: noBuyUniverse.length,
      hitDaysSummary: null,
      riskReward: buildRiskReward(
        'Past — no buy yet',
        'Hit target (FTT)',
        'Hit stop loss (FSL)',
        'Awaiting buy',
        0,
        0,
        noBuyUniverse.length
      ),
    },
  ];
}
