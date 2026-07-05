import {
  Box,
  Paper,
  Typography,
  Grid,
} from '@mui/material';
import {
  ResponsiveContainer,
  ComposedChart,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceArea,
  Cell,
} from 'recharts';
import type { MarketRegime, RegimeAnalysisResponse } from '../../types';
import {
  REGIME_COLORS,
  REGIME_LABELS,
  buildRegimeSegments,
  downsampleSeries,
} from '../../utils/marketRegimeFilters';

function ChartCard({ title, children, height = 320 }: { title: string; children: React.ReactNode; height?: number }) {
  return (
    <Paper sx={{ p: 2, height: '100%' }}>
      <Typography variant="subtitle1" fontWeight={600} gutterBottom>
        {title}
      </Typography>
      <Box sx={{ width: '100%', height }}>{children}</Box>
    </Paper>
  );
}

function RegimeTimelineChart({ timeline }: { timeline: RegimeAnalysisResponse['regimeTimeline'] }) {
  const sampled = downsampleSeries(timeline, 400);
  const segments = buildRegimeSegments(timeline);
  const data = sampled.map((d) => ({ date: d.date, close: d.close, regime: d.regime }));

  return (
    <ChartCard title="Regime Timeline (NIFTY 50)">
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="date" tick={{ fontSize: 10 }} minTickGap={40} />
          <YAxis tick={{ fontSize: 11 }} domain={['auto', 'auto']} />
          <Tooltip
            formatter={(v) => [`${Number(v ?? 0).toFixed(2)}`, 'NIFTY Close']}
            labelFormatter={(l) => `Date: ${l}`}
          />
          {segments.map((seg: { start: string; end: string; regime: MarketRegime }) => (
            <ReferenceArea
              key={`${seg.start}-${seg.regime}`}
              x1={seg.start}
              x2={seg.end}
              fill={REGIME_COLORS[seg.regime]}
              fillOpacity={0.15}
              strokeOpacity={0}
            />
          ))}
          <Line type="monotone" dataKey="close" stroke="#2563eb" dot={false} strokeWidth={1.5} />
        </ComposedChart>
      </ResponsiveContainer>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mt: 1 }}>
        {(Object.keys(REGIME_COLORS) as MarketRegime[]).map((r) => (
          <Box key={r} sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Box sx={{ width: 12, height: 12, bgcolor: REGIME_COLORS[r], borderRadius: 0.5 }} />
            <Typography variant="caption">{REGIME_LABELS[r]}</Typography>
          </Box>
        ))}
      </Box>
    </ChartCard>
  );
}

