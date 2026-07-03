import { dayjs } from '../utils/dateParser.js';
import { roundPrice } from '../backtest/priceUtils.js';

export interface CashFlow {
  date: string;
  amount: number;
}

/** Newton-Raphson XIRR; returns annualized rate as percent or null if not solvable. */
export function computeXirrPercent(flows: CashFlow[]): number | null {
  if (flows.length < 2) return null;

  const sorted = [...flows].sort((a, b) => a.date.localeCompare(b.date));
  const hasNegative = sorted.some((f) => f.amount < 0);
  const hasPositive = sorted.some((f) => f.amount > 0);
  if (!hasNegative || !hasPositive) return null;

  const base = dayjs(sorted[0].date);
  const days = sorted.map((f) => dayjs(f.date).diff(base, 'day') / 365);

  const npv = (rate: number) =>
    sorted.reduce((sum, f, i) => sum + f.amount / Math.pow(1 + rate, days[i]), 0);

  const dNpv = (rate: number) =>
    sorted.reduce((sum, f, i) => {
      if (days[i] === 0) return sum;
      return sum - (days[i] * f.amount) / Math.pow(1 + rate, days[i] + 1);
    }, 0);

  let rate = 0.1;
  for (let i = 0; i < 50; i++) {
    const value = npv(rate);
    const deriv = dNpv(rate);
    if (Math.abs(deriv) < 1e-10) break;
    const next = rate - value / deriv;
    if (!Number.isFinite(next)) break;
    if (Math.abs(next - rate) < 1e-7) {
      return roundPrice(next * 100, 2);
    }
    rate = Math.max(-0.99, next);
  }

  return null;
}
