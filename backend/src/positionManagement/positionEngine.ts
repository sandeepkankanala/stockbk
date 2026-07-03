import type {
  PartialProfitConfig,
  PositionManagementConfig,
  PositionSignal,
  PositionSimulationRequest,
  PositionStrategyId,
  PositionStrategyResult,
} from './types.js';
import { extractPositionSignals } from './types.js';
import { runCompleteExitStrategy } from './strategies/completeExitStrategy.js';
import { runPartialProfitBookingStrategy } from './strategies/partialProfitBookingStrategy.js';
import { filterTradesByBuyLookback } from './lookback.js';
import type { TradeResult } from '../types/index.js';

export function runPositionStrategy(
  strategyId: PositionStrategyId,
  signals: PositionSignal[],
  config: PositionManagementConfig | PartialProfitConfig
): PositionStrategyResult {
  switch (strategyId) {
    case 'COMPLETE_EXIT':
      return runCompleteExitStrategy(signals, config as PositionManagementConfig);
    case 'PARTIAL_PROFIT_BOOKING':
      return runPartialProfitBookingStrategy(signals, config as PartialProfitConfig);
    default: {
      const _exhaustive: never = strategyId;
      throw new Error(`Unknown strategy: ${_exhaustive}`);
    }
  }
}

export function buildConfigFromRequest(
  request: PositionSimulationRequest
): PositionManagementConfig | PartialProfitConfig {
  const base: PositionManagementConfig = {
    investmentPerTrade: request.investmentPerTrade,
    targetPercent: request.targetPercent,
    stoplossPercent: request.stoplossPercent,
    sameDayHitMode: request.sameDayHitMode ?? 'STOPLOSS_FIRST',
  };

  if (request.strategyId === 'PARTIAL_PROFIT_BOOKING') {
    return {
      ...base,
      profitBookingMethod: request.profitBookingMethod ?? 'RECOVER_INVESTMENT',
      sellPercent: request.sellPercent ?? 50,
    };
  }

  return base;
}

export function simulateFromBacktestResults(
  results: TradeResult[],
  request: PositionSimulationRequest
): PositionStrategyResult {
  const period = request.lookbackPeriod ?? 'all';
  const filtered = filterTradesByBuyLookback(results, period);
  const signals = extractPositionSignals(filtered);
  const config = buildConfigFromRequest(request);
  return runPositionStrategy(request.strategyId, signals, config);
}
