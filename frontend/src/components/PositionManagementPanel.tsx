import { useCallback, useState } from 'react';
import {
  Paper,
  Typography,
  TextField,
  MenuItem,
  Grid,
  Button,
  Stack,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  CircularProgress,
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import DownloadIcon from '@mui/icons-material/Download';
import type {
  PositionLookbackPeriod,
  PositionManagementInputs,
  PositionPortfolioMetrics,
  PositionStrategyId,
  PositionStrategyResult,
  SameDayHitMode,
} from '../types';
import { downloadPositionExcel, simulatePosition } from '../services/api';
import { formatCurrency, formatPercent } from '../utils/formatters';
import { lookbackPeriodLabel } from '../utils/investorDashboardBuilder';

const LOOKBACK_OPTIONS: { value: PositionLookbackPeriod; label: string }[] = [
  { value: '1y', label: '1 yr' },
  { value: '3y', label: '3 yr' },
  { value: '5y', label: '5 yr' },
  { value: 'all', label: 'All time' },
];

const DEFAULT_INPUTS: PositionManagementInputs = {
  investmentPerTrade: 50000,
  targetPercent: 30,
  stoplossPercent: 30,
  sameDayHitMode: 'STOPLOSS_FIRST',
  profitBookingMethod: 'RECOVER_INVESTMENT',
  sellPercent: 50,
};

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <Paper variant="outlined" sx={{ p: 1.5, height: '100%' }}>
      <Typography variant="caption" color="text.secondary" display="block">
        {label}
      </Typography>
      <Typography variant="subtitle1" fontWeight={700}>
        {value}
      </Typography>
    </Paper>
  );
}

function MetricsGrid({
  metrics,
  strategyId,
}: {
  metrics: PositionPortfolioMetrics;
  strategyId: PositionStrategyId;
}) {
  const case1Rows: [string, string][] = [
    ['Total Invested', formatCurrency(metrics.totalInvested)],
    ['Total Exit Value', formatCurrency(metrics.totalExitValue)],
    ['Open Positions Value', formatCurrency(metrics.currentValueOpenPositions)],
    ['Net Profit', formatCurrency(metrics.netProfit)],
    ['Total Return', formatPercent(metrics.totalReturnPct)],
    ['XIRR', metrics.xirrPercent != null ? formatPercent(metrics.xirrPercent) : 'N/A'],
    ['Win Rate', formatPercent(metrics.winRate)],
    ['Average Win', formatCurrency(metrics.averageWin)],
    ['Average Loss', formatCurrency(metrics.averageLoss)],
    ['Max Drawdown', formatPercent(metrics.maxDrawdownPct)],
    ['Active Positions', String(metrics.activePositions)],
    ['Completed Trades', String(metrics.completedTrades)],
  ];

  const case2Extra: [string, string][] = [
    ['Realized Profit', formatCurrency(metrics.realizedProfit)],
    ['Unrealized Profit', formatCurrency(metrics.unrealizedProfit)],
    ['Portfolio Value', formatCurrency(metrics.portfolioValue)],
    ['Remaining Shares', String(metrics.remainingShares)],
    ['Cash Available', formatCurrency(metrics.cashAvailable)],
  ];

  const rows = strategyId === 'PARTIAL_PROFIT_BOOKING' ? [...case1Rows, ...case2Extra] : case1Rows;

  return (
    <Grid container spacing={1.5} sx={{ mb: 2 }}>
      {rows.map(([label, value]) => (
        <Grid item xs={6} sm={4} md={3} key={label}>
          <MetricCard label={label} value={value} />
        </Grid>
      ))}
    </Grid>
  );
}

interface PositionManagementPanelProps {
  jobId: string | null;
  backtestSameDayHitMode: SameDayHitMode;
}

