import type { NextFunction, Request, Response } from 'express';
import { Router } from 'express';
import { startBacktest, getResults } from '../controllers/backtestController.js';
import {
  exportCsv,
  exportExcel,
  exportMomChangeExcel,
  exportSignalPullbackExcel,
} from '../controllers/exportController.js';
import { getModelInfo, predictJob, trainAndPredict, trainModel } from '../controllers/mlController.js';
import { getStatus } from '../controllers/statusController.js';
import {
  exportScannerCsv,
  exportScannerExcel,
  getScannerOptionsHandler,
  getScannerResults,
  getScannerStatus,
  searchScannerSymbolsHandler,
  startScanner,
  uploadScannerSymbols,
} from '../controllers/scannerController.js';
import {
  exportMonthlyActivity,
  exportPositionExcel,
  simulatePosition,
} from '../controllers/positionController.js';
import {
  cancelWeeklyBacktest,
  getWeeklyBacktestActive,
  getWeeklyBacktestStatus,
  runWeeklyBacktestHandler,
} from '../controllers/weeklyBacktestController.js';
import { getNiftyBenchmark } from '../controllers/benchmarkController.js';
import {
  analyzeMarketRegimeHandler,
  getDefaultRegimeThresholds,
  getNiftyMarketStatusHandler,
} from '../controllers/marketRegimeController.js';
import {
  classifyPatternsHandler,
  getPatternSessionHandler,
  trainPatternsHandler,
} from '../controllers/patternFindingController.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBacktest } from '../middleware/validateBacktest.js';
import { resetState, uploadFile } from '../controllers/uploadController.js';
import { uploadMiddleware } from '../middleware/uploadMiddleware.js';
import { chartUploadMiddleware } from '../middleware/chartUploadMiddleware.js';

const router = Router();

function handleUpload(req: Request, res: Response, next: NextFunction): void {
  uploadMiddleware.single('file')(req, res, (err) => {
    if (err) {
      next(new AppError(err.message, 'INVALID_FILE', 400));
      return;
    }
    void uploadFile(req, res, next);
  });
}

function handleFileUpload(
  handler: (req: Request, res: Response, next: NextFunction) => void | Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    uploadMiddleware.single('file')(req, res, (err) => {
      if (err) {
        next(new AppError(err.message, 'INVALID_FILE', 400));
        return;
      }
      void handler(req, res, next);
    });
  };
}

router.post('/upload', handleUpload);
router.post('/backtest', validateBacktest, startBacktest);
router.get('/status', getStatus);
router.get('/results', getResults);
router.get('/benchmark/nifty', getNiftyBenchmark);
router.get('/export/excel', exportExcel);
router.get('/export/csv', exportCsv);
router.get('/export/signal-pullback/excel', exportSignalPullbackExcel);
router.get('/export/mom-change/excel', exportMomChangeExcel);
router.post('/reset', resetState);

router.get('/ml/model', getModelInfo);
router.post('/ml/train', trainModel);
router.post('/ml/predict', predictJob);
router.post('/ml/analyze', trainAndPredict);

router.get('/scanner/options', getScannerOptionsHandler);
router.get('/scanner/symbols/search', searchScannerSymbolsHandler);
router.post('/scanner/symbols/upload', handleFileUpload(uploadScannerSymbols));
router.post('/scanner/run', startScanner);
router.get('/scanner/status', getScannerStatus);
router.get('/scanner/results', getScannerResults);
router.get('/scanner/export/csv', exportScannerCsv);
router.get('/scanner/export/excel', exportScannerExcel);

router.post('/position/simulate', simulatePosition);
router.post('/position/export/excel', exportPositionExcel);
router.post('/position/monthly-activity/export', exportMonthlyActivity);

router.post('/weekly-backtest/run', handleFileUpload(runWeeklyBacktestHandler));
router.get('/weekly-backtest/active', getWeeklyBacktestActive);
router.post('/weekly-backtest/cancel', cancelWeeklyBacktest);
router.get('/weekly-backtest/status', getWeeklyBacktestStatus);

router.get('/market-regime/defaults', getDefaultRegimeThresholds);
router.get('/market-regime/current-status', getNiftyMarketStatusHandler);
router.post('/market-regime/analyze', analyzeMarketRegimeHandler);

function handleChartUploads(
  handler: (req: Request, res: Response, next: NextFunction) => void | Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    chartUploadMiddleware.array('charts', 80)(req, res, (err) => {
      if (err) {
        next(new AppError(err.message, 'INVALID_FILE', 400));
        return;
      }
      void handler(req, res, next);
    });
  };
}

router.post('/patterns/train', handleChartUploads(trainPatternsHandler));
router.post('/patterns/classify', handleChartUploads(classifyPatternsHandler));
router.get('/patterns/session', getPatternSessionHandler);

export default router;
