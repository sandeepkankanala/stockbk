import ExcelJS from 'exceljs';
import type { InputRow, InvalidRow, ParsedScannerSymbolList, ParsedUpload } from '../types/index.js';
import { parseCsvContent } from '../utils/csvParser.js';
import { parseDateValue } from '../utils/dateParser.js';
import { normalizeSymbol } from '../utils/symbolUtils.js';
import { selectSymbolMinDates } from '../utils/symbolDateSelection.js';

function findColumnIndex(headers: string[], names: string[]): number {
  const normalized = headers.map((h) => h.trim().toLowerCase());
  for (const name of names) {
    const idx = normalized.indexOf(name.toLowerCase());
    if (idx !== -1) return idx;
  }
  return -1;
}

const SCANNER_SYMBOL_HEADER = /^(symbol|symbols|stock|stocks|ticker|tickers|company|name)$/i;

function isScannerSymbolHeader(value: string): boolean {
  return SCANNER_SYMBOL_HEADER.test(value.trim());
}

function resolveScannerSymbolColumn(headers: string[]): { colIndex: number; skipHeaderRow: boolean } {
  const symbolCol = findColumnIndex(headers, ['symbol', 'ticker', 'stock']);
  if (symbolCol !== -1) {
    return { colIndex: symbolCol, skipHeaderRow: true };
  }

  const dateCol = findColumnIndex(headers, ['date']);
  if (dateCol === 0 && headers.length > 1) {
    return { colIndex: 1, skipHeaderRow: true };
  }

  const first = headers[0]?.trim() ?? '';
  if (first && isScannerSymbolHeader(first)) {
    return { colIndex: 0, skipHeaderRow: true };
  }

  return { colIndex: 0, skipHeaderRow: false };
}

function scannerCellToString(value: unknown): string {
  if (value == null) return '';
  if (value instanceof Date) return '';
  if (typeof value === 'number' && Number.isFinite(value)) return '';
  if (typeof value === 'object') {
    if ('richText' in value && Array.isArray((value as { richText: { text: string }[] }).richText)) {
      return (value as { richText: { text: string }[] }).richText.map((r) => r.text).join('').trim();
    }
    if ('text' in value && typeof (value as { text: string }).text === 'string') {
      return (value as { text: string }).text.trim();
    }
    if ('result' in value) {
      return scannerCellToString((value as { result: unknown }).result);
    }
  }
  return String(value).trim();
}

function processScannerSymbolRows(
  rows: Array<{ rawSymbol: unknown; rowIndex: number }>
): ParsedScannerSymbolList {
  const symbols: string[] = [];
  const invalidRows: ParsedScannerSymbolList['invalidRows'] = [];
  const seen = new Set<string>();
  let duplicatesRemoved = 0;

  for (const row of rows) {
    const symbolStr =
      row.rawSymbol instanceof Date
        ? ''
        : row.rawSymbol != null
          ? scannerCellToString(row.rawSymbol)
          : '';
    if (!symbolStr) continue;

    if (isScannerSymbolHeader(symbolStr)) continue;

    const symbol = normalizeSymbol(symbolStr);
    if (!symbol) {
      invalidRows.push({
        rowIndex: row.rowIndex,
        rawSymbol: symbolStr,
        reason: 'Empty or invalid symbol',
      });
      continue;
    }

    if (seen.has(symbol)) {
      duplicatesRemoved++;
      continue;
    }
    seen.add(symbol);
    symbols.push(symbol);
  }

  return { symbols, invalidRows, duplicatesRemoved };
}

function getCellValue(row: ExcelJS.Row, colIndex: number): unknown {
  const cell = row.getCell(colIndex + 1);
  const value = cell.value;
  if (value == null) return value;
  if (typeof value === 'object') {
    if ('richText' in value && Array.isArray((value as { richText: { text: string }[] }).richText)) {
      return (value as { richText: { text: string }[] }).richText.map((r) => r.text).join('');
    }
    if ('text' in value && typeof (value as { text: string }).text === 'string') {
      return (value as { text: string }).text;
    }
    if ('result' in value) {
      return (value as { result: unknown }).result;
    }
  }
  return value;
}

