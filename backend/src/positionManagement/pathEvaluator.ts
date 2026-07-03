import type { PricePathPoint, SameDayHitMode } from '../types/index.js';
import { roundPrice } from '../backtest/priceUtils.js';

export type PathHitType = 'TARGET' | 'STOPLOSS';

export interface PathHit {
  type: PathHitType;
  date: string;
  price: number;
}

export function levelPrices(
  buyPrice: number,
  targetPercent: number,
  stoplossPercent: number
): { targetPrice: number; stoplossPrice: number } {
  return {
    targetPrice: roundPrice(buyPrice * (1 + targetPercent / 100)),
    stoplossPrice: roundPrice(buyPrice * (1 - stoplossPercent / 100)),
  };
}

function resolveSameDayHit(
  sameDayHitMode: SameDayHitMode,
  targetHit: boolean,
  stopHit: boolean
): PathHitType | null {
  if (targetHit && stopHit) {
    return sameDayHitMode === 'TARGET_FIRST' ? 'TARGET' : 'STOPLOSS';
  }
  if (targetHit) return 'TARGET';
  if (stopHit) return 'STOPLOSS';
  return null;
}

/** Walk daily % path after buy and return ordered exit hits (target / stop). */
export function findPathHits(
  buyDate: string,
  buyPrice: number,
  pricePath: PricePathPoint[] | null,
  targetPercent: number,
  stoplossPercent: number,
  sameDayHitMode: SameDayHitMode
): PathHit[] {
  if (!pricePath?.length) return [];

  const { targetPrice, stoplossPrice } = levelPrices(buyPrice, targetPercent, stoplossPercent);
  const hits: PathHit[] = [];
  const afterBuy = pricePath
    .filter((p) => p.date > buyDate)
    .sort((a, b) => a.date.localeCompare(b.date));

  for (const point of afterBuy) {
    const targetHit = point.pct >= targetPercent - 0.01;
    const stopHit = point.pct <= -stoplossPercent + 0.01;
    const resolved = resolveSameDayHit(sameDayHitMode, targetHit, stopHit);
    if (!resolved) continue;

    const price = resolved === 'TARGET' ? targetPrice : stoplossPrice;
    hits.push({ type: resolved, date: point.date, price });
    break;
  }

  return hits;
}

/** After a partial target exit, scan for stop on the remaining position. */
export function findStopAfterDate(
  afterDate: string,
  buyPrice: number,
  pricePath: PricePathPoint[] | null,
  stoplossPercent: number
): PathHit | null {
  if (!pricePath?.length) return null;
  const { stoplossPrice } = levelPrices(buyPrice, 0, stoplossPercent);
  const after = pricePath
    .filter((p) => p.date > afterDate)
    .sort((a, b) => a.date.localeCompare(b.date));

  for (const point of after) {
    if (point.pct <= -stoplossPercent + 0.01) {
      return { type: 'STOPLOSS', date: point.date, price: stoplossPrice };
    }
  }
  return null;
}

export function markToMarketPrice(
  buyPrice: number,
  pricePath: PricePathPoint[] | null,
  latestClosePrice: number | null
): number {
  if (latestClosePrice != null && latestClosePrice > 0) return roundPrice(latestClosePrice);
  if (pricePath?.length) {
    const last = pricePath[pricePath.length - 1];
    return roundPrice(buyPrice * (1 + last.pct / 100));
  }
  return buyPrice;
}
