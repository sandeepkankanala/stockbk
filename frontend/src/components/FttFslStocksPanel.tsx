import { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Collapse,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import type { TradeResult } from '../types';
import {
  buildDaysToPullbackList,
  buildFslStockList,
  buildFttStockList,
  buildSlAfterPullbackFromPullbackList,
  buildSlTillDateStockList,
  buildTargetAfterFslList,
  buildTargetAfterPullbackFromPullbackList,
  computeDaysBuckets,
  computeHitDaysStats,
  computeMpPctStats,
  computePctFallStats,
  daysFromHitRows,
  type DaysBucketStats,
  type HitDaysStats,
  type HitStockRow,
  type PctFallStats,
} from '../utils/fttFslStockLists';
import { useDashboardExport } from '../context/DashboardExportContext';

type SortKey = keyof HitStockRow;
type SortDir = 'asc' | 'desc';

function rowKey(row: HitStockRow): string {
  return `${row.symbol}|${row.buyDate}`;
}

function compareRows(a: HitStockRow, b: HitStockRow, key: SortKey, dir: SortDir): number {
  const mul = dir === 'asc' ? 1 : -1;
  if (
    key === 'days' ||
    key === 'pctFall' ||
    key === 'mpPct' ||
    key === 'mpPrice' ||
    key === 'pctChgMb' ||
    key === 'signalLowToHighPct' ||
    key === 'signalOpenToClosePct'
  ) {
    const av = a[key] ?? (dir === 'asc' ? Infinity : -Infinity);
    const bv = b[key] ?? (dir === 'asc' ? Infinity : -Infinity);
    return (av - bv) * mul;
  }
  if (key === 'niftyAboveEma50' || key === 'niftyAboveEma200') {
    const rank = (v: boolean | null) => (v == null ? 2 : v ? 0 : 1);
    return (rank(a[key]) - rank(b[key])) * mul;
  }
  return String(a[key]).localeCompare(String(b[key])) * mul;
}

function formatPctStats(stats: PctFallStats): string {
  if (stats.count === 0) return '—';
  return `min ${stats.min}% · avg ${stats.avg}% · max ${stats.max}%`;
}

function formatDaysStats(stats: HitDaysStats): string {
  if (stats.count === 0) return '—';
  return `min ${stats.min} · avg ${stats.avg} · max ${stats.max} days`;
}

function PctMetricStatsCard({
  title,
  label,
  stats,
}: {
  title: string;
  label: string;
  stats: PctFallStats;
}) {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: 1.5,
        mb: 1.5,
        bgcolor: 'background.default',
        borderColor: 'divider',
      }}
    >
      <Typography variant="subtitle2" fontWeight={700} gutterBottom>
        {title}
      </Typography>
      <Typography variant="body2" fontWeight={600} sx={{ mb: 0.75 }}>
        {label}: {formatPctStats(stats)}
        {stats.count > 0 && (
          <Typography component="span" variant="body2" fontWeight={400} color="text.secondary">
            {' '}
            ({stats.count} with data)
          </Typography>
        )}
      </Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
        <Typography variant="caption" color="text.secondary">
          ≤10%: <strong>{stats.buckets.lte10}</strong>
        </Typography>
        <Typography variant="caption" color="text.secondary">
          &gt;10% to ≤20%: <strong>{stats.buckets.between10And20}</strong>
        </Typography>
        <Typography variant="caption" color="text.secondary">
          &gt;20%: <strong>{stats.buckets.gt20}</strong>
        </Typography>
      </Box>
    </Paper>
  );
}

function HitDaysStatsCard({ title, stats }: { title: string; stats: HitDaysStats }) {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: 1.5,
        mb: 1.5,
        bgcolor: 'background.default',
        borderColor: 'divider',
      }}
    >
      <Typography variant="subtitle2" fontWeight={700} gutterBottom>
        {title}
      </Typography>
      <Typography variant="body2" fontWeight={600}>
        Buy to hit: {formatDaysStats(stats)}
        {stats.count > 0 && (
          <Typography component="span" variant="body2" fontWeight={400} color="text.secondary">
            {' '}
            ({stats.count} trades)
          </Typography>
        )}
      </Typography>
    </Paper>
  );
}