function processRows(
  rows: Array<{ rawDate: unknown; rawSymbol: unknown; rowIndex: number }>
): ParsedUpload {
  const validRows: InputRow[] = [];
  const invalidRows: InvalidRow[] = [];
  const seen = new Set<string>();
  let duplicatesRemoved = 0;

  for (const row of rows) {
    const { rawDate, rawSymbol, rowIndex } = row;
    const symbolStr = rawSymbol != null ? String(rawSymbol).trim() : '';
    const symbol = normalizeSymbol(symbolStr);

    if (!symbol && (rawDate === null || rawDate === undefined || rawDate === '')) {
      continue;
    }

    if (!symbol) {
      invalidRows.push({
        rowIndex,
        rawDate: String(rawDate ?? ''),
        symbol: symbolStr,
        reason: 'Empty or invalid symbol',
      });
      continue;
    }

    const dateResult = parseDateValue(rawDate);
    if ('error' in dateResult) {
      invalidRows.push({
        rowIndex,
        rawDate: String(rawDate ?? ''),
        symbol,
        reason: dateResult.error,
      });
      continue;
    }

    const dedupeKey = `${dateResult.iso}|${symbol}`;
    if (seen.has(dedupeKey)) {
      duplicatesRemoved++;
      continue;
    }
    seen.add(dedupeKey);

    validRows.push({
      date: dateResult.iso,
      symbol,
      rowIndex,
    });
  }

  return { validRows, invalidRows, duplicatesRemoved };
}

export class ExcelParserService {
  async parseUpload(buffer: Buffer, filename: string): Promise<ParsedUpload> {
    const lower = filename.toLowerCase();
    if (lower.endsWith('.csv')) {
      return this.parseCsv(buffer);
    }
    return this.parseExcel(buffer);
  }

