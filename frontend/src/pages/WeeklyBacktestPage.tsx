import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Container,
  Grid,
  LinearProgress,
  Paper,
  Snackbar,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import type { WeeklyTradeResult } from '../types';
import {
  useCancelWeeklyBacktest,
  useStartWeeklyBacktest,
  useWeeklyBacktestActive,
  useWeeklyBacktestJob,
} from '../hooks/useWeeklyBacktest';

function resultColor(result: WeeklyTradeResult['result']): 'success' | 'error' | 'warning' | 'default' {
  switch (result) {
    case 'TARGET':
      return 'success';
    case 'STOPLOSS':
      return 'error';
    case 'NO_BREAKOUT':
    case 'OPEN':
      return 'warning';
    default:
      return 'default';
  }
}

function SummaryCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <Paper sx={{ p: 2, height: '100%', border: '1px solid', borderColor: 'divider' }}>
      <Typography variant="body2" color="text.secondary" gutterBottom>
        {label}
      </Typography>
      <Typography variant="h5" fontWeight={700}>
        {value}
      </Typography>
      {sub ? (
        <Typography variant="caption" color="text.secondary">
          {sub}
        </Typography>
      ) : null}
    </Paper>
  );
}

export default function WeeklyBacktestPage() {
  const [targetPercent, setTargetPercent] = useState(15);
  const [stoplossPercent, setStoplossPercent] = useState(15);
  const [file, setFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState('');
  const [jobId, setJobId] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [snackbar, setSnackbar] = useState<string | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);

  const startMutation = useStartWeeklyBacktest();
  const cancelMutation = useCancelWeeklyBacktest();
  const { data: activeData } = useWeeklyBacktestActive();
  const { data: status } = useWeeklyBacktestJob(jobId, !!jobId);

  useEffect(() => {
    const activeJob = activeData?.job;
    if (activeJob && (activeJob.status === 'queued' || activeJob.status === 'running')) {
      setJobId(activeJob.jobId);
      setRunning(true);
    }
  }, [activeData?.job?.jobId, activeData?.job?.status]);

  useEffect(() => {
    if (!status) return;
    if (status.status === 'completed') {
      setRunning(false);
      setSnackbar('Weekly backtest completed');
    } else if (status.status === 'failed') {
      setRunning(false);
      setSnackbar(status.errorMessage ?? 'Weekly backtest failed');
    } else if (status.status === 'running' || status.status === 'queued') {
      setRunning(true);
    }
  }, [status?.status, status?.errorMessage]);

  const summary = status?.summary;
  const results = useMemo(() => status?.results ?? [], [status?.results]);

  const handleRun = () => {
    if (!file) {
      setSnackbar('Upload an Excel or CSV file first (Date column A, Symbol column B)');
      return;
    }
    if (targetPercent <= 0 || stoplossPercent <= 0) {
      setSnackbar('Target and stop loss must be greater than 0');
      return;
    }

    startMutation.mutate(
      { file, targetPercent, stoplossPercent },
      {
        onSuccess: (data) => {
          setJobId(data.jobId);
          setRunning(true);
          setSnackbar(`Started weekly backtest for ${data.validRows} signals`);
        },
        onError: (err: Error & { activeJobId?: string }) => {
          if (err.activeJobId) {
            setJobId(err.activeJobId);
            setRunning(true);
            setSnackbar('A weekly backtest is already running — showing live progress.');
            return;
          }
          setSnackbar(err.message);
        },
      }
    );
  };

  const progress = status?.progress;
  const isJobActive = status?.status === 'queued' || status?.status === 'running';
  const showProgress = (running || isJobActive) && progress && progress.total > 0;

  const handleCancel = () => {
    cancelMutation.mutate(undefined, {
      onSuccess: () => {
        setRunning(false);
        setJobId(null);
        setSnackbar('Weekly backtest cancelled — you can run again.');
      },
      onError: (err) => setSnackbar(err.message),
    });
  };

  return (
    <Container maxWidth="lg" sx={{ py: 3 }}>
      <Typography variant="h5" fontWeight={700} gutterBottom>
        Weekly Signal Backtest
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Upload signals with <strong>Date</strong> in column A and <strong>Symbol</strong> in column B
        (e.g. 02 May 2026, TCS). Buy price = signal-week high; entry scans after that week ends.
        Target = week high × (1 + target%); stop loss = week high × (1 − stop%).
      </Typography>

      <Paper sx={{ p: 2.5, mb: 3, border: '1px solid', borderColor: 'divider' }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'flex-end' }}>
          <TextField
            label="Target %"
            type="number"
            size="small"
            value={targetPercent}
            onChange={(e) => setTargetPercent(Number(e.target.value))}
            inputProps={{ min: 0.1, max: 100, step: 0.5 }}
            sx={{ width: 140 }}
          />
          <TextField
            label="Stop loss %"
            type="number"
            size="small"
            value={stoplossPercent}
            onChange={(e) => setStoplossPercent(Number(e.target.value))}
            inputProps={{ min: 0.1, max: 100, step: 0.5 }}
            sx={{ width: 140 }}
          />
          <Button variant="outlined" startIcon={<CloudUploadIcon />} onClick={() => uploadRef.current?.click()}>
            {fileName || 'Upload Excel / CSV'}
          </Button>
          <input
            ref={uploadRef}
            type="file"
            hidden
            accept=".xlsx,.xls,.csv"
            onChange={(e) => {
              const picked = e.target.files?.[0];
              if (picked) {
                setFile(picked);
                setFileName(picked.name);
              }
            }}
          />
          <Button
            variant="contained"
            startIcon={<PlayArrowIcon />}
            disabled={running || startMutation.isPending || !file}
            onClick={handleRun}
          >
            Run backtest
          </Button>
          {(running || isJobActive) && (
            <Button
              variant="outlined"
              color="warning"
              disabled={cancelMutation.isPending}
              onClick={handleCancel}
            >
              Cancel run
            </Button>
          )}
        </Stack>
      </Paper>

      {showProgress ? (
        <Paper sx={{ p: 2, mb: 3 }}>
          <Stack direction="row" justifyContent="space-between" sx={{ mb: 1 }}>
            <Typography variant="body2">
              Processing {progress!.currentSymbol || '…'} ({progress!.completed}/{progress!.total})
            </Typography>
            <Typography variant="body2">{progress!.percentComplete}%</Typography>
          </Stack>
          <LinearProgress variant="determinate" value={progress!.percentComplete} />
          <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
            Fetching Yahoo prices can take a minute per symbol — progress updates as each stock finishes.
          </Typography>
        </Paper>
      ) : null}

      {(summary || results.length > 0) ? (
        <>
          {summary ? (
          <Grid container spacing={2} sx={{ mb: 3 }}>
            <Grid item xs={6} sm={4} md={3}>
              <SummaryCard label="Total signals" value={summary.totalSignals} />
            </Grid>
            <Grid item xs={6} sm={4} md={3}>
              <SummaryCard
                label="Hit target first"
                value={summary.targetFirst}
                sub={`${summary.targetFirstPct}% of all signals`}
              />
            </Grid>
            <Grid item xs={6} sm={4} md={3}>
              <SummaryCard
                label="Hit stop loss first"
                value={summary.stoplossFirst}
                sub={`${summary.stoplossFirstPct}% of all signals`}
              />
            </Grid>
            <Grid item xs={6} sm={4} md={3}>
              <SummaryCard
                label="Win rate (resolved)"
                value={`${summary.winRatePct}%`}
                sub={`${summary.resolvedCount} trades closed · R:R ${summary.riskRewardLabel}`}
              />
            </Grid>
            <Grid item xs={6} sm={4} md={3}>
              <SummaryCard label="No breakout" value={summary.noBreakout} />
            </Grid>
            <Grid item xs={6} sm={4} md={3}>
              <SummaryCard label="Still open" value={summary.open} />
            </Grid>
            <Grid item xs={6} sm={4} md={3}>
              <SummaryCard label="Errors" value={summary.errors} />
            </Grid>
          </Grid>
          ) : null}

          <Paper sx={{ p: 0, overflow: 'hidden', border: '1px solid', borderColor: 'divider' }}>
            <TableContainer sx={{ maxHeight: 520 }}>
              <Table stickyHeader size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Symbol</TableCell>
                    <TableCell>Signal date</TableCell>
                    <TableCell align="right">Week high</TableCell>
                    <TableCell>Buy date</TableCell>
                    <TableCell align="right">Target</TableCell>
                    <TableCell align="right">Stop loss</TableCell>
                    <TableCell>Result</TableCell>
                    <TableCell>Exit date</TableCell>
                    <TableCell align="right">Days</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {results.map((row) => (
                    <TableRow key={`${row.symbol}-${row.signalDate}`}>
                      <TableCell>{row.symbol}</TableCell>
                      <TableCell>{row.signalDate}</TableCell>
                      <TableCell align="right">
                        {row.weekHighPrice != null ? row.weekHighPrice.toFixed(2) : '—'}
                      </TableCell>
                      <TableCell>{row.buyDate ?? '—'}</TableCell>
                      <TableCell align="right">
                        {row.targetPrice != null ? row.targetPrice.toFixed(2) : '—'}
                      </TableCell>
                      <TableCell align="right">
                        {row.stoplossPrice != null ? row.stoplossPrice.toFixed(2) : '—'}
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color={`${resultColor(row.result)}.main`} fontWeight={600}>
                          {row.result}
                        </Typography>
                        {row.errorMessage ? (
                          <Typography variant="caption" color="text.secondary" display="block">
                            {row.errorMessage}
                          </Typography>
                        ) : null}
                      </TableCell>
                      <TableCell>{row.resultDate ?? '—'}</TableCell>
                      <TableCell align="right">{row.days ?? '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        </>
      ) : null}

      <Snackbar open={!!snackbar} autoHideDuration={5000} onClose={() => setSnackbar(null)}>
        <Alert severity="info" onClose={() => setSnackbar(null)} sx={{ width: '100%' }}>
          {snackbar}
        </Alert>
      </Snackbar>
    </Container>
  );
}
