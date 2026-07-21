import { AppBar, Box, Toolbar, Typography } from '@mui/material';
import BacktestPage from './pages/BacktestPage';

export default function App() {
  return (
    <>
      <AppBar position="static" elevation={1}>
        <Toolbar>
          <Typography variant="h6">NSE Breakout Platform</Typography>
        </Toolbar>
      </AppBar>
      <Box>
        <BacktestPage />
      </Box>
    </>
  );
}