export default function PositionManagementPanel({
  jobId,
  backtestSameDayHitMode,
}: PositionManagementPanelProps) {
  const [tab, setTab] = useState<0 | 1>(0);
  const [lookback, setLookback] = useState<PositionLookbackPeriod>('all');
  const [inputs, setInputs] = useState<PositionManagementInputs>({
    ...DEFAULT_INPUTS,
    sameDayHitMode: backtestSameDayHitMode,
  });
  const [case1Result, setCase1Result] = useState<PositionStrategyResult | null>(null);
  const [case2Result, setCase2Result] = useState<PositionStrategyResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const strategyId: PositionStrategyId = tab === 0 ? 'COMPLETE_EXIT' : 'PARTIAL_PROFIT_BOOKING';
  const activeResult = tab === 0 ? case1Result : case2Result;
  const periodLabel = lookbackPeriodLabel(lookback);

  const buildRequest = useCallback(
    () => ({
      backtestJobId: jobId!,
      strategyId,
      investmentPerTrade: inputs.investmentPerTrade,
      targetPercent: inputs.targetPercent,
      stoplossPercent: inputs.stoplossPercent,
      sameDayHitMode: inputs.sameDayHitMode,
      profitBookingMethod: inputs.profitBookingMethod,
      sellPercent: inputs.sellPercent,
      lookbackPeriod: lookback,
    }),
    [jobId, strategyId, inputs, lookback]
  );

  const handleLookbackChange = (period: PositionLookbackPeriod) => {
    setLookback(period);
    setCase1Result(null);
    setCase2Result(null);
    setError(null);
  };

  const runSimulation = useCallback(async () => {
    if (!jobId) return;
    setLoading(true);
    setError(null);
    try {
      const result = await simulatePosition(buildRequest());
      if (strategyId === 'COMPLETE_EXIT') setCase1Result(result);
      else setCase2Result(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed');
    } finally {
      setLoading(false);
    }
  }, [jobId, strategyId, buildRequest]);

  const handleExport = async () => {
    if (!jobId) return;
    await downloadPositionExcel(buildRequest());
  };

  return (
    <Paper sx={{ p: 3, mt: 3 }}>
      <Typography variant="h6" fontWeight={700} gutterBottom>
        Position Management Strategy
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Independent of backtest parameters. Uses buy signals from the completed backtest with your
        investment, target, and stop rules. Only positions whose buy date falls in the selected
        window are included.
      </Typography>

      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'stretch', sm: 'center' }}
        spacing={1.5}
        sx={{ mb: 2 }}
      >
        <Typography variant="body2" color="text.secondary">
          Duration: <strong>{periodLabel.toLowerCase()}</strong> (by buy date)
        </Typography>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={lookback}
          onChange={(_, v: PositionLookbackPeriod | null) => v && handleLookbackChange(v)}
        >
          {LOOKBACK_OPTIONS.map((opt) => (
            <ToggleButton key={opt.value} value={opt.value}>
              {opt.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Stack>

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
        <Tab label="Case 1 — Complete Exit" />
        <Tab label="Case 2 — Partial Profit Booking" />
      </Tabs>

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={12} sm={6} md={3}>
          <TextField
            fullWidth
            label="Investment Per Trade (INR)"
            type="number"
            value={inputs.investmentPerTrade}
            onChange={(e) =>
              setInputs({ ...inputs, investmentPerTrade: parseFloat(e.target.value) || 0 })
            }
            inputProps={{ min: 1, step: 1000 }}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <TextField
            fullWidth
            label="Target %"
            type="number"
            value={inputs.targetPercent}
            onChange={(e) =>
              setInputs({ ...inputs, targetPercent: parseFloat(e.target.value) || 0 })
            }
            inputProps={{ min: 0, max: 100, step: 0.1 }}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <TextField
            fullWidth
            label="Stop Loss %"
            type="number"
            value={inputs.stoplossPercent}
            onChange={(e) =>
              setInputs({ ...inputs, stoplossPercent: parseFloat(e.target.value) || 0 })
            }
            inputProps={{ min: 0, max: 100, step: 0.1 }}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <TextField
            fullWidth
            select
            label="Same-Day Hit Mode"
            value={inputs.sameDayHitMode}
            onChange={(e) =>
              setInputs({ ...inputs, sameDayHitMode: e.target.value as SameDayHitMode })
            }
          >
            <MenuItem value="STOPLOSS_FIRST">Stoploss First</MenuItem>
            <MenuItem value="TARGET_FIRST">Target First</MenuItem>
          </TextField>
        </Grid>
        {tab === 1 && (
          <>
            <Grid item xs={12} sm={6} md={4}>
              <TextField
                fullWidth
                select
                label="Profit Booking Method"
                value={inputs.profitBookingMethod}
                onChange={(e) =>
                  setInputs({
                    ...inputs,
                    profitBookingMethod: e.target.value as PositionManagementInputs['profitBookingMethod'],
                  })
                }
              >
                <MenuItem value="RECOVER_INVESTMENT">Recover Initial Investment</MenuItem>
                <MenuItem value="SELL_PERCENT">Sell X% of Position</MenuItem>
              </TextField>
            </Grid>
            {inputs.profitBookingMethod === 'SELL_PERCENT' && (
              <Grid item xs={12} sm={6} md={4}>
                <TextField
                  fullWidth
                  label="Sell %"
                  type="number"
                  value={inputs.sellPercent}
                  onChange={(e) =>
                    setInputs({ ...inputs, sellPercent: parseFloat(e.target.value) || 0 })
                  }
                  inputProps={{ min: 1, max: 100, step: 1 }}
                />
              </Grid>
            )}
          </>
        )}
      </Grid>

      <Stack direction="row" spacing={1.5} sx={{ mb: 2 }}>
        <Button
          variant="contained"
          startIcon={loading ? <CircularProgress size={18} color="inherit" /> : <PlayArrowIcon />}
          disabled={!jobId || loading}
          onClick={() => void runSimulation()}
        >
          Run Simulation
        </Button>
        <Button
          variant="outlined"
          startIcon={<DownloadIcon />}
          disabled={!activeResult}
          onClick={() => void handleExport()}
        >
          Download Excel
        </Button>
      </Stack>

      {error ? (
        <Typography color="error" variant="body2" sx={{ mb: 2 }}>
          {error}
        </Typography>
      ) : null}

      {activeResult ? (
        <>
          <MetricsGrid metrics={activeResult.metrics} strategyId={strategyId} />
          <TableContainer component={Paper} variant="outlined">
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>Symbol</TableCell>
                  <TableCell>Position ID</TableCell>
                  <TableCell>Buy Date</TableCell>
                  <TableCell align="right">Buy Price</TableCell>
                  <TableCell>Exit Date</TableCell>
                  <TableCell align="right">Exit Price</TableCell>
                  <TableCell align="right">Shares Sold</TableCell>
                  <TableCell align="right">Remaining</TableCell>
                  <TableCell align="right">Sale Value</TableCell>
                  <TableCell align="right">P&L</TableCell>
                  <TableCell>Exit Type</TableCell>
                  <TableCell>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {activeResult.trades.map((t) => (
                  <TableRow key={t.tradeId} hover>
                    <TableCell>{t.symbol}</TableCell>
                    <TableCell sx={{ fontSize: '0.75rem' }}>{t.positionId}</TableCell>
                    <TableCell>{t.buyDate}</TableCell>
                    <TableCell align="right">{t.buyPrice.toFixed(2)}</TableCell>
                    <TableCell>{t.exitDate ?? '—'}</TableCell>
                    <TableCell align="right">
                      {t.exitPrice != null ? t.exitPrice.toFixed(2) : '—'}
                    </TableCell>
                    <TableCell align="right">{t.sharesSold.toFixed(4)}</TableCell>
                    <TableCell align="right">{t.remainingShares.toFixed(4)}</TableCell>
                    <TableCell align="right">{formatCurrency(t.saleValue)}</TableCell>
                    <TableCell align="right">{t.pnl != null ? formatCurrency(t.pnl) : '—'}</TableCell>
                    <TableCell>
                      <Chip label={t.exitType} size="small" variant="outlined" />
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={t.status}
                        size="small"
                        color={t.status === 'OPEN' ? 'warning' : 'default'}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </>
      ) : (
        <Typography variant="body2" color="text.secondary">
          Run a backtest first, then click Run Simulation to apply Case {tab + 1}.
        </Typography>
      )}
    </Paper>
  );
}
