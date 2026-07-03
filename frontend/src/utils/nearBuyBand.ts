import type { TradeResult } from '../types';

export type NearBuyBandSort = 'nearest' | 'pctAsc' | 'pctDesc';

function monthsAfterIso(isoDate: string, months: number): string {
  const d = new Date(`${isoDate}T12:00:00`);
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

/** % from buy at first price-path point on/after buy date + N calendar months. */
export function returnAtMonthsFromBuy(trade: TradeResult, months: number): number | null {
  if (!trade.buyDate || !trade.pricePath?.length) return null;
  const target = monthsAfterIso(trade.buyDate, months);
  const point = trade.pricePath.find((p) => p.date >= target);
  return point?.pct ?? null;
}

export function distToNearBand(
  pctFromBuy: number,
  plusPct: number,
  minusPct: number
): number {
  return (
    Math.round(Math.min(Math.abs(pctFromBuy - plusPct), Math.abs(pctFromBuy + minusPct)) * 100) /
    100
  );
}

export function getTop10NearBuyBand(
  results: TradeResult[],
  plusPct: number,
  minusPct: number,
  sort: NearBuyBandSort = 'nearest'
): TradeResult[] {
  const rows = results
    .filter(
      (r) =>
        r.buyPrice != null &&
        r.pctFromBuyPrice != null &&
        r.result !== 'ERROR'
    )
    .map((r) => ({
      ...r,
      distToNearBand: distToNearBand(r.pctFromBuyPrice as number, plusPct, minusPct),
    }));

  switch (sort) {
    case 'pctAsc':
      rows.sort(
        (a, b) =>
          (a.pctFromBuyPrice ?? 0) - (b.pctFromBuyPrice ?? 0) ||
          a.symbol.localeCompare(b.symbol)
      );
      break;
    case 'pctDesc':
      rows.sort(
        (a, b) =>
          (b.pctFromBuyPrice ?? 0) - (a.pctFromBuyPrice ?? 0) ||
          a.symbol.localeCompare(b.symbol)
      );
      break;
    default:
      rows.sort(
        (a, b) =>
          (a.distToNearBand ?? 999) - (b.distToNearBand ?? 999) ||
          a.symbol.localeCompare(b.symbol)
      );
  }

  return rows.slice(0, 10);
}
