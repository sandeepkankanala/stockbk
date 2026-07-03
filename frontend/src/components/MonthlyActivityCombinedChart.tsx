import { useMemo } from 'react';
import { Box, Paper, Typography, Button, Stack } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MonthlyActivityChartRow } from '../utils/monthlyActivityBuilder';

const COLORS = {
  buy: '#2563eb',
  pullback: '#f97316',
  runningActive: '#16a34a',
  exit: '#dc2626',
} as const;

const SERIES = [
  { key: 'buyCount', label: 'Buy Signal Count', color: COLORS.buy },
  { key: 'pullbackCount', label: 'Pullback Buy Count', color: COLORS.pullback },
  { key: 'runningActive', label: 'Running Active Positions', color: COLORS.runningActive },
  { key: 'exitCount', label: 'Exit Count', color: COLORS.exit },
] as const;

const CHART_MARGIN = { top: 12, right: 20, left: 8, bottom: 8 } as const;

interface MonthlyActivityChartProps {
  data: MonthlyActivityChartRow[];
  title?: string;
  subtitle?: string;
  height?: number;
  onDownloadExcel?: () => void;
  downloading?: boolean;
}

function ActivityTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ dataKey?: string; value?: number }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const values = new Map(payload.map((p) => [p.dataKey, p.value]));

  return (
    <Paper
      elevation={4}
      sx={{ px: 1.75, py: 1.25, border: '1px solid', borderColor: 'divider', minWidth: 200 }}
    >
      <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.75 }}>
        {label}
      </Typography>
      {SERIES.map((series) => (
        <Box
          key={series.key}
          sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.2 }}
        >
          <Typography variant="body2" sx={{ color: series.color, fontWeight: 500 }}>
            {series.label}
          </Typography>
          <Typography variant="body2" fontWeight={600}>
            {values.get(series.key) ?? 0}
          </Typography>
        </Box>
      ))}
    </Paper>
  );
}

export default function MonthlyActivityChart({
  data,
  title = 'Monthly Buy & Exit Activity',
  subtitle = 'Buy signals, pullback buys, exits, and running active positions by month.',
  height = 360,
  onDownloadExcel,
  downloading = false,
}: MonthlyActivityChartProps) {
  const chartData = useMemo(
    () =>
      data.map((row) => ({
        month: row.month,
        buyCount: row.buyCount,
        pullbackCount: row.pullbackCount,
        exitCount: row.exitCount,
        runningActive: row.runningActive,
      })),
    [data]
  );

  if (chartData.length === 0) {
    return (
      <Paper sx={{ p: 2.5, bgcolor: '#fff', border: '1px solid', borderColor: 'divider' }}>
        <Typography variant="subtitle1" fontWeight={700} gutterBottom>
          {title}
        </Typography>
        <Box sx={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            No monthly activity in the selected period.
          </Typography>
        </Box>
      </Paper>
    );
  }

  return (
    <Paper sx={{ p: 2.5, bgcolor: '#fff', border: '1px solid', borderColor: 'divider' }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        spacing={1}
        sx={{ mb: subtitle ? 0 : 2 }}
      >
        <Typography variant="subtitle1" fontWeight={700}>
          {title}
        </Typography>
        {onDownloadExcel ? (
          <Button
            size="small"
            variant="outlined"
            startIcon={<DownloadIcon />}
            disabled={data.length === 0 || downloading}
            onClick={onDownloadExcel}
          >
            Download Excel
          </Button>
        ) : null}
      </Stack>
      {subtitle ? (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2, mt: 0.5 }}>
          {subtitle}
        </Typography>
      ) : null}

      <Box sx={{ width: '100%', height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={CHART_MARGIN} barCategoryGap="22%" barGap={6}>
            <CartesianGrid stroke="#e8edf3" strokeDasharray="4 4" vertical={false} />
            <XAxis
              dataKey="month"
              tick={{ fill: '#475569', fontSize: 11, fontWeight: 500 }}
              axisLine={{ stroke: '#94a3b8' }}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={28}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fill: '#64748b', fontSize: 12 }}
              axisLine={{ stroke: '#cbd5e1' }}
              tickLine={{ stroke: '#cbd5e1' }}
              width={48}
              label={{
                value: 'Count',
                angle: -90,
                position: 'insideLeft',
                offset: 14,
                style: { fill: '#64748b', fontSize: 12 },
              }}
            />
            <Tooltip content={<ActivityTooltip />} cursor={{ fill: 'rgba(37, 99, 235, 0.06)' }} />
            <Legend
              verticalAlign="top"
              height={36}
              iconType="circle"
              wrapperStyle={{ fontSize: 13, paddingBottom: 4 }}
            />
            <Bar
              dataKey="buyCount"
              name="Buy Signal Count"
              fill={COLORS.buy}
              radius={[6, 6, 0, 0]}
              maxBarSize={28}
            />
            <Bar
              dataKey="pullbackCount"
              name="Pullback Buy Count"
              fill={COLORS.pullback}
              radius={[6, 6, 0, 0]}
              maxBarSize={28}
            />
            <Line
              type="monotone"
              dataKey="runningActive"
              name="Running Active Positions"
              stroke={COLORS.runningActive}
              strokeWidth={2.5}
              dot={{ r: 3, fill: COLORS.runningActive, strokeWidth: 0 }}
              activeDot={{ r: 5 }}
            />
            <Line
              type="monotone"
              dataKey="exitCount"
              name="Exit Count"
              stroke={COLORS.exit}
              strokeWidth={2.5}
              dot={{ r: 3, fill: COLORS.exit, strokeWidth: 0 }}
              activeDot={{ r: 5 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </Box>
    </Paper>
  );
}
