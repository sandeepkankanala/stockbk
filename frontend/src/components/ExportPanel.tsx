import { Paper, Typography, Button, Stack } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import { getExportCsvUrl, getExportExcelUrl, getMomChangeExcelUrl } from '../services/api';

interface ExportPanelProps {
  jobId: string;
}

export default function ExportPanel({ jobId }: ExportPanelProps) {
  return (
    <Paper sx={{ p: 2, mb: 3 }}>
      <Typography variant="h6" gutterBottom>
        Export Results
      </Typography>
      <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
        <Button
          variant="contained"
          startIcon={<DownloadIcon />}
          component="a"
          href={getExportExcelUrl(jobId)}
          download
        >
          Download Excel
        </Button>
        <Button
          variant="outlined"
          startIcon={<DownloadIcon />}
          component="a"
          href={getExportCsvUrl(jobId)}
          download
        >
          Download CSV
        </Button>
        <Button
          variant="outlined"
          color="secondary"
          startIcon={<DownloadIcon />}
          component="a"
          href={getMomChangeExcelUrl(jobId)}
          download
        >
          Download MoM Change Excel (Signal + Pullbacks)
        </Button>
      </Stack>
      <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
        MoM Change Excel includes two sheets: signal→target MoM, and pullback date→result MoM.
        Dark blue = buy/pullback month, dark green = target, dark red = pullback stoploss.
      </Typography>
    </Paper>
  );
}
