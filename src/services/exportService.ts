import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { getCategoryMeta } from '../constants/categories';
import type { Expense } from '../types';

function csvEscape(value: string | number | undefined): string {
  const str = value === undefined ? '' : String(value);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvContent(expenses: Expense[]): string {
  const header = ['Date', 'Time', 'Merchant', 'Type', 'Amount', 'Category', 'Source', 'Status', 'UTR', 'Notes'];
  const rows = expenses.map((e) => [
    csvEscape(e.date),
    csvEscape(e.time),
    csvEscape(e.merchant),
    csvEscape(e.type),
    csvEscape(e.amount.toFixed(2)),
    csvEscape(getCategoryMeta(e.category).label),
    csvEscape(e.source),
    csvEscape(e.status),
    csvEscape(e.utr),
    csvEscape(e.notes),
  ]);
  return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export async function exportExpensesToCsv(expenses: Expense[]): Promise<void> {
  const csv = buildCsvContent(expenses);
  const stamp = new Date().toISOString().slice(0, 10);
  const file = new FileSystem.File(FileSystem.Paths.cache, `snapspend-expenses-${stamp}.csv`);
  file.write(csv);

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'text/csv',
      dialogTitle: 'Export SnapSpend Expenses (CSV)',
    });
  } else {
    throw new Error('Sharing is not available on this device.');
  }
}

export async function exportExpensesToJson(expenses: Expense[]): Promise<void> {
  const json = JSON.stringify(expenses, null, 2);
  const stamp = new Date().toISOString().slice(0, 10);
  const file = new FileSystem.File(FileSystem.Paths.cache, `snapspend-backup-${stamp}.json`);
  file.write(json);

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: 'Backup SnapSpend Data (JSON)',
    });
  } else {
    throw new Error('Sharing is not available on this device.');
  }
}
