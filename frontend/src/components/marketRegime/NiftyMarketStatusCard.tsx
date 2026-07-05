import { Box, Grid, Paper, Typography, Chip, CircularProgress } from '@mui/material';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import TrendingFlatIcon from '@mui/icons-material/TrendingFlat';
import type { NiftyMarketStatus } from '../../types';
import { REGIME_COLORS, REGIME_LABELS } from '../../utils/marketRegimeFilters';
import { formatDisplayDate, formatPrice } from '../../utils/portfolioAnalyticsUtils';

const REGIME_FULL_LABELS: Record<NiftyMarketStatus['currentRegime'], string> = {
  BULL: 'Bull Market',
  BEAR: 'Bear Market',
  SIDEWAYS: 'Sideways Market',
  RECOVERY: 'Recovery Market',
};

function StatusRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.75 }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="body2" fontWeight={600} textAlign="right">
        {value}
      </Typography>
    </Box>
  );
}

function EmaTrendLabel({ trend }: { trend: NiftyMarketStatus['emaTrend'] }) {
  if (trend === 'RISING') {
    return (
      <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
        <TrendingUpIcon fontSize="small" color="success" /> Rising
      </Box>
    );
  }
  if (trend === 'FALLING') {
    return (
      <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
        <TrendingDownIcon fontSize="small" color="error" /> Falling
      </Box>
    );
  }
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
      <TrendingFlatIcon fontSize="small" color="action" /> Flat
    </Box>
  );
}

export default function NiftyMarketStatusCard({
  status,
  loading,
  error,
}: {
  status: NiftyMarketStatus | null;
  loading: boolean;
  error: string | null;
}) {
  return (
    <Paper sx={{ p: 2.5, borderLeft: 4, borderColor: status ? REGIME_COLORS[status.currentRegime] : 'grey.300' }}>
      <Typography variant="h6" fontWeight={700} gutterBottom>
        📈 NIFTY Market Status
      </Typography>

      {loading && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 2 }}>
          <CircularProgress size={20} />
          <Typography variant="body2" color="text.secondary">
            Loading NIFTY data…
          </Typography>
        </Box>
      )}

      {error && !loading && (
        <Typography variant="body2" color="error">
          {error}
        </Typography>
      )}

      {status && !loading && (
        <Grid container spacing={3}>
          <Grid item xs={12} md={4}>
            <Chip
              label={REGIME_FULL_LABELS[status.currentRegime]}
              sx={{
                bgcolor: REGIME_COLORS[status.currentRegime],
                color: '#fff',
                fontWeight: 700,
                fontSize: '0.95rem',
                height: 36,
                mb: 1,
              }}
            />
            <Typography variant="caption" color="text.secondary" display="block">
              As of {formatDisplayDate(status.asOfDate)}
            </Typography>
          </Grid>
          <Grid item xs={12} sm={6} md={4}>
            <StatusRow label="Current Price" value={formatPrice(status.currentPrice)} />
            <StatusRow label="200 EMA" value={formatPrice(status.ema200)} />
            <StatusRow
              label="Above 200 EMA"
              value={status.aboveEma200 ? '✅ Yes' : '❌ No'}
            />
            <StatusRow label="EMA Trend" value={<EmaTrendLabel trend={status.emaTrend} />} />
          </Grid>
          <Grid item xs={12} sm={6} md={4}>
            <StatusRow label="Regime Since" value={formatDisplayDate(status.regimeSince)} />
            <StatusRow label="Duration" value={`${status.daysInRegime} days`} />
            <StatusRow
              label="Suggested Allocation"
              value={
                <Chip
                  size="small"
                  label={`${status.suggestedAllocationPct}%`}
                  color={status.suggestedAllocationPct >= 70 ? 'success' : status.suggestedAllocationPct >= 50 ? 'warning' : 'default'}
                />
              }
            />
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
              {REGIME_LABELS[status.currentRegime]} regime · deploy up to {status.suggestedAllocationPct}% of capital
            </Typography>
          </Grid>
        </Grid>
      )}
    </Paper>
  );
}