function EquityByRegimeChart({
  equityByRegime,
}: {
  equityByRegime: RegimeAnalysisResponse['chartData']['equityByRegime'];
}) {
  const regimes = Object.keys(equityByRegime) as MarketRegime[];
  const maxLen = Math.max(...regimes.map((r) => equityByRegime[r].length), 0);
  const merged: Array<Record<string, string | number>> = [];
  for (let i = 0; i < maxLen; i++) {
    const row: Record<string, string | number> = { idx: i };
    for (const r of regimes) {
      const pt = equityByRegime[r][i];
      if (pt) {
        row.date = pt.date;
        row[r] = pt.value;
      }
    }
    merged.push(row);
  }

  return (
    <ChartCard title="Equity Curve by Regime">
      <ResponsiveContainer>
        <LineChart data={merged} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="date" tick={{ fontSize: 10 }} minTickGap={50} />
          <YAxis tick={{ fontSize: 11 }} />
          <Tooltip />
          <Legend />
          {regimes.map((r) => (
            <Line
              key={r}
              type="monotone"
              dataKey={r}
              name={REGIME_LABELS[r]}
              stroke={REGIME_COLORS[r]}
              dot={false}
              connectNulls
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

function PortfolioVsNiftyChart({
  data,
}: {
  data: RegimeAnalysisResponse['chartData']['portfolioVsNifty'];
}) {
  const sampled = downsampleSeries(data, 500);
  return (
    <ChartCard title="Portfolio Value vs NIFTY">
      <ResponsiveContainer>
        <LineChart data={sampled} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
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
  );
}

function DrawdownChart({ data }: { data: RegimeAnalysisResponse['chartData']['drawdownCurve'] }) {
  const sampled = downsampleSeries(data, 500);
  return (
    <ChartCard title="Drawdown Curve">
      <ResponsiveContainer>
        <LineChart data={sampled} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="date" tick={{ fontSize: 10 }} minTickGap={50} />
          <YAxis tick={{ fontSize: 11 }} unit="%" />
          <Tooltip formatter={(v) => `${Number(v ?? 0).toFixed(2)}%`} />
          <Line type="monotone" dataKey="drawdownPct" stroke="#dc2626" dot={false} fill="#fecaca" />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

function MonthlyHeatmapChart({
  data,
}: {
  data: RegimeAnalysisResponse['chartData']['monthlyHeatmap'];
}) {
  const byMonth = new Map<string, { month: string; avgReturn: number; regime: MarketRegime }>();
  for (const row of data) {
    const existing = byMonth.get(row.month);
    if (!existing) {
      byMonth.set(row.month, { month: row.month, avgReturn: row.returnPct, regime: row.regime });
    } else {
      existing.avgReturn = (existing.avgReturn + row.returnPct) / 2;
    }
  }
  const chartData = [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month));

  return (
    <ChartCard title="Monthly Return Heatmap" height={360}>
      <ResponsiveContainer>
        <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 40 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="month" tick={{ fontSize: 9 }} angle={-45} textAnchor="end" height={60} />
          <YAxis tick={{ fontSize: 11 }} unit="%" />
          <Tooltip
            formatter={(v, _n, p) => {
              const payload = p?.payload as { regime?: MarketRegime };
              return [`${Number(v ?? 0).toFixed(2)}%`, `Return (${REGIME_LABELS[payload?.regime ?? 'SIDEWAYS']})`];
            }}
          />
          <Bar dataKey="avgReturn" name="Avg Return">
            {chartData.map((entry) => (
              <Cell key={entry.month} fill={REGIME_COLORS[entry.regime]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

function CashUtilizationChart({
  data,
}: {
  data: RegimeAnalysisResponse['chartData']['cashUtilization'];
}) {
  const sampled = downsampleSeries(data, 500);
  return (
    <ChartCard title="Cash Utilization">
      <ResponsiveContainer>
        <LineChart data={sampled} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="date" tick={{ fontSize: 10 }} minTickGap={50} />
          <YAxis tick={{ fontSize: 11 }} unit="%" domain={[0, 100]} />
          <Tooltip formatter={(v) => `${Number(v ?? 0).toFixed(1)}%`} />
          <Line type="monotone" dataKey="utilizationPct" stroke="#7c3aed" dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

function ActivePositionsChart({
  data,
}: {
  data: RegimeAnalysisResponse['chartData']['activePositions'];
}) {
  const sampled = downsampleSeries(data, 500);
  return (
    <ChartCard title="Active Positions">
      <ResponsiveContainer>
        <LineChart data={sampled} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="date" tick={{ fontSize: 10 }} minTickGap={50} />
          <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
          <Tooltip />
          <Line type="stepAfter" dataKey="count" stroke="#0ea5e9" dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

function WinRateByRegimeChart({
  data,
}: {
  data: RegimeAnalysisResponse['chartData']['winRateByRegime'];
}) {
  const chartData = data.map((d: { regime: MarketRegime; winRatePct: number }) => ({
    regime: REGIME_LABELS[d.regime],
    winRatePct: d.winRatePct,
    fill: REGIME_COLORS[d.regime],
  }));
  return (
    <ChartCard title="Win Rate by Regime">
      <ResponsiveContainer>
        <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="regime" />
          <YAxis unit="%" domain={[0, 100]} />
          <Tooltip formatter={(v) => `${Number(v ?? 0).toFixed(1)}%`} />
          <Bar dataKey="winRatePct" name="Win Rate">
            {chartData.map((entry: { regime: string; fill: string }) => (
              <Cell key={entry.regime} fill={entry.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

function ProfitFactorByRegimeChart({
  data,
}: {
  data: RegimeAnalysisResponse['chartData']['profitFactorByRegime'];
}) {
  const chartData = data.map((d: { regime: MarketRegime; profitFactor: number }) => ({
    regime: REGIME_LABELS[d.regime],
    profitFactor: d.profitFactor,
    fill: REGIME_COLORS[d.regime],
  }));
  return (
    <ChartCard title="Profit Factor by Regime">
      <ResponsiveContainer>
        <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="regime" />
          <YAxis />
          <Tooltip formatter={(v) => Number(v ?? 0).toFixed(2)} />
          <Bar dataKey="profitFactor" name="Profit Factor">
            {chartData.map((entry: { regime: string; fill: string }) => (
              <Cell key={entry.regime} fill={entry.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

function HoldingPeriodChart({
  data,
}: {
  data: RegimeAnalysisResponse['chartData']['holdingPeriodDistribution'];
}) {
  const order = ['0-30d', '31-90d', '91-180d', '180d+'];
  const chartData = order.map((bucket) => ({
    bucket,
    count: data.find((d: { bucket: string; count: number }) => d.bucket === bucket)?.count ?? 0,
  }));
  return (
    <ChartCard title="Holding Period Distribution">
      <ResponsiveContainer>
        <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="bucket" />
          <YAxis allowDecimals={false} />
          <Tooltip />
          <Bar dataKey="count" fill="#64748b" name="Trades" />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export default function RegimeCharts({ analysis }: { analysis: RegimeAnalysisResponse }) {
  const { chartData } = analysis;
  return (
    <Grid container spacing={2}>
      <Grid item xs={12}>
        <RegimeTimelineChart timeline={analysis.regimeTimeline} />
      </Grid>
      <Grid item xs={12} md={6}>
        <EquityByRegimeChart equityByRegime={chartData.equityByRegime} />
      </Grid>
      <Grid item xs={12} md={6}>
        <PortfolioVsNiftyChart data={chartData.portfolioVsNifty} />
      </Grid>
      <Grid item xs={12} md={6}>
        <DrawdownChart data={chartData.drawdownCurve} />
      </Grid>
      <Grid item xs={12} md={6}>
        <MonthlyHeatmapChart data={chartData.monthlyHeatmap} />
      </Grid>
      <Grid item xs={12} md={6}>
        <CashUtilizationChart data={chartData.cashUtilization} />
      </Grid>
      <Grid item xs={12} md={6}>
        <ActivePositionsChart data={chartData.activePositions} />
      </Grid>
      <Grid item xs={12} md={4}>
        <WinRateByRegimeChart data={chartData.winRateByRegime} />
      </Grid>
      <Grid item xs={12} md={4}>
        <ProfitFactorByRegimeChart data={chartData.profitFactorByRegime} />
      </Grid>
      <Grid item xs={12} md={4}>
        <HoldingPeriodChart data={chartData.holdingPeriodDistribution} />
      </Grid>
    </Grid>
  );
}
