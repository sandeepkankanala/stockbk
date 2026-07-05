import { Box, Paper, Typography, Grid } from '@mui/material';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import type { RegimeAnalysisResponse } from '../../types';
import { downsampleSeries } from '../../utils/marketRegimeFilters';

function ChartCard({ title, children, height = 280 }: { title: string; children: React.ReactNode; height?: number }) {
  return (
    <Paper sx={{ p: 2, height: '100%' }}>
      <Typography variant="subtitle1" fontWeight={600} gutterBottom>
        {title}
      </Typography>
      <Box sx={{ width: '100%', height }}>{children}</Box>
    </Paper>
  );
}

export default function PortfolioAnalyticsCharts({
  chartData,
}: {
  chartData: RegimeAnalysisResponse['chartData'];
}) {
  const activePositions = downsampleSeries(chartData.activePositions, 400);
  const portfolioVsNifty = downsampleSeries(chartData.portfolioVsNifty, 400);

  return (
    <Grid container spacing={2}>
      <Grid item xs={12} md={6}>
        <ChartCard title="Portfolio Activity">
          <ResponsiveContainer>
            <LineChart data={activePositions} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} minTickGap={50} />
              <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
              <Tooltip />
              <Line type="stepAfter" dataKey="count" name="Active Positions" stroke="#0ea5e9" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </Grid>
      <Grid item xs={12} md={6}>
        <ChartCard title="Portfolio vs NIFTY">
          <ResponsiveContainer>
            <LineChart data={portfolioVsNifty} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} minTickGap={50} />
              <YAxis tick={{ fontSize: 11 }} unit="%" />
              <Tooltip formatter={(v) => `${Number(v ?? 0).toFixed(2)}%`} />
              <Legend />
              <Line type="monotone" dataKey="niftyPct" name="NIFTY" stroke="#6366f1" dot={false} />
              <Line type="monotone" dataKey="portfolioPct" name="Portfolio" stroke="#059669" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </Grid>
    </Grid>
  );
}