  async parseExcel(buffer: Buffer): Promise<ParsedUpload> {
    const workbook = new ExcelJS.Workbook();
    // ExcelJS Buffer type differs from Node Buffer in strict TS
    await workbook.xlsx.load(buffer as never);

    const worksheet = workbook.worksheets[0];
    if (!worksheet) {
      throw Object.assign(new Error('Excel file has no worksheets'), { code: 'NO_WORKSHEET' });
    }

    const headerRow = worksheet.getRow(1);
    const headers: string[] = [];
    headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      headers[colNumber - 1] = String(cell.value ?? '').trim();
    });

    const dateCol = findColumnIndex(headers, ['date', 'Date']);
    const symbolCol = findColumnIndex(headers, ['symbol', 'Symbol']);

    if (dateCol === -1 || symbolCol === -1) {
      throw Object.assign(new Error('File must contain Date and Symbol columns'), {
        code: 'MISSING_COLUMNS',
      });
    }

    const rows: Array<{ rawDate: unknown; rawSymbol: unknown; rowIndex: number }> = [];

    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return;
      rows.push({
        rawDate: getCellValue(row, dateCol),
        rawSymbol: getCellValue(row, symbolCol),
        rowIndex: rowNumber,
      });
    });

    return processRows(rows);
  }

  /** Weekly backtest upload: Date column A, Symbol column B (header row optional). */
  async parseWeeklySignalUpload(buffer: Buffer, filename: string): Promise<ParsedUpload> {
    const lower = filename.toLowerCase();
    if (lower.endsWith('.csv')) {
      return this.parseWeeklySignalCsv(buffer);
    }
    return this.parseWeeklySignalExcel(buffer);
  }

  private parseWeeklySignalCsv(buffer: Buffer): ParsedUpload {
    const content = buffer.toString('utf-8');
    const table = parseCsvContent(content);
    if (table.length === 0) {
      throw Object.assign(new Error('CSV file is empty'), { code: 'EMPTY_FILE' });
    }

    const headers = table[0] ?? [];
    const headerDateCol = findColumnIndex(headers, ['date', 'Date']);
    const headerSymbolCol = findColumnIndex(headers, ['symbol', 'Symbol']);

    let dateCol = 0;
    let symbolCol = 1;
    let startRow = 0;

    if (headerDateCol !== -1 && headerSymbolCol !== -1) {
      dateCol = headerDateCol;
      symbolCol = headerSymbolCol;
      startRow = 1;
    }

    const rows = table.slice(startRow).map((cells, index) => ({
      rawDate: cells[dateCol] ?? '',
      rawSymbol: cells[symbolCol] ?? '',
      rowIndex: startRow + index + 1,
    }));

    return processRows(rows);
  }

  private async parseWeeklySignalExcel(buffer: Buffer): Promise<ParsedUpload> {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as never);

    const worksheet = workbook.worksheets[0];
    if (!worksheet) {
      throw Object.assign(new Error('Excel file has no worksheets'), { code: 'NO_WORKSHEET' });
    }

    const headerRow = worksheet.getRow(1);
    const headers: string[] = [];
    headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      headers[colNumber - 1] = String(cell.value ?? '').trim();
    });

    const headerDateCol = findColumnIndex(headers, ['date', 'Date']);
    const headerSymbolCol = findColumnIndex(headers, ['symbol', 'Symbol']);

    let dateCol = 0;
    let symbolCol = 1;
    let startRowNumber = 1;

    if (headerDateCol !== -1 && headerSymbolCol !== -1) {
      dateCol = headerDateCol;
      symbolCol = headerSymbolCol;
      startRowNumber = 2;
    }

    const rows: Array<{ rawDate: unknown; rawSymbol: unknown; rowIndex: number }> = [];
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber < startRowNumber) return;
      rows.push({
        rawDate: getCellValue(row, dateCol),
        rawSymbol: getCellValue(row, symbolCol),
        rowIndex: rowNumber,
      });
    });

    return processRows(rows);
  }

  parseCsv(buffer: Buffer): ParsedUpload {
    const content = buffer.toString('utf-8');
    const table = parseCsvContent(content);

    if (table.length === 0) {
      throw Object.assign(new Error('CSV file is empty'), { code: 'EMPTY_FILE' });
    }

    const headers = table[0];
    const dateCol = findColumnIndex(headers, ['date', 'Date']);
    const symbolCol = findColumnIndex(headers, ['symbol', 'Symbol']);

    if (dateCol === -1 || symbolCol === -1) {
      throw Object.assign(new Error('File must contain Date and Symbol columns'), {
        code: 'MISSING_COLUMNS',
      });
    }

    const rows = table.slice(1).map((cells, index) => ({
      rawDate: cells[dateCol] ?? '',
      rawSymbol: cells[symbolCol] ?? '',
      rowIndex: index + 2,
    }));

    const parsed = processRows(rows);
    return parsed;
  }

  extractUniqueSymbols(rows: InputRow[]): Map<string, string> {
    const jobs = this.extractSymbolJobs(rows);
    const map = new Map<string, string>();
    for (const job of jobs) {
      const existing = map.get(job.symbol);
      if (!existing || job.minDate < existing) {
        map.set(job.symbol, job.minDate);
      }
    }
    return map;
  }

  /** One job per symbol+minDate; rolling 50-month gap from each kept date. */
  extractSymbolJobs(rows: InputRow[]): Array<{ symbol: string; minDate: string }> {
    const bySymbol = new Map<string, string[]>();
    for (const row of rows) {
      const list = bySymbol.get(row.symbol) ?? [];
      list.push(row.date);
      bySymbol.set(row.symbol, list);
    }

    const jobs: Array<{ symbol: string; minDate: string }> = [];
    for (const [symbol, dates] of bySymbol) {
      for (const minDate of selectSymbolMinDates(dates)) {
        jobs.push({ symbol, minDate });
      }
    }
    return jobs.sort((a, b) => a.minDate.localeCompare(b.minDate) || a.symbol.localeCompare(b.symbol));
  }

  /** Scanner custom list: symbols in column A (or Symbol column). Indian + US tickers supported. */
  async parseScannerSymbolList(buffer: Buffer, filename: string): Promise<ParsedScannerSymbolList> {
    const lower = filename.toLowerCase();
    if (lower.endsWith('.csv')) {
      return this.parseScannerSymbolCsv(buffer);
    }
    if (lower.endsWith('.xls') && !lower.endsWith('.xlsx')) {
      throw Object.assign(
        new Error('Old .xls format is not supported. Open in Excel and Save As .xlsx.'),
        { code: 'UNSUPPORTED_FORMAT' }
      );
    }
    return this.parseScannerSymbolExcel(buffer);
  }

  async parseScannerSymbolExcel(buffer: Buffer): Promise<ParsedScannerSymbolList> {
    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(buffer as never);
    } catch {
      throw Object.assign(
        new Error('Could not read Excel file. Save as .xlsx (Excel Workbook) and try again.'),
        { code: 'INVALID_EXCEL' }
      );
    }

    const worksheet = workbook.worksheets[0];
    if (!worksheet) {
      throw Object.assign(new Error('Excel file has no worksheets'), { code: 'NO_WORKSHEET' });
    }

    const headerRow = worksheet.getRow(1);
    const headers: string[] = [];
    headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      headers[colNumber - 1] = scannerCellToString(cell.value);
    });

    const { colIndex, skipHeaderRow } = resolveScannerSymbolColumn(headers);
    const rows: Array<{ rawSymbol: unknown; rowIndex: number }> = [];
    const rowCount = worksheet.rowCount || worksheet.lastRow?.number || 0;

    for (let rowNumber = 1; rowNumber <= rowCount; rowNumber++) {
      if (skipHeaderRow && rowNumber === 1) continue;
      const row = worksheet.getRow(rowNumber);
      const rawSymbol = getCellValue(row, colIndex);
      if (rawSymbol == null || scannerCellToString(rawSymbol) === '') continue;
      rows.push({ rawSymbol, rowIndex: rowNumber });
    }

    const parsed = processScannerSymbolRows(rows);
    if (parsed.symbols.length === 0 && parsed.invalidRows.length === 0) {
      throw Object.assign(
        new Error(
          'No symbols found. Put tickers in column A, or use Date + Symbol columns (symbols in column B).'
        ),
        { code: 'NO_SYMBOLS' }
      );
    }
    return parsed;
  }

  parseScannerSymbolCsv(buffer: Buffer): ParsedScannerSymbolList {
    const content = buffer.toString('utf-8');
    const table = parseCsvContent(content);

    if (table.length === 0) {
      throw Object.assign(new Error('CSV file is empty'), { code: 'EMPTY_FILE' });
    }

    const headers = table[0];
    const { colIndex, skipHeaderRow } = resolveScannerSymbolColumn(headers);
    const startRow = skipHeaderRow ? 1 : 0;

    const rows = table.slice(startRow).map((cells, index) => ({
      rawSymbol: cells[colIndex] ?? '',
      rowIndex: index + startRow + 1,
    }));

    const parsed = processScannerSymbolRows(rows);
    if (parsed.symbols.length === 0 && parsed.invalidRows.length === 0) {
      throw Object.assign(
        new Error(
          'No symbols found. Put tickers in column A, or use Date + Symbol columns (symbols in column B).'
        ),
        { code: 'NO_SYMBOLS' }
      );
    }
    return parsed;
  }
}

export const excelParserService = new ExcelParserService();
