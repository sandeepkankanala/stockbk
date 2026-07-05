import { useMutation, useQuery } from '@tanstack/react-query';
import {
  cancelWeeklyBacktest,
  getWeeklyBacktestActive,
  getWeeklyBacktestStatus,
  startWeeklyBacktest,
} from '../services/api';

export function useStartWeeklyBacktest() {
  return useMutation({
    mutationFn: ({
      file,
      targetPercent,
      stoplossPercent,
    }: {
      file: File;
      targetPercent: number;
      stoplossPercent: number;
    }) => startWeeklyBacktest(file, targetPercent, stoplossPercent),
  });
}

export function useWeeklyBacktestActive() {
  return useQuery({
    queryKey: ['weekly-backtest-active'],
    queryFn: getWeeklyBacktestActive,
    staleTime: 5000,
  });
}

export function useWeeklyBacktestJob(jobId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ['weekly-backtest-status', jobId],
    queryFn: () => getWeeklyBacktestStatus(jobId!),
    enabled: enabled && !!jobId,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status === 'completed' || status === 'failed') return false;
      return 1500;
    },
  });
}

export function useCancelWeeklyBacktest() {
  return useMutation({
    mutationFn: cancelWeeklyBacktest,
  });
}
