/**
 * CSV parsing for bank statements.
 * Wraps papaparse; validates the header; converts rows to Transactions.
 * Malformed rows are dropped and counted in `skipped` (Req 1.4).
 */

import Papa from 'papaparse';
import type { ParseResult, Transaction } from '../state/types';

const REQUIRED_COLUMNS = ['date', 'description', 'amount'] as const;

const INVALID_CSV_ERROR =
  "That file wasn't a spreadsheet, it was a ghost. Try a CSV.";

/** Strip common currency symbols / thousand separators and parse a float. */
function parseAmount(raw: string): number | null {
  if (raw == null) return null;
  const cleaned = String(raw)
    .replace(/[$€£¥]/g, '')
    .replace(/\s/g, '')
    .replace(/,(?=\d{3}\b)/g, '');
  if (cleaned === '' || !/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const value = Number.parseFloat(cleaned);
  return Number.isFinite(value) ? value : null;
}

/**
 * Parse a date string. Accepted formats, tried in order:
 *   1. ISO: YYYY-MM-DD
 *   2. US:  MM/DD/YYYY
 *   3. EU:  DD-MM-YYYY
 * Returns UTC epoch ms (midnight UTC) or null when nothing matches.
 */
export function parseDate(raw: string): number | null {
  const s = String(raw).trim();
  if (s === '') return null;

  // ISO: YYYY-MM-DD (optionally with time suffix)
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return validDate(+iso[1], +iso[2], +iso[3]);

  // US: MM/DD/YYYY
  const us = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (us) return validDate(+us[3], +us[1], +us[2]);

  // EU: DD-MM-YYYY
  const eu = s.match(/^(\d{1,2})-(\d{1,2})-(\d{4})/);
  if (eu) return validDate(+eu[3], +eu[2], +eu[1]);

  return null;
}

function validDate(y: number, m: number, d: number): number | null {
  // JS Date UTC normalizes out-of-range values; verify round-trip.
  const ms = Date.UTC(y, m - 1, d);
  const dt = new Date(ms);
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return ms;
}

/**
 * Serialize transactions back to canonical CSV: `date,description,amount`
 * with dates as YYYY-MM-DD (UTC) and plain decimal amounts.
 * Inverse of parseCsv for well-formed transactions (round-trip property).
 */
export function toCsv(transactions: Transaction[]): string {
  const rows = transactions.map((t) => ({
    date: isoDate(t.date),
    description: t.description,
    amount: String(t.amount),
  }));
  return Papa.unparse(
    { fields: ['date', 'description', 'amount'], data: rows },
    { newline: '\n' }
  );
}

/** Format UTC epoch ms as YYYY-MM-DD. */
function isoDate(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Lower-cased header names actually present in the parsed result. */
function headerNames(fields: unknown): string[] {
  if (!Array.isArray(fields)) return [];
  return fields.map((f) => String(f).trim().toLowerCase());
}

/**
 * Parse a bank-statement CSV into Transactions.
 * - Header must contain `date`, `description`, `amount` (case-insensitive).
 * - Rows with an unparseable date or amount are skipped and counted.
 * - Zero usable data rows → funny error (Req 1.3).
 */
export function parseCsv(text: string): ParseResult {
  if (typeof text !== 'string' || text.trim() === '') {
    return { ok: false, error: INVALID_CSV_ERROR };
  }

  const result = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h: string) => h.trim().toLowerCase(),
  });

  const fields = headerNames(result.meta.fields);
  const missing = REQUIRED_COLUMNS.filter((c) => !fields.includes(c));
  if (missing.length > 0 || result.data.length === 0) {
    return { ok: false, error: INVALID_CSV_ERROR };
  }

  const transactions: Transaction[] = [];
  let skipped = 0;

  for (const row of result.data) {
    const date = parseDate(row['date'] ?? '');
    const amount = parseAmount(row['amount'] ?? '');
    const description = String(row['description'] ?? '').trim();
    if (date === null || amount === null || description === '') {
      skipped++;
      continue;
    }
    transactions.push({ date, description, amount });
  }

  if (transactions.length === 0) {
    return { ok: false, error: INVALID_CSV_ERROR };
  }

  return { ok: true, transactions, skipped };
}
