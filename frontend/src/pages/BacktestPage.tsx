import { useState, useEffect, useCallback } from 'react';
import {
  Container,
  Button,
  Stack,
  Snackbar,
  Alert,
  Box,
  Typography,
} from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import UploadSection from '../components/UploadSection';
import ConfigInputs from '../components/ConfigInputs';
import ProgressSection from '../components/ProgressSection';
import SummaryCards from '../components/SummaryCards';
import FttFslStocksPanel from '../components/FttFslStocksPanel';
import ResultsGrid from '../components/ResultsGrid';
import ExportPanel from '../components/ExportPanel';
import PositionManagementPanel from '../components/PositionManagementPanel';
import NiftyMarketStatusCard from '../components/marketRegime/NiftyMarketStatusCard';
import DashboardPdfExportButton from '../components/DashboardPdfExportButton';
import { DashboardExportProvider } from '../context/DashboardExportContext';
import { useUpload } from '../hooks/useUpload';
import { useBacktest } from '../hooks/useBacktest';
import { useJobStatus } from '../hooks/useJobStatus';
import { useNiftyMarketStatus } from '../hooks/useNiftyMarketStatus';
import { getResults, resetState } from '../services/api';
import { persistLastBacktestJobId } from '../utils/backtestJobStorage';
import type { BacktestConfig, ResultsResponse, UploadResponse } from '../types';

const defaultConfig: BacktestConfig = {
  targetPercent: 30,
  stoplossPercent: 30,
  sameDayHitMode: 'STOPLOSS_FIRST',
  investmentAmount: 100000,
  nearBuyPlusPct: 10,
  nearBuyMinusPct: 10,
};

