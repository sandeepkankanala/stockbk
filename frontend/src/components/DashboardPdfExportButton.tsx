import { useState } from 'react';
import { Button, CircularProgress } from '@mui/material';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import { useDashboardExport } from '../context/DashboardExportContext';
import { exportElementToPdf } from '../utils/exportDashboardPdf';

export default function DashboardPdfExportButton({
  targetId,
}: {
  targetId: string;
}) {
  const { beginExport, endExport } = useDashboardExport();
  const [loading, setLoading] = useState(false);

  const handleExport = async () => {
    const element = document.getElementById(targetId);
    if (!element || loading) return;

    setLoading(true);
    beginExport();
    try {
      // Allow collapsed sections to expand and layout to settle.
      await new Promise((resolve) => setTimeout(resolve, 400));
      await exportElementToPdf(element);
    } finally {
      endExport();
      setLoading(false);
    }
  };

  return (
    <Button
      variant="contained"
      color="secondary"
      startIcon={loading ? <CircularProgress size={18} color="inherit" /> : <PictureAsPdfIcon />}
      onClick={() => void handleExport()}
      disabled={loading}
    >
      {loading ? 'Generating PDF…' : 'Save complete dashboard as PDF'}
    </Button>
  );
}
