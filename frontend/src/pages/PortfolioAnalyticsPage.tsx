import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Container,
  Grid,
  Paper,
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
import AnalyticsIcon from '@mui/icons-material/Analytics';
import type { MarketRegime, NiftyMarketStatus, RegimeAnalysisResponse } from '../types';
import { analyzeMarketRegime, getNiftyMarketStatus } from '../services/api';
import NiftyMarketStatusCard from '../components/marketRegime/NiftyMarketStatusCard';
import PortfolioAnalyticsCharts from '../components/marketRegime/PortfolioAnalyticsCharts';
import { REGIME_COLORS, REGIME_LABELS } from '../utils/marketRegimeFilters';
import { readLastBacktestJobId } from '../utils/backtestJobStorage';
import {
  buildStrategyComparisonOverall,
  buildStrategyHealth,
} from '../utils/portfolioAnalyticsUtils';

const REGIMES: MarketRegime[] = ['BULL', 'BEAR', 'SIDEWAYS', 'RECOVERY'];

function fmtPct(v: number | null | undefined): string {
  if (v == null) return '—';
  return `${v.toFixed(1)}%`;
}

function MetricCard({ label, value }: { label: string; value: string | number }) {
  return (
    <Paper sx={{ p: 2, textAlign: 'center', height: '100%' }}>
      <Typography variant="caption" color="text.secondary" display="block">
        {label}
      </Typography>
      <Typography variant="h5" fontWeight={700}>
        {value}
      </Typography>
    </Paper>
  );
}

function InsightsPanel({ analysis }: { analysis: RegimeAnalysisResponse }) {
  const insights = analysis.insights.slice(0, 5);
  return (
    <Paper sx={{ p: 2 }}>
      <Typography variant="h6" gutterBottom>
        AI Insights
      </Typography>
      <Stack spacing={1}>
        {insights.map((insight, i) => (
          <Alert
            key={i}
            severity={
              insight.type === 'strength' ? 'success' : insight.type === 'weakness' ? 'warning' : 'info'
            }
            variant="outlined"
            sx={{ py: 0.5 }}
          >
            {insight.text}
          </Alert>
        ))}
      </Stack>
    </Paper>
  );
}

