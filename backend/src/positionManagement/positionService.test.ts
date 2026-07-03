import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { exportMonthlyActivityExcel } from './positionService.js';

describe('exportMonthlyActivityExcel', () => {
  it('exports monthly activity columns', async () => {
    const buffer = await exportMonthlyActivityExcel([
      {
        month: 'Jan-2024',
        buyCount: 2,
        pullbackCount: 1,
        exitCount: 0,
        runningActive: 3,
      },
      {
        month: 'Feb-2024',
        buyCount: 1,
        pullbackCount: 0,
        exitCount: 1,
        runningActive: 3,
      },
    ]);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
    const sheet = workbook.getWorksheet('Monthly Activity');
    assert.ok(sheet);

    const headerRow = sheet.getRow(1);
    assert.equal(headerRow.getCell(1).value, 'Month-Year');
    assert.equal(headerRow.getCell(5).value, 'Running Active Positions');

    assert.equal(sheet.getRow(2).getCell(2).value, 2);
    assert.equal(sheet.getRow(3).getCell(4).value, 1);
  });
});