function DaysBucketCard({
  title,
  subtitle,
  stats,
}: {
  title: string;
  subtitle: string;
  stats: DaysBucketStats;
}) {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: 1.5,
        mb: 1.5,
        bgcolor: 'background.default',
        borderColor: 'divider',
      }}
    >
      <Typography variant="subtitle2" fontWeight={700} gutterBottom>
        {title}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        {subtitle}
        {stats.total > 0 && (
          <Typography component="span" variant="body2" color="text.secondary">
            {' '}
            · {stats.total} stocks
          </Typography>
        )}
      </Typography>
      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 700 }}>Days count</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700 }}>
                Number of stocks
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {stats.buckets.map((b) => (
              <TableRow key={b.label}>
                <TableCell>{b.label}</TableCell>
                <TableCell align="right" sx={{ fontWeight: 600 }}>
                  {b.count}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
}

function SortableStockTable({
  rows,
  showPctFall = false,
  showMpPct = false,
  showNiftyEmaOnHit = false,
}: {
  rows: HitStockRow[];
  showPctFall?: boolean;
  showMpPct?: boolean;
  showNiftyEmaOnHit?: boolean;
}) {
  const [sortKey, setSortKey] = useState<SortKey>('buyDate');
  const [sortDir, setSortDir] = useState<SortDir>('asc');

  const sortedRows = useMemo(
    () => [...rows].sort((a, b) => compareRows(a, b, sortKey, sortDir)),
    [rows, sortKey, sortDir]
  );

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const columns: Array<{ key: SortKey; label: string; align?: 'right' }> = [
    { key: 'symbol', label: 'Stock' },
    { key: 'buyDate', label: 'Buy Date' },
    { key: 'hitDate', label: 'Hit Date' },
    { key: 'signalLowToHighPct', label: '%chg L→H (sig mo)', align: 'right' },
    { key: 'signalOpenToClosePct', label: '%chg O→C (sig mo)', align: 'right' },
  ];
  if (showNiftyEmaOnHit) {
    columns.push(
      { key: 'niftyAboveEma50', label: 'Nifty > 50EMA' },
      { key: 'niftyAboveEma200', label: 'Nifty > 200EMA' }
    );
  }
  columns.push(
    { key: 'days', label: 'Days', align: 'right' },
    { key: 'mpPrice', label: 'MP Price', align: 'right' },
    { key: 'pctChgMb', label: '%chgmb', align: 'right' }
  );
  if (showPctFall) {
    columns.push({ key: 'pctFall', label: '% Fall', align: 'right' });
  }
  if (showMpPct) {
    columns.push({ key: 'mpPct', label: 'MP%', align: 'right' });
  }

  if (rows.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        No stocks in this category.
      </Typography>
    );
  }

  const yesNo = (v: boolean | null) => (v == null ? '—' : v ? 'YES' : 'NO');
  const fmtPct = (v: number | null) =>
    v == null ? '—' : `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`;

  return (
    <TableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>
            {columns.map((col) => (
              <TableCell key={col.key} align={col.align} sortDirection={sortKey === col.key ? sortDir : false}>
                <TableSortLabel
                  active={sortKey === col.key}
                  direction={sortKey === col.key ? sortDir : 'asc'}
                  onClick={() => handleSort(col.key)}
                >
                  {col.label}
                </TableSortLabel>
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {sortedRows.map((row) => (
            <TableRow key={`${row.symbol}-${row.buyDate}-${row.hitDate}`} hover>
              <TableCell>{row.symbol}</TableCell>
              <TableCell>{row.buyDate}</TableCell>
              <TableCell>{row.hitDate}</TableCell>
              <TableCell align="right" sx={{ fontWeight: 600 }}>
                {fmtPct(row.signalLowToHighPct)}
              </TableCell>
              <TableCell
                align="right"
                sx={{
                  fontWeight: 600,
                  color:
                    row.signalOpenToClosePct == null
                      ? 'text.secondary'
                      : row.signalOpenToClosePct >= 0
                        ? 'success.main'
                        : 'error.main',
                }}
              >
                {fmtPct(row.signalOpenToClosePct)}
              </TableCell>
              {showNiftyEmaOnHit && (
                <>
                  <TableCell
                    sx={{
                      fontWeight: 700,
                      color:
                        row.niftyAboveEma50 == null
                          ? 'text.secondary'
                          : row.niftyAboveEma50
                            ? 'success.main'
                            : 'error.main',
                    }}
                  >
                    {yesNo(row.niftyAboveEma50)}
                  </TableCell>
                  <TableCell
                    sx={{
                      fontWeight: 700,
                      color:
                        row.niftyAboveEma200 == null
                          ? 'text.secondary'
                          : row.niftyAboveEma200
                            ? 'success.main'
                            : 'error.main',
                    }}
                  >
                    {yesNo(row.niftyAboveEma200)}
                  </TableCell>
                </>
              )}
              <TableCell align="right">{row.days}</TableCell>
              <TableCell align="right">
                {row.mpPrice != null ? row.mpPrice.toFixed(2) : '—'}
              </TableCell>
              <TableCell
                align="right"
                sx={{
                  fontWeight: 600,
                  color:
                    row.pctChgMb == null
                      ? 'text.secondary'
                      : row.pctChgMb >= 0
                        ? 'success.main'
                        : 'error.main',
                }}
              >
                {row.pctChgMb != null
                  ? `${row.pctChgMb >= 0 ? '+' : ''}${row.pctChgMb.toFixed(2)}%`
                  : '—'}
              </TableCell>
              {showPctFall && (
                <TableCell
                  align="right"
                  sx={{
                    fontWeight: 600,
                    color: row.pctFall != null && row.pctFall > 10 ? 'warning.main' : 'inherit',
                  }}
                >
                  {row.pctFall != null ? `${row.pctFall}%` : '—'}
                </TableCell>
              )}
              {showMpPct && (
                <TableCell
                  align="right"
                  sx={{
                    fontWeight: 600,
                    color: row.mpPct != null && row.mpPct > 10 ? 'warning.main' : 'inherit',
                  }}
                >
                  {row.mpPct != null ? `${row.mpPct}%` : '—'}
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function StockListSection({
  title,
  subtitle,
  rows,
  borderColor,
  daysStats,
  daysCardTitle,
  daysBuckets,
  pctFallStats,
  pctFallCardTitle,
  mpPctStats,
  mpPctCardTitle,
  showPctFall = false,
  showMpPct = false,
  children,
}: {
  title: string;
  subtitle: string;
  rows: HitStockRow[];
  borderColor: string;
  daysStats?: HitDaysStats;
  daysCardTitle?: string;
  daysBuckets?: Array<{ title: string; subtitle: string; stats: DaysBucketStats }>;
  pctFallStats?: PctFallStats;
  pctFallCardTitle?: string;
  mpPctStats?: PctFallStats;
  mpPctCardTitle?: string;
  showPctFall?: boolean;
  showMpPct?: boolean;
  children?: React.ReactNode;
}) {
  const { forceExpanded, isExporting } = useDashboardExport();
  const [open, setOpen] = useState(false);
  const expanded = forceExpanded || open;
  const count = rows.length;

  return (
    <Paper variant="outlined" sx={{ borderLeft: 4, borderColor, overflow: 'hidden' }}>
      <Box
        sx={{
          px: 2,
          py: 1.5,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          flexWrap: 'wrap',
        }}
      >
        <Box>
          <Typography variant="subtitle1" fontWeight={700}>
            {title} ({count})
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {subtitle}
          </Typography>
        </Box>
        {!isExporting && (
          <Button
            size="small"
            variant="outlined"
            onClick={() => setOpen((v) => !v)}
            endIcon={open ? <ExpandLessIcon /> : <ExpandMoreIcon />}
            disabled={count === 0 && !children}
          >
            {open ? 'Hide' : 'Show'}
          </Button>
        )}
      </Box>

      <Collapse in={expanded}>
        <Box sx={{ px: 2, pb: 2 }}>
          {daysStats && daysCardTitle && <HitDaysStatsCard title={daysCardTitle} stats={daysStats} />}
          {daysBuckets?.map((b) => (
            <DaysBucketCard key={b.title} title={b.title} subtitle={b.subtitle} stats={b.stats} />
          ))}
          {pctFallStats && pctFallCardTitle && (
            <PctMetricStatsCard
              title={pctFallCardTitle}
              label="% fall from monthly 50 EMA (before hit)"
              stats={pctFallStats}
            />
          )}
          {mpPctStats && mpPctCardTitle && (
            <PctMetricStatsCard
              title={mpPctCardTitle}
              label="MP% fall from ATH/LOW midpoint (before hit)"
              stats={mpPctStats}
            />
          )}
          {children ?? <SortableStockTable rows={rows} showPctFall={showPctFall} showMpPct={showMpPct} />}
        </Box>
      </Collapse>
    </Paper>
  );
}

export default function FttFslStocksPanel({ results }: { results: TradeResult[] }) {
  const fttRows = buildFttStockList(results);
  const fslRows = buildFslStockList(results);
  const slTillDateRows = buildSlTillDateStockList(results);
  const targetAfterFslRows = buildTargetAfterFslList(results);
  const daysToPullbackRows = buildDaysToPullbackList(results);
  const targetAfterPbRows = buildTargetAfterPullbackFromPullbackList(results);
  const slAfterPbRows = buildSlAfterPullbackFromPullbackList(results);

  const fttDaysStats = useMemo(() => computeHitDaysStats(fttRows), [fttRows]);
  const fslDaysStats = useMemo(() => computeHitDaysStats(fslRows), [fslRows]);
  const fttPctFallStats = useMemo(() => computePctFallStats(fttRows), [fttRows]);
  const fslPctFallStats = useMemo(() => computePctFallStats(fslRows), [fslRows]);
  const fttMpPctStats = useMemo(() => computeMpPctStats(fttRows), [fttRows]);
  const fslMpPctStats = useMemo(() => computeMpPctStats(fslRows), [fslRows]);

  const fttDaysBuckets = useMemo(
    () => computeDaysBuckets(daysFromHitRows(fttRows)),
    [fttRows]
  );
  const fslDaysBuckets = useMemo(
    () => computeDaysBuckets(daysFromHitRows(fslRows)),
    [fslRows]
  );
  const fslToTargetDaysBuckets = useMemo(
    () => computeDaysBuckets(daysFromHitRows(targetAfterFslRows)),
    [targetAfterFslRows]
  );
  const daysToPullbackBuckets = useMemo(
    () => computeDaysBuckets(daysFromHitRows(daysToPullbackRows)),
    [daysToPullbackRows]
  );
  const pbToTargetDaysBuckets = useMemo(
    () => computeDaysBuckets(daysFromHitRows(targetAfterPbRows)),
    [targetAfterPbRows]
  );
  const pbToSlDaysBuckets = useMemo(
    () => computeDaysBuckets(daysFromHitRows(slAfterPbRows)),
    [slAfterPbRows]
  );

  const fslKeys = useMemo(() => new Set(fslRows.map(rowKey)), [fslRows]);
  const otherTillDate = useMemo(
    () => slTillDateRows.filter((row) => !fslKeys.has(rowKey(row))),
    [slTillDateRows, fslKeys]
  );

  const pullbackCount = daysToPullbackRows.length;

  if (fttRows.length === 0 && slTillDateRows.length === 0 && pullbackCount === 0) {
    return null;
  }

  return (
    <Box sx={{ mb: 3 }}>
      <Typography variant="h6" gutterBottom>
        FTT / SL Stock Lists
      </Typography>
      <Stack spacing={1.5}>
        <StockListSection
          title="FTT Stocks"
          subtitle="First time target hit after buy — % Fall = max % below monthly 50 EMA; MP% = max % below ATH/LOW midpoint (ATH before signal, LOW between ATH and signal, midpoint = (ATH+LOW)/2)"
          rows={fttRows}
          borderColor="success.main"
          showPctFall
          showMpPct
          daysStats={fttDaysStats}
          daysCardTitle="FTT — days to target"
          daysBuckets={[
            {
              title: 'FTT — days to target (buckets)',
              subtitle: 'Number of days it took to reach target',
              stats: fttDaysBuckets,
            },
          ]}
          pctFallStats={fttPctFallStats}
          pctFallCardTitle="FTT — fall from monthly 50 EMA"
          mpPctStats={fttMpPctStats}
          mpPctCardTitle="FTT — fall from midpoint (MP%)"
        />

        <StockListSection
          title="Till Date Stocks Hit SL After Buy"
          subtitle="Stop loss touched at any point after buy — on hit date: Nifty 50 above daily 50EMA / 200EMA (YES/NO). FSL listed as a separate section below"
          rows={slTillDateRows}
          borderColor="warning.main"
        >
          <Stack spacing={2}>
            <Box>
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.5 }}>
                FSL Stocks ({fslRows.length})
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                First stop loss hit after buy — % Fall = max % below monthly 50 EMA; MP% = max % below
                ATH/LOW midpoint from buy until SL. Nifty columns use SL hit date.
              </Typography>
              <HitDaysStatsCard title="FSL — days to stop loss" stats={fslDaysStats} />
              <DaysBucketCard
                title="FSL — days to FSL (buckets)"
                subtitle="Number of days it took to touch FSL"
                stats={fslDaysBuckets}
              />
              <DaysBucketCard
                title="FSL → Target — days after FSL (buckets)"
                subtitle="From FSL date, number of days to touch target"
                stats={fslToTargetDaysBuckets}
              />
              <PctMetricStatsCard
                title="FSL — fall from monthly 50 EMA"
                label="% fall from monthly 50 EMA (before hit)"
                stats={fslPctFallStats}
              />
              <PctMetricStatsCard
                title="FSL — fall from midpoint (MP%)"
                label="MP% fall from ATH/LOW midpoint (before hit)"
                stats={fslMpPctStats}
              />
              <SortableStockTable rows={fslRows} showPctFall showMpPct showNiftyEmaOnHit />
            </Box>
            <Box>
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.5 }}>
                Other SL Till Date ({otherTillDate.length})
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                Stop loss hit after buy, but not as the first hit (e.g. after FTT). Nifty columns use SL
                hit date.
              </Typography>
              <SortableStockTable rows={otherTillDate} showNiftyEmaOnHit />
            </Box>
          </Stack>
        </StockListSection>

        <StockListSection
          title="Pullback Stocks"
          subtitle="FTT then pullback to buy — days buckets for buy→pullback, pullback→target, and pullback→SL"
          rows={daysToPullbackRows}
          borderColor="info.main"
          daysBuckets={[
            {
              title: 'Pullback — days to pullback (buckets)',
              subtitle: 'Number of days from buy to pullback to buy',
              stats: daysToPullbackBuckets,
            },
            {
              title: 'Pullback → Target — days after pullback (buckets)',
              subtitle: 'From pullback date, number of days to touch target',
              stats: pbToTargetDaysBuckets,
            },
            {
              title: 'Pullback → SL — days after pullback (buckets)',
              subtitle: 'From pullback date, number of days to touch stop loss',
              stats: pbToSlDaysBuckets,
            },
          ]}
        >
          <Stack spacing={2}>
            <Box>
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.5 }}>
                Target after pullback ({targetAfterPbRows.length})
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                Days column = pullback date → target date
              </Typography>
              <SortableStockTable rows={targetAfterPbRows} />
            </Box>
            <Box>
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.5 }}>
                SL after pullback ({slAfterPbRows.length})
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                Days column = pullback date → SL date
              </Typography>
              <SortableStockTable rows={slAfterPbRows} />
            </Box>
          </Stack>
        </StockListSection>
      </Stack>
    </Box>
  );
}