export default function BacktestPage() {
  const [config, setConfig] = useState<BacktestConfig>(defaultConfig);
  const [uploadInfo, setUploadInfo] = useState<UploadResponse | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [resultsData, setResultsData] = useState<ResultsResponse | null>(null);
  const [snackbar, setSnackbar] = useState<{
    message: string;
    severity: 'success' | 'error' | 'info' | 'warning';
  } | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [niftyRefreshKey, setNiftyRefreshKey] = useState(0);
  const niftyStatus = useNiftyMarketStatus(niftyRefreshKey);

  const uploadMutation = useUpload();
  const backtestMutation = useBacktest();
  const { data: statusData, isError: statusError } = useJobStatus(jobId, isRunning);

  const handleFileSelected = useCallback(
    (file: File) => {
      setIsRunning(false);
      uploadMutation.mutate(file, {
        onSuccess: (data) => {
          setUploadInfo(data);
          setResultsData(null);
          setJobId(null);
          setIsRunning(false);
          setSnackbar({ message: `Uploaded ${data.validRows} valid rows`, severity: 'success' });
        },
        onError: (err) => {
          setUploadInfo(null);
          setIsRunning(false);
          setSnackbar({ message: err.message, severity: 'error' });
        },
      });
    },
    [uploadMutation]
  );

  const handleRunBacktest = () => {
    if (!uploadInfo?.uploadId) {
      setSnackbar({ message: 'Please upload an Excel file first', severity: 'error' });
      return;
    }

    if (config.targetPercent < 0 || config.targetPercent > 100) {
      setSnackbar({ message: 'Target must be between 0 and 100', severity: 'error' });
      return;
    }

    if (config.stoplossPercent < 0 || config.stoplossPercent > 100) {
      setSnackbar({ message: 'Stoploss must be between 0 and 100', severity: 'error' });
      return;
    }

    if (!config.investmentAmount || config.investmentAmount <= 0) {
      setSnackbar({ message: 'Investment amount must be greater than 0', severity: 'error' });
      return;
    }

    if (config.nearBuyPlusPct < 0 || config.nearBuyPlusPct > 100) {
      setSnackbar({ message: 'Near buy plus band must be between 0 and 100', severity: 'error' });
      return;
    }

    if (config.nearBuyMinusPct < 0 || config.nearBuyMinusPct > 100) {
      setSnackbar({ message: 'Near buy minus band must be between 0 and 100', severity: 'error' });
      return;
    }

    setResultsData(null);
    setIsRunning(true);
    setNiftyRefreshKey((k) => k + 1);

    backtestMutation.mutate(
      { uploadId: uploadInfo.uploadId, ...config },
      {
        onSuccess: (data) => {
          persistLastBacktestJobId(data.jobId);
          setJobId(data.jobId);
          setSnackbar({
            message: `Backtest started for ${data.symbolCount} symbols`,
            severity: 'info',
          });
        },
        onError: (err) => {
          setIsRunning(false);
          setSnackbar({ message: err.message, severity: 'error' });
        },
      }
    );
  };

  useEffect(() => {
    if (!jobId || !statusData) return;

    if (statusData.status === 'completed') {
      setIsRunning(false);
      setNiftyRefreshKey((k) => k + 1);
      getResults(jobId)
        .then((data) => {
          setResultsData(data);
          setSnackbar({ message: 'Backtest completed successfully', severity: 'success' });
        })
        .catch((err) => {
          setSnackbar({ message: err.message, severity: 'error' });
        });
    } else if (statusData.status === 'failed') {
      setIsRunning(false);
      setSnackbar({
        message: statusData.errorMessage ?? 'Backtest failed',
        severity: 'error',
      });
    }
  }, [jobId, statusData?.status, statusData?.errorMessage]);

  useEffect(() => {
    if (statusError && isRunning) {
      setIsRunning(false);
      setSnackbar({
        message: 'Could not reach backtest status. Upload again or click Run Backtest to retry.',
        severity: 'warning',
      });
    }
  }, [statusError, isRunning]);

  const isUploading = uploadMutation.isPending;
  const isBacktestBusy = isRunning || backtestMutation.isPending;
  const canRunBacktest = Boolean(uploadInfo?.uploadId) && !isUploading && !isBacktestBusy;
  const configBusy = isUploading || isBacktestBusy;

  const handleReset = async () => {
    try {
      await resetState();
      setUploadInfo(null);
      setJobId(null);
      setResultsData(null);
      setIsRunning(false);
      setConfig(defaultConfig);
      setSnackbar({ message: 'Reset complete', severity: 'info' });
    } catch (err) {
      setSnackbar({
        message: err instanceof Error ? err.message : 'Reset failed',
        severity: 'error',
      });
    }
  };

  return (
    <>
      <Container maxWidth="xl" sx={{ py: 3 }}>
        <Box sx={{ mb: 2 }}>
          <NiftyMarketStatusCard
            status={niftyStatus.status}
            loading={niftyStatus.loading}
            error={niftyStatus.error}
          />
        </Box>

        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'stretch', sm: 'center' }}
          spacing={2}
          sx={{ mb: 2 }}
        >
          <UploadSection
            variant="compact"
            onFileSelected={handleFileSelected}
            uploadInfo={uploadInfo}
            isUploading={isUploading}
            uploadError={uploadMutation.error?.message ?? null}
            disabled={isUploading}
          />
          <Stack direction="row" spacing={2} alignItems="center">
            <Button
              variant="contained"
              size="medium"
              startIcon={<PlayArrowIcon />}
              onClick={handleRunBacktest}
              disabled={!canRunBacktest}
            >
              Run Backtest
            </Button>
            <Button
              variant="outlined"
              size="medium"
              startIcon={<RestartAltIcon />}
              onClick={() => void handleReset()}
              disabled={configBusy}
            >
              Reset
            </Button>
            {!uploadInfo && !isUploading ? (
              <Typography variant="caption" color="text.secondary" sx={{ maxWidth: 220 }}>
                Upload a file to enable Run Backtest
              </Typography>
            ) : null}
          </Stack>
        </Stack>

        <Box sx={{ mb: 3 }}>
          <ConfigInputs config={config} onChange={setConfig} disabled={configBusy} />
        </Box>

        <ProgressSection
          status={statusData?.status ?? 'queued'}
          progress={statusData?.progress ?? null}
        />

        {resultsData?.summary && resultsData.results && (
          <DashboardExportProvider>
            <Stack direction="row" justifyContent="flex-end" sx={{ mb: 1.5 }}>
              <DashboardPdfExportButton targetId="backtest-dashboard-export" />
            </Stack>
            <Box id="backtest-dashboard-export" sx={{ bgcolor: 'background.default' }}>
              <SummaryCards
                jobId={jobId!}
                summary={resultsData.summary}
                results={resultsData.results}
                config={resultsData.config ?? config}
                duplicateSymbolNotes={resultsData.duplicateSymbolNotes ?? []}
                nearBuyPlusPct={resultsData.config?.nearBuyPlusPct ?? config.nearBuyPlusPct}
                nearBuyMinusPct={resultsData.config?.nearBuyMinusPct ?? config.nearBuyMinusPct}
              />
              {resultsData.results.length > 0 && (
                <FttFslStocksPanel results={resultsData.results} />
              )}
            </Box>
          </DashboardExportProvider>
        )}

        {jobId && resultsData?.status === 'completed' && (
          <PositionManagementPanel jobId={jobId} backtestSameDayHitMode={config.sameDayHitMode} />
        )}

        {jobId && resultsData && <ExportPanel jobId={jobId} />}

        {resultsData?.results && resultsData.results.length > 0 && (
          <ResultsGrid
            results={resultsData.results}
            showPredictions={false}
            nearBuyPlusPct={resultsData.config?.nearBuyPlusPct ?? config.nearBuyPlusPct}
            nearBuyMinusPct={resultsData.config?.nearBuyMinusPct ?? config.nearBuyMinusPct}
          />
        )}

        {!resultsData && !isRunning && uploadInfo && (
          <Box sx={{ textAlign: 'center', py: 4 }}>
            <Typography color="text.secondary">
              Configure parameters and click Run Backtest to start
            </Typography>
          </Box>
        )}
      </Container>

      <Snackbar
        open={!!snackbar}
        autoHideDuration={5000}
        onClose={() => setSnackbar(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity={snackbar?.severity ?? 'info'} onClose={() => setSnackbar(null)} sx={{ width: '100%' }}>
          {snackbar?.message ?? ''}
        </Alert>
      </Snackbar>
    </>
  );
}
