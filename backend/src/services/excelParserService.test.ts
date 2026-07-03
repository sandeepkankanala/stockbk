import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import ExcelJS from 'exceljs';
import { excelParserService } from '../services/excelParserService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const samplePath = path.join(__dirname, '..', '..', 'sample-input.xlsx');

describe('excelParserService', () => {
  it('parses sample Excel with dedup and invalid rows', async () => {
    const buffer = await fs.readFile(samplePath);
    const parsed = await excelParserService.parseExcel(buffer);

    assert.equal(parsed.validRows.length, 4);
    assert.equal(parsed.duplicatesRemoved, 1);
    assert.ok(parsed.invalidRows.some((r) => r.symbol === 'INFY'));

    const symbols = excelParserService.extractUniqueSymbols(parsed.validRows);
    assert.equal(symbols.get('RELIANCE'), '2013-05-02');
    assert.equal(symbols.get('TCS'), '2021-01-15');
  });

  it('parses CSV with Date and Symbol columns', () => {
    const csv = Buffer.from(
      'Date,Symbol\n02 May 2013,RELIANCE\n15 Jan 2021,TCS\n',
      'utf-8'
    );
    const parsed = excelParserService.parseCsv(csv);
    assert.equal(parsed.validRows.length, 2);
    assert.equal(parsed.validRows[0].symbol, 'RELIANCE');
    assert.equal(parsed.validRows[0].date, '2013-05-02');
  });

  it('parses scanner symbol CSV from column A', () => {
    const csv = Buffer.from('RELIANCE\nAAPL\nMSFT\nRELIANCE\n', 'utf-8');
    const parsed = excelParserService.parseScannerSymbolCsv(csv);
    assert.deepEqual(parsed.symbols, ['RELIANCE', 'AAPL', 'MSFT']);
    assert.equal(parsed.duplicatesRemoved, 1);
  });

  it('parses scanner symbol CSV with Symbol header', () => {
    const csv = Buffer.from('Symbol\nRELIANCE\nAAPL\n', 'utf-8');
    const parsed = excelParserService.parseScannerSymbolCsv(csv);
    assert.deepEqual(parsed.symbols, ['RELIANCE', 'AAPL']);
  });

  it('parses scanner CSV with Date and Symbol columns', () => {
    const csv = Buffer.from('Date,Symbol\n02 May 2013,RELIANCE\n01 Jun 2015,TCS\n', 'utf-8');
    const parsed = excelParserService.parseScannerSymbolCsv(csv);
    assert.deepEqual(parsed.symbols, ['RELIANCE', 'TCS']);
  });

  it('normalizes exchange suffixes in scanner symbol list', () => {
    const csv = Buffer.from('reliance.ns\nHEROMOTOCO.BO\n', 'utf-8');
    const parsed = excelParserService.parseScannerSymbolCsv(csv);
    assert.deepEqual(parsed.symbols, ['RELIANCE', 'HEROMOTOCO']);
  });

  it('parses scanner symbol xlsx from column A', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Sheet1');
    sheet.addRow(['RELIANCE']);
    sheet.addRow(['AAPL']);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    const parsed = await excelParserService.parseScannerSymbolList(buffer, 'symbols.xlsx');
    assert.deepEqual(parsed.symbols, ['RELIANCE', 'AAPL']);
  });

  it('parses scanner xlsx with Date and Symbol columns', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Sheet1');
    sheet.addRow(['Date', 'Symbol']);
    sheet.addRow(['02 May 2013', 'RELIANCE']);
    sheet.addRow(['01 Jun 2015', 'TCS']);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    const parsed = await excelParserService.parseScannerSymbolList(buffer, 'backtest.xlsx');
    assert.deepEqual(parsed.symbols, ['RELIANCE', 'TCS']);
  });

  it('rejects old .xls extension with clear message', async () => {
    await assert.rejects(
      () => excelParserService.parseScannerSymbolList(Buffer.from('fake'), 'list.xls'),
      (err: Error) => {
        assert.equal((err as Error & { code?: string }).code, 'UNSUPPORTED_FORMAT');
        return true;
      }
    );
  });
});
