import axios from 'axios';
import type {
  BacktestRequest,
  BacktestStartResponse,
  MlAnalyzeResponse,
  ModelInfo,
  ResultsResponse,
  ScannerOptionsResponse,
  ScannerResultsResponse,
  ScannerRunRequest,
  ScannerStartResponse,
  ScannerStatusResponse,
  ScannerSymbolSearchResponse,
  ScannerSymbolUploadResponse,
  StatusResponse,
  PositionSimulationRequest,
  PositionStrategyResult,
  UploadResponse,
} from '../types';

const api = axios.create({
  baseURL: '/api',
  timeout: 120000,
});

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error)) {
      if (!error.response) {
        return Promise.reject(
          new Error('Cannot reach backend. Run npm run dev and ensure port 3001 is up.')
        );
      }
      const data = error.response.data as { message?: string; code?: string } | undefined;
      const message = data?.message ?? error.message;
      return Promise.reject(new Error(message));
    }
    return Promise.reject(error instanceof Error ? error : new Error('Request failed'));
  }
);

export async function uploadFile(file: File): Promise<UploadResponse> {
  const formData = new FormData();
  formData.append('file', file);
  const { data } = await api.post<UploadResponse>('/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function startBacktest(request: BacktestRequest): Promise<BacktestStartResponse> {
  const { data } = await api.post<BacktestStartResponse>('/backtest', request);
  return data;
}

export async function getJobStatus(jobId: string): Promise<StatusResponse> {
  const { data } = await api.get<StatusResponse>('/status', { params: { jobId } });
  return data;
}

export async function getResults(jobId: string): Promise<ResultsResponse> {
  const { data } = await api.get<ResultsResponse>('/results', { params: { jobId } });
  return data;
}

export async function resetState(): Promise<void> {
  await api.post('/reset');
}

export function getExportExcelUrl(jobId: string): string {
  return `/api/export/excel?jobId=${encodeURIComponent(jobId)}`;
}

export function getExportCsvUrl(jobId: string): string {
  return `/api/export/csv?jobId=${encodeURIComponent(jobId)}`;
}

export function getSignalPullbackExcelUrl(jobId: string): string {
  return `/api/export/signal-pullback/excel?jobId=${encodeURIComponent(jobId)}`;
}

export function getMomChangeExcelUrl(jobId: string): string {
  return `/api/export/mom-change/excel?jobId=${encodeURIComponent(jobId)}`;
}

export async function getModelInfo(): Promise<{ model: ModelInfo | null }> {
  const { data } = await api.get<{ model: ModelInfo | null }>('/ml/model');
  return data;
}

export async function analyzeWithMl(jobId: string): Promise<MlAnalyzeResponse> {
  const { data } = await api.post<MlAnalyzeResponse>('/ml/analyze', { jobId });
  return data;
}

export async function searchScannerSymbols(q: string): Promise<ScannerSymbolSearchResponse> {
  const { data } = await api.get<ScannerSymbolSearchResponse>('/scanner/symbols/search', {
    params: { q },
  });
  return data;
}

export async function uploadScannerSymbols(file: File): Promise<ScannerSymbolUploadResponse> {
  const formData = new FormData();
  formData.append('file', file);
  const { data } = await api.post<ScannerSymbolUploadResponse>('/scanner/symbols/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function getScannerOptions(): Promise<ScannerOptionsResponse> {
  const { data } = await api.get<ScannerOptionsResponse>('/scanner/options');
  return data;
}

export async function startScanner(request: ScannerRunRequest): Promise<ScannerStartResponse> {
  const { data } = await api.post<ScannerStartResponse>('/scanner/run', request);
  return data;
}

export async function getScannerStatus(jobId: string): Promise<ScannerStatusResponse> {
  const { data } = await api.get<ScannerStatusResponse>('/scanner/status', { params: { jobId } });
  return data;
}

export async function getScannerResults(jobId: string): Promise<ScannerResultsResponse> {
  const { data } = await api.get<ScannerResultsResponse>('/scanner/results', { params: { jobId } });
  return data;
}

export function getScannerExportCsvUrl(jobId: string): string {
  return `/api/scanner/export/csv?jobId=${encodeURIComponent(jobId)}`;
}

export function getScannerExportExcelUrl(jobId: string): string {
  return `/api/scanner/export/excel?jobId=${encodeURIComponent(jobId)}`;
}

export async function simulatePosition(
  request: PositionSimulationRequest
): Promise<PositionStrategyResult> {
  const { data } = await api.post<PositionStrategyResult>('/position/simulate', request);
  return data;
}

export async function downloadPositionExcel(request: PositionSimulationRequest): Promise<void> {
  const response = await api.post('/position/export/excel', request, { responseType: 'blob' });
  const label = request.strategyId === 'COMPLETE_EXIT' ? 'case1-complete-exit' : 'case2-partial-profit';
  const url = URL.createObjectURL(response.data as Blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `position-${label}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function downloadMonthlyActivityExcel(
  rows: Array<{
    month: string;
    buyCount: number;
    pullbackCount: number;
    exitCount: number;
    runningActive: number;
  }>
): Promise<void> {
  const payload = rows.map((row) => ({
    month: row.month,
    buyCount: row.buyCount,
    pullbackCount: row.pullbackCount,
    exitCount: row.exitCount,
    runningActive: row.runningActive,
  }));
  const response = await api.post('/position/monthly-activity/export', { rows: payload }, { responseType: 'blob' });
  const url = URL.createObjectURL(response.data as Blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'monthly-buy-exit-activity.xlsx';
  a.click();
  URL.revokeObjectURL(url);
}

export async function startWeeklyBacktest(
  file: File,
  targetPercent: number,
  stoplossPercent: number
): Promise<import('../types').WeeklyBacktestStartResponse> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('targetPercent', String(targetPercent));
  formData.append('stoplossPercent', String(stoplossPercent));
  try {
    const { data } = await api.post<import('../types').WeeklyBacktestStartResponse>(
      '/weekly-backtest/run',
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 300000 }
    );
    return data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 409) {
      const body = error.response.data as {
        code?: string;
        message?: string;
        activeJobId?: string | null;
      };
      if (body?.code === 'WEEKLY_BACKTEST_RUNNING' && body.activeJobId) {
        throw Object.assign(new Error(body.message ?? 'Weekly backtest already running'), {
          code: 'WEEKLY_BACKTEST_RUNNING',
          activeJobId: body.activeJobId,
        });
      }
    }
    throw error instanceof Error ? error : new Error('Failed to start weekly backtest');
  }
}

export async function getWeeklyBacktestActive(): Promise<{
  active: boolean;
  job: import('../types').WeeklyBacktestStatusResponse | null;
}> {
  const { data } = await api.get<{
    active: boolean;
    job: import('../types').WeeklyBacktestStatusResponse | null;
  }>('/weekly-backtest/active');
  return data;
}

export async function cancelWeeklyBacktest(): Promise<{ cancelled: boolean; jobId: string | null }> {
  const { data } = await api.post<{ cancelled: boolean; jobId: string | null }>(
    '/weekly-backtest/cancel'
  );
  return data;
}

export async function getWeeklyBacktestStatus(
  jobId: string
): Promise<import('../types').WeeklyBacktestStatusResponse> {
  const { data } = await api.get<import('../types').WeeklyBacktestStatusResponse>(
    '/weekly-backtest/status',
    { params: { jobId } }
  );
  return data;
}

export async function getDefaultRegimeThresholds(): Promise<import('../types').RegimeThresholds> {
  const { data } = await api.get<import('../types').RegimeThresholds>('/market-regime/defaults');
  return data;
}

export async function getNiftyMarketStatus(
  refresh = false
): Promise<import('../types').NiftyMarketStatus> {
  const { data } = await api.get<import('../types').NiftyMarketStatus>('/market-regime/current-status', {
    params: refresh ? { refresh: 'true' } : undefined,
  });
  return data;
}

export async function analyzeMarketRegime(
  jobId: string,
  thresholds?: import('../types').RegimeThresholds
): Promise<import('../types').RegimeAnalysisResponse> {
  const { data } = await api.post<import('../types').RegimeAnalysisResponse>(
    '/market-regime/analyze',
    { jobId, thresholds },
    { timeout: 300000 }
  );
  return data;
}

export async function trainPatterns(options: {
  files?: File[];
  symbolsText?: string;
  lookbackDays?: number;
  similarityThreshold?: number;
}): Promise<import('../types').PatternTrainResponse> {
  const formData = new FormData();
  for (const file of options.files ?? []) {
    formData.append('charts', file);
  }
  if (options.symbolsText?.trim()) {
    formData.append('symbolsText', options.symbolsText.trim());
  }
  formData.append('lookbackDays', String(options.lookbackDays ?? 90));
  formData.append('similarityThreshold', String(options.similarityThreshold ?? 0.72));
  const { data } = await api.post<import('../types').PatternTrainResponse>(
    '/patterns/train',
    formData,
    { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 600000 }
  );
  return data;
}

export async function classifyPatterns(options: {
  sessionId: string;
  files?: File[];
  symbolsText?: string;
}): Promise<import('../types').PatternClassifyResponse> {
  const formData = new FormData();
  formData.append('sessionId', options.sessionId);
  for (const file of options.files ?? []) {
    formData.append('charts', file);
  }
  if (options.symbolsText?.trim()) {
    formData.append('symbolsText', options.symbolsText.trim());
  }
  const { data } = await api.post<import('../types').PatternClassifyResponse>(
    '/patterns/classify',
    formData,
    { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 600000 }
  );
  return data;
}

export default api;
