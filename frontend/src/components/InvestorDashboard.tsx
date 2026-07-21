import { useMemo, useState } from 'react';
import {
  Box,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  Chip,
  ToggleButton,
  ToggleButtonGroup,
  Button,
  Stack,
} from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import {
  Tooltip,
  ResponsiveContainer,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import type { BacktestConfig, TradeResult } from '../types';
import {
  buildSignalPullbackComparison,
  filterTradesByBuyLookback,
  lookbackPeriodLabel,
  type BuyPathColumn,
  type DashboardLookbackPeriod,
  type DashboardMetricRow,
  type InvestorDashboardData,
  type SignalPullbackComparison,
} from '../utils/investorDashboardBuilder';
import ThreeBandDashboard from './ThreeBandDashboard';
import MonthlyActivityChart from './MonthlyActivityCombinedChart';
import { useDashboardExport } from '../context/DashboardExportContext';
import {
  buildMonthlyActivityChartData,
  expandMonthlyActivityToFullRange,
} from '../utils/monthlyActivityBuilder';
import { downloadMonthlyActivityExcel, getMomChangeExcelUrl, getSignalPullbackExcelUrl } from '../services/api';
import type { MonthlyActivityChartRow } from '../utils/monthlyActivityBuilder';

const LOOKBACK_OPTIONS: { value: DashboardLookbackPeriod; label: string }[] = [
  { value: '1y', label: '1 yr' },
  { value: '3y', label: '3 yr' },
  { value: '5y', label: '5 yr' },
  { value: 'all', label: 'All time' },
];

function formatPct(value: number | null): string {
  if (value == null) return '—';
  return `${value.toFixed(2)}%`;
}

function formatDaysCell(days: { min: number | null; avg: number | null; max: number | null } | null): string {
  if (!days) return '—';
  const parts: string[] = [];
  if (days.min != null) parts.push(`min ${days.min}`);
  if (days.avg != null) parts.push(`avg ${days.avg}`);
  if (days.max != null) parts.push(`max ${days.max}`);
  return parts.length > 0 ? parts.join(' · ') : '—';
}

function PathPieChart({
  slices,
  total,
  periodLabel,
}: {
  slices: BuyPathColumn['pieSlices'];
  total: number;
  periodLabel: string;
}) {
  if (total === 0 || slices.length === 0) {
    return (
      <Box sx={{ height: 260, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Typography variant="body2" color="text.secondary">
          No trades in {periodLabel.toLowerCase()}
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ width: '100%' }}>
      <Typography variant="caption" color="text.secondary" display="block" textAlign="center" sx={{ mb: 0.5 }}>
        {periodLabel} · {total} trade{total === 1 ? '' : 's'}
      </Typography>
      <Box sx={{ width: '100%', height: 280 }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie
              data={slices}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="46%"
              innerRadius={48}
              outerRadius={78}
              paddingAngle={2}
              label={false}
            >
              {slices.map((slice) => (
                <Cell key={slice.name} fill={slice.color} stroke="#fff" strokeWidth={2} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value, _name, item) => {
                const v = typeof value === 'number' ? value : Number(value ?? 0);
                const p = item?.payload as { pct?: number; name?: string } | undefined;
                return [`${v} trades (${(p?.pct ?? 0).toFixed(1)}%)`, p?.name ?? ''];
              }}
            />
            <Legend
              verticalAlign="bottom"
              height={72}
              wrapperStyle={{ fontSize: 12, lineHeight: 1.35 }}
              formatter={(value) => (
                <span style={{ color: '#424242' }}>{value}</span>
              )}
            />
          </PieChart>
        </ResponsiveContainer>
      </Box>
    </Box>
  );
}

function BuyPathColumnPanel({
  column,
  accent,
  periodLabel,
}: {
  column: BuyPathColumn;
  accent: 'success' | 'warning';
  periodLabel: string;
}) {
  const headerBg =
    accent === 'success' ? 'rgba(46, 125, 50, 0.1)' : 'rgba(237, 108, 2, 0.1)';
  const borderColor = accent === 'success' ? 'success.main' : 'warning.main';

  return (
    <Paper
      variant="outlined"
      sx={{
        height: '100%',
        borderTop: 4,
        borderColor,
        overflow: 'hidden',
      }}
    >
      <Box sx={{ px: 2, pt: 2, pb: 1, bgcolor: headerBg, textAlign: 'center' }}>
        <Typography variant="h6" fontWeight={800}>
          {column.title}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Phase {accent === 'success' ? '1' : '2'} outcomes after buy
        </Typography>
      </Box>

      <Box sx={{ px: 2, py: 1 }}>
        <PathPieChart slices={column.pieSlices} total={column.totalTrades} periodLabel={periodLabel} />
      </Box>

      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 600 }}>Outcome</TableCell>
              <TableCell align="right" sx={{ fontWeight: 600, width: 72 }}>
                Count
              </TableCell>
              <TableCell align="right" sx={{ fontWeight: 600, width: 72 }}>
                %
              </TableCell>
              <TableCell align="right" sx={{ fontWeight: 600, minWidth: 150 }}>
                Days (min · avg · max)
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            <TableRow sx={{ bgcolor: 'action.hover' }}>
              <TableCell>
                <Typography variant="body2" fontWeight={700}>
                  Total trades
                </Typography>
              </TableCell>
              <TableCell align="right">
                <Typography variant="body2" fontWeight={700}>
                  {column.totalTrades}
                </Typography>
              </TableCell>
              <TableCell align="right">
                <Typography variant="body2" fontWeight={700}>
                  {column.totalTrades > 0 ? '100%' : '—'}
                </Typography>
              </TableCell>
              <TableCell align="right">—</TableCell>
            </TableRow>
            {column.metrics.map((m) => (
              <TableRow key={m.label} hover>
                <TableCell>
                  <Typography variant="body2">{m.label}</Typography>
                </TableCell>
                <TableCell align="right">
                  <Typography variant="body2" fontWeight={600}>
                    {m.count}
                  </Typography>
                </TableCell>
                <TableCell align="right">{formatPct(m.pct)}</TableCell>
                <TableCell align="right">
                  <Typography variant="body2" color="text.secondary">
                    {formatDaysCell(m.days)}
                  </Typography>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
}

function DashboardLookbackToolbar({
  period,
  onPeriodChange,
}: {
  period: DashboardLookbackPeriod;
  onPeriodChange: (p: DashboardLookbackPeriod) => void;
}) {
  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      value={period}
      onChange={(_, v: DashboardLookbackPeriod | null) => v && onPeriodChange(v)}
    >
      {LOOKBACK_OPTIONS.map((opt) => (
        <ToggleButton key={opt.value} value={opt.value}>
          {opt.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

function SignalPullbackDashboard({
  data,
  periodLabel,
}: {
  data: SignalPullbackComparison;
  periodLabel: string;
}) {
  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Pie charts and counts use trades whose <strong>buy date</strong> falls in {periodLabel.toLowerCase()}.
      </Typography>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
          gap: 2,
        }}
      >
        <BuyPathColumnPanel column={data.signalBuys} accent="success" periodLabel={periodLabel} />
        <BuyPathColumnPanel column={data.pullbackBuys} accent="warning" periodLabel={periodLabel} />
      </Box>
    </Box>
  );
}

function MetricTable({
  title,
  subtitle,
  rows,
  accent,
  pctColumnLabel = '% of Total',
  useBranchPct = false,
}: {
  title: string;
  subtitle: string;
  rows: DashboardMetricRow[];
  accent: 'success' | 'warning' | 'neutral';
  pctColumnLabel?: string;
  useBranchPct?: boolean;
}) {
  const headerBg =
    accent === 'success'
      ? 'rgba(46, 125, 50, 0.08)'
      : accent === 'warning'
        ? 'rgba(237, 108, 2, 0.08)'
        : 'action.hover';

  return (
    <Paper sx={{ height: '100%', overflow: 'hidden' }}>
      <Box sx={{ px: 2, pt: 2, pb: 1, bgcolor: headerBg }}>
        <Typography variant="subtitle1" fontWeight={700}>
          {title}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {subtitle}
        </Typography>
      </Box>
      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 600 }}>Metric</TableCell>
              <TableCell align="right" sx={{ fontWeight: 600, width: 80 }}>
                Count
              </TableCell>
              <TableCell align="right" sx={{ fontWeight: 600, width: 100 }}>
                {pctColumnLabel}
              </TableCell>
              <TableCell align="right" sx={{ fontWeight: 600, minWidth: 160 }}>
                Days (min · avg · max)
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.label} hover>
                <TableCell>
                  <Typography variant="body2" fontWeight={row.label.includes('universe') ? 600 : 400}>
                    {row.label}
                  </Typography>
                  {row.note && (
                    <Typography variant="caption" color="text.secondary" display="block">
                      {row.note}
                    </Typography>
                  )}
                </TableCell>
                <TableCell align="right">
                  <Typography variant="body2" fontWeight={600}>
                    {row.count}
                  </Typography>
                </TableCell>
                <TableCell align="right">
                  {formatPct(useBranchPct ? row.pctOfBranch : row.pctOfTotal)}
                </TableCell>
                <TableCell align="right">
                  <Typography variant="body2" color="text.secondary">
                    {formatDaysCell(row.days)}
                  </Typography>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
}

export default function InvestorDashboard({
  jobId,
  data,
  results,
  config,
}: {
  jobId: string;
  data: InvestorDashboardData;
  results: TradeResult[];
  config: BacktestConfig;
}) {
  const [lookback, setLookback] = useState<DashboardLookbackPeriod>('all');
  const [downloadingMonthly, setDownloadingMonthly] = useState(false);
  const { isExporting } = useDashboardExport();
  const periodLabel = lookbackPeriodLabel(lookback);

  const filteredResults = useMemo(
    () => filterTradesByBuyLookback(results, lookback),
    [results, lookback]
  );

  const baseMonthlyActivity = useMemo(
    () => buildMonthlyActivityChartData(filteredResults),
    [filteredResults]
  );

  const signalPullback = useMemo(
    () => buildSignalPullbackComparison(filteredResults),
    [filteredResults]
  );

  const monthlyActivity = useMemo(
    () => expandMonthlyActivityToFullRange(baseMonthlyActivity, null),
    [baseMonthlyActivity]
  );

  return (
    <Box>
      {!isExporting && (
      <Stack direction="row" justifyContent="flex-end" spacing={1} sx={{ mb: 1.5 }} flexWrap="wrap" useFlexGap>
        <Button
          component="a"
          href={getSignalPullbackExcelUrl(jobId)}
          variant="outlined"
          size="small"
          startIcon={<DownloadIcon />}
        >
          Download All Trades Excel (Signal + Pullbacks)
        </Button>
        <Button
          component="a"
          href={getMomChangeExcelUrl(jobId)}
          variant="outlined"
          size="small"
          color="secondary"
          startIcon={<DownloadIcon />}
        >
          Download MoM Change Excel (Signal + Pullbacks)
        </Button>
      </Stack>
      )}

      <Box sx={{ mb: 3 }}>
        <ThreeBandDashboard results={results} config={config} />
      </Box>

      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'stretch', sm: 'center' }}
        spacing={1.5}
        sx={{ mb: 2 }}
      >
        <Typography variant="body2" color="text.secondary">
          Activity charts use trades whose <strong>buy date</strong> falls in {periodLabel.toLowerCase()}.
        </Typography>
        {!isExporting && <DashboardLookbackToolbar period={lookback} onPeriodChange={setLookback} />}
      </Stack>

      <Box sx={{ mb: 3 }}>
        <MonthlyActivityChart
          data={monthlyActivity}
          downloading={downloadingMonthly}
          onDownloadExcel={
            isExporting
              ? undefined
              : () => {
            setDownloadingMonthly(true);
            const exportRows: MonthlyActivityChartRow[] = monthlyActivity.map((row) => ({
              month: row.month,
              sortKey: row.sortKey,
              buyCount: row.buyCount,
              pullbackCount: row.pullbackCount,
              exitCount: row.exitCount,
              runningActive: row.runningActive,
            }));
            void downloadMonthlyActivityExcel(exportRows).finally(() =>
              setDownloadingMonthly(false)
            );
          }}
        />
      </Box>

      {signalPullback ? (
        <SignalPullbackDashboard data={signalPullback} periodLabel={periodLabel} />
      ) : (
        <MetricTable
          title="Overview — Hit Sequence"
          subtitle="Risk/reward split across the full universe"
          rows={data.overview}
          accent="neutral"
        />
      )}

      {data.errors.length > 0 && (
        <Paper sx={{ mt: 2, p: 2, borderLeft: 4, borderColor: 'error.main' }}>
          <Typography variant="subtitle1" fontWeight={700} gutterBottom>
            Data errors ({data.errors.length})
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            Symbols that could not be loaded from NSE or BSE. Re-run after a short wait if
            rate-limited.
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {data.errors.map((e) => (
              <Chip
                key={e.symbol}
                label={`${e.symbol}: ${e.message}`}
                size="small"
                color="error"
                variant="outlined"
              />
            ))}
          </Box>
        </Paper>
      )}
    </Box>
  );
}
