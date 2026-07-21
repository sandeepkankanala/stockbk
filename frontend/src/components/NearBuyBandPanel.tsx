import { useMemo, useState } from 'react';
import {
  Box,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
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
import type { TradeResult } from '../types';
import { formatPercent } from '../utils/formatters';
import {
  getTop10NearBuyBand,
  returnAtMonthsFromBuy,
  type NearBuyBandSort,
} from '../utils/nearBuyBand';
import { useDashboardExport } from '../context/DashboardExportContext';

const SORT_OPTIONS: { value: NearBuyBandSort; label: string }[] = [
  { value: 'nearest', label: 'Nearest to ± band' },
  { value: 'pctAsc', label: '% from buy — lowest first' },
  { value: 'pctDesc', label: '% from buy — highest first' },
];

interface NearBuyBandPanelProps {
  results: TradeResult[];
  plusPct: number;
  minusPct: number;
}

export default function NearBuyBandPanel({ results, plusPct, minusPct }: NearBuyBandPanelProps) {
  const [sort, setSort] = useState<NearBuyBandSort>('nearest');
  const { isExporting } = useDashboardExport();

  const top10 = useMemo(
    () => getTop10NearBuyBand(results, plusPct, minusPct, sort),
    [results, plusPct, minusPct, sort]
  );

  const handlePctSort = () => {
    setSort((prev) => (prev === 'pctAsc' ? 'pctDesc' : 'pctAsc'));
  };

  if (top10.length === 0) return null;

  const pctSortActive = sort === 'pctAsc' || sort === 'pctDesc';
  const pctSortDirection = sort === 'pctAsc' ? 'asc' : 'desc';

  const pctColor = (value: number | null) => {
    if (value == null) return 'text.secondary';
    return value >= 0 ? 'success.main' : 'error.main';
  };

  return (
    <Paper sx={{ p: 2, mb: 3 }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'stretch', sm: 'flex-start' }}
        spacing={2}
        sx={{ mb: 2 }}
      >
        <Box>
          <Typography variant="h6" gutterBottom>
            Top 10 — Nearest to +{plusPct}% / -{minusPct}% from Buy Price
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Latest close vs month-high buy price. Default: closest to +{plusPct}% or -{minusPct}%
            band.
          </Typography>
        </Box>
        {!isExporting && (
        <FormControl size="small" sx={{ minWidth: 220 }}>
          <InputLabel id="near-buy-sort-label">Sort</InputLabel>
          <Select
            labelId="near-buy-sort-label"
            label="Sort"
            value={sort}
            onChange={(e) => setSort(e.target.value as NearBuyBandSort)}
          >
            {SORT_OPTIONS.map((opt) => (
              <MenuItem key={opt.value} value={opt.value}>
                {opt.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        )}
      </Stack>

      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>#</TableCell>
              <TableCell>Symbol</TableCell>
              <TableCell align="right">Buy Price</TableCell>
              <TableCell align="right">Latest Close</TableCell>
              <TableCell align="right" sortDirection={pctSortActive ? pctSortDirection : false}>
                <TableSortLabel
                  active={pctSortActive}
                  direction={pctSortActive ? pctSortDirection : 'asc'}
                  onClick={handlePctSort}
                >
                  % From Buy
                </TableSortLabel>
              </TableCell>
              <TableCell align="right">6M Return</TableCell>
              <TableCell align="right">1Y Return</TableCell>
              <TableCell>Result</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {top10.map((row, i) => {
              const return6m = returnAtMonthsFromBuy(row, 6);
              const return12m = returnAtMonthsFromBuy(row, 12);
              return (
              <TableRow key={`${row.symbol}-${row.minDate}`} hover>
                <TableCell>{i + 1}</TableCell>
                <TableCell>{row.symbol}</TableCell>
                <TableCell align="right">{row.buyPrice?.toFixed(2)}</TableCell>
                <TableCell align="right">{row.latestClosePrice?.toFixed(2)}</TableCell>
                <TableCell align="right">
                  {row.pctFromBuyPrice != null ? formatPercent(row.pctFromBuyPrice) : '—'}
                </TableCell>
                <TableCell align="right" sx={{ color: pctColor(return6m) }}>
                  {return6m != null ? formatPercent(return6m) : '—'}
                </TableCell>
                <TableCell align="right" sx={{ color: pctColor(return12m) }}>
                  {return12m != null ? formatPercent(return12m) : '—'}
                </TableCell>
                <TableCell>{row.result}</TableCell>
              </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
}