export default function PortfolioAnalyticsPage() {
  const [jobId, setJobId] = useState(() => readLastBacktestJobId());
  const [marketStatus, setMarketStatus] = useState<NiftyMarketStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<RegimeAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setJobId(readLastBacktestJobId());
  }, []);

  useEffect(() => {
    setStatusLoading(true);
    setStatusError(null);
    getNiftyMarketStatus()
      .then(setMarketStatus)
      .catch((err) => {
        setMarketStatus(null);
        setStatusError(err instanceof Error ? err.message : 'Failed to load NIFTY status');
      })
      .finally(() => setStatusLoading(false));
  }, []);

  const runAnalysis = useCallback(async () => {
    if (!jobId.trim()) {
      setError('Enter a completed backtest job ID.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await analyzeMarketRegime(jobId.trim());
      setAnalysis(result);
    } catch (err) {
      setAnalysis(null);
      setError(err instanceof Error ? err.message : 'Analysis failed');
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  const health = useMemo(() => (analysis ? buildStrategyHealth(analysis) : null), [analysis]);
  const comparison = useMemo(
    () => (analysis ? buildStrategyComparisonOverall(analysis) : null),
    [analysis]
  );

  return (
    <Container maxWidth="lg" sx={{ py: 3 }}>
      <Stack spacing={2.5}>
        <Box>
          <Typography variant="h5" fontWeight={700} gutterBottom>
            Portfolio Analytics
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Quick view of market regime, strategy health, and where your edge works best.
          </Typography>
        </Box>

        <NiftyMarketStatusCard status={marketStatus} loading={statusLoading} error={statusError} />

        <Paper sx={{ p: 2 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="flex-start">
            <TextField
              label="Backtest Job ID"
              value={jobId}
              onChange={(e) => setJobId(e.target.value)}
              size="small"
              sx={{ minWidth: 280, flex: 1 }}
              helperText="Auto-filled from your most recent backtest"
            />
            <Button
              variant="contained"
              startIcon={loading ? <CircularProgress size={18} color="inherit" /> : <AnalyticsIcon />}
              onClick={runAnalysis}
              disabled={loading}
              sx={{ mt: { xs: 0, sm: 0.5 } }}
            >
              Analyze
            </Button>
          </Stack>
          {error && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}
        </Paper>

        {analysis && health && (
          <>
            <Box>
              <Typography variant="h6" gutterBottom>
                Strategy Health
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={6} md={3}>
                  <MetricCard label="Total Trades" value={health.totalTrades} />
                </Grid>
                <Grid item xs={6} md={3}>
                  <MetricCard label="Win Rate" value={fmtPct(health.winRatePct)} />
                </Grid>
                <Grid item xs={6} md={3}>
                  <MetricCard label="Avg Holding Days" value={health.avgHoldingDays.toFixed(1)} />
                </Grid>
                <Grid item xs={6} md={3}>
                  <MetricCard label="Active Positions" value={health.activePositions} />
                </Grid>
              </Grid>
            </Box>

            <Paper sx={{ p: 2 }}>
              <Typography variant="h6" gutterBottom>
                Market Regime Summary
              </Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                {REGIMES.map((r) => (
                  <Chip
                    key={r}
                    label={`${REGIME_LABELS[r]}: ${analysis.summary.regimeCounts[r]}`}
                    sx={{ bgcolor: REGIME_COLORS[r], color: '#fff' }}
                  />
                ))}
                <Chip label={`Total: ${analysis.summary.totalTrades}`} variant="outlined" />
              </Stack>
            </Paper>

            <Box>
              <Typography variant="h6" gutterBottom>
                Market Regime Performance
              </Typography>
              <TableContainer component={Paper}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Regime</TableCell>
                      <TableCell align="right">Trades</TableCell>
                      <TableCell align="right">Win Rate</TableCell>
                      <TableCell align="right">Avg Return</TableCell>
                      <TableCell align="right">Avg Holding Days</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {REGIMES.map((r) => {
                      const s = analysis.strategyByRegime[r];
                      return (
                        <TableRow key={r}>
                          <TableCell>
                            <Chip
                              size="small"
                              label={REGIME_LABELS[r]}
                              sx={{ bgcolor: REGIME_COLORS[r], color: '#fff' }}
                            />
                          </TableCell>
                          <TableCell align="right">{s.trades}</TableCell>
                          <TableCell align="right">{fmtPct(s.winRatePct)}</TableCell>
                          <TableCell align="right">{fmtPct(s.avgReturnPct)}</TableCell>
                          <TableCell align="right">{s.avgHoldingDays.toFixed(1)}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>

            <PortfolioAnalyticsCharts chartData={analysis.chartData} />

            {comparison && (
              <Box>
                <Typography variant="h6" gutterBottom>
                  Strategy Comparison
                </Typography>
                <TableContainer component={Paper}>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Strategy</TableCell>
                        <TableCell align="right">Trades</TableCell>
                        <TableCell align="right">Win Rate</TableCell>
                        <TableCell align="right">Avg Return</TableCell>
                        <TableCell align="right">Avg Holding Days</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {[comparison.primary, comparison.pullback].map((row) => {
                        const isBetter =
                          (comparison.better === 'Primary' && row.strategy === 'Primary') ||
                          (comparison.better === 'Pullback' && row.strategy === 'Pullback');
                        return (
                          <TableRow
                            key={row.strategy}
                            sx={{ bgcolor: isBetter ? 'success.50' : undefined }}
                          >
                            <TableCell>
                              <Stack direction="row" spacing={1} alignItems="center">
                                <span>{row.strategy}</span>
                                {isBetter && comparison.better !== 'Tie' && (
                                  <Chip size="small" label="Better" color="success" />
                                )}
                              </Stack>
                            </TableCell>
                            <TableCell align="right">{row.trades}</TableCell>
                            <TableCell align="right">{fmtPct(row.winRatePct)}</TableCell>
                            <TableCell align="right">{fmtPct(row.avgReturnPct)}</TableCell>
                            <TableCell align="right">{row.avgHoldingDays.toFixed(1)}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            )}

            <InsightsPanel analysis={analysis} />
          </>
        )}
      </Stack>
    </Container>
  );
}
