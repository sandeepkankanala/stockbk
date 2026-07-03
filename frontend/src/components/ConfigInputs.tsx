import { Paper, Typography, TextField, MenuItem, Grid } from '@mui/material';
import type { BacktestConfig, SameDayHitMode } from '../types';

interface ConfigInputsProps {
  config: BacktestConfig;
  onChange: (config: BacktestConfig) => void;
  disabled?: boolean;
}

export default function ConfigInputs({ config, onChange, disabled }: ConfigInputsProps) {
  return (
    <Paper sx={{ p: 3 }}>
      <Typography variant="h6" gutterBottom>
        Backtest Parameters
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Controls signal evaluation, live band view, and results grid. Position management uses its
        own inputs below the dashboard.
      </Typography>

      <Grid container spacing={2}>
        <Grid item xs={12} sm={6} md={4}>
          <TextField
            fullWidth
            label="Target Percentage"
            type="number"
            inputProps={{ min: 0, max: 100, step: 0.1 }}
            value={config.targetPercent}
            disabled={disabled}
            onChange={(e) =>
              onChange({ ...config, targetPercent: parseFloat(e.target.value) || 0 })
            }
            helperText="Backtest target band (%)"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          <TextField
            fullWidth
            label="Stoploss Percentage"
            type="number"
            inputProps={{ min: 0, max: 100, step: 0.1 }}
            value={config.stoplossPercent}
            disabled={disabled}
            onChange={(e) =>
              onChange({ ...config, stoplossPercent: parseFloat(e.target.value) || 0 })
            }
            helperText="Backtest stop band (%)"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          <TextField
            fullWidth
            label="Near Buy Band — Plus %"
            type="number"
            inputProps={{ min: 0, max: 100, step: 0.1 }}
            value={config.nearBuyPlusPct}
            disabled={disabled}
            onChange={(e) =>
              onChange({ ...config, nearBuyPlusPct: parseFloat(e.target.value) || 0 })
            }
            helperText="Top 10 & Dist column"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          <TextField
            fullWidth
            label="Near Buy Band — Minus %"
            type="number"
            inputProps={{ min: 0, max: 100, step: 0.1 }}
            value={config.nearBuyMinusPct}
            disabled={disabled}
            onChange={(e) =>
              onChange({ ...config, nearBuyMinusPct: parseFloat(e.target.value) || 0 })
            }
            helperText="Top 10 & Dist column"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          <TextField
            fullWidth
            select
            label="Same Candle Hit Mode"
            value={config.sameDayHitMode}
            disabled={disabled}
            onChange={(e) =>
              onChange({ ...config, sameDayHitMode: e.target.value as SameDayHitMode })
            }
            helperText="When target & stop hit same day"
          >
            <MenuItem value="STOPLOSS_FIRST">Stoploss First (Conservative)</MenuItem>
            <MenuItem value="TARGET_FIRST">Target First</MenuItem>
          </TextField>
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          <TextField
            fullWidth
            label="Results Grid — Investment / Trade (INR)"
            type="number"
            inputProps={{ min: 1, step: 1000 }}
            value={config.investmentAmount}
            disabled={disabled}
            onChange={(e) =>
              onChange({ ...config, investmentAmount: parseFloat(e.target.value) || 0 })
            }
            helperText="Per-trade P&L in results grid only"
          />
        </Grid>
      </Grid>
    </Paper>
  );
}
