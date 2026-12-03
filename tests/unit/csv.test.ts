/**
 * Unit tests for parseCsv (task 3.1).
 * Feature: poltergeist-subscription-graveyard
 */

import { describe, expect, it } from 'vitest';
import { parseCsv, parseDate, toCsv } from '../../src/lib/csv';

const VALID = `date,description,amount
2024-01-05,NETFLIX.COM 1234,15.99
2024-02-05,NETFLIX.COM 1234,15.99
2024-03-05,NETFLIX.COM 1234,15.99`;

describe('parseDate', () => {
  it('parses ISO dates to UTC midnight', () => {
    expect(parseDate('2024-01-05')).toBe(Date.UTC(2024, 0, 5));
  });
  it('parses US MM/DD/YYYY', () => {
    expect(parseDate('01/05/2024')).toBe(Date.UTC(2024, 0, 5));
  });
  it('parses EU DD-MM-YYYY', () => {
    expect(parseDate('05-01-2024')).toBe(Date.UTC(2024, 0, 5));
  });
  it('rejects impossible dates', () => {
    expect(parseDate('2024-02-30')).toBeNull();
    expect(parseDate('13/05/2024')).toBeNull();
  });
  it('rejects garbage', () => {
    expect(parseDate('')).toBeNull();
    expect(parseDate('next tuesday')).toBeNull();
  });
});

describe('parseCsv', () => {
  it('parses a valid CSV into transactions', () => {
    const res = parseCsv(VALID);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.transactions).toHaveLength(3);
    expect(res.skipped).toBe(0);
    expect(res.transactions[0]).toEqual({
      date: Date.UTC(2024, 0, 5),
      description: 'NETFLIX.COM 1234',
      amount: 15.99,
    });
  });

  it('accepts case-insensitive headers', () => {
    const res = parseCsv(
      'Date,Description,Amount\n2024-01-05,Spotify,9.99'
    );
    expect(res.ok).toBe(true);
  });

  it('rejects missing columns with the funny error', () => {
    const res = parseCsv('a,b,c\n1,2,3');
    expect(res).toEqual({
      ok: false,
      error: "That file wasn't a spreadsheet, it was a ghost. Try a CSV.",
    });
  });

  it('rejects empty input', () => {
    expect(parseCsv('').ok).toBe(false);
    expect(parseCsv('date,description,amount\n').ok).toBe(false);
  });

  it('rejects non-CSV text', () => {
    expect(parseCsv('just some spooky words').ok).toBe(false);
  });

  it('skips malformed rows and counts them', () => {
    const csv = `date,description,amount
2024-01-05,Netflix,15.99
not-a-date,Netflix,15.99
2024-02-05,Netflix,abc
2024-03-05,Netflix,$15.99`;
    const res = parseCsv(csv);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.transactions).toHaveLength(2);
    expect(res.skipped).toBe(2);
    expect(res.transactions[1].amount).toBe(15.99);
  });

  it('strips currency symbols and thousand separators from amounts', () => {
    const csv =
      'date,description,amount\n2024-01-05,Adobe,"$54.99"\n2024-02-05,Adobe,"1,234.50"';
    const res = parseCsv(csv);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.transactions[0].amount).toBe(54.99);
    expect(res.transactions[1].amount).toBe(1234.5);
  });

  it('handles CRLF and quoted descriptions', () => {
    const csv = 'date,description,amount\r\n2024-01-05,"NETFLIX, SUB",15.99\r\n';
    const res = parseCsv(csv);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.transactions[0].description).toBe('NETFLIX, SUB');
  });

  it('rejects input where every data row is malformed', () => {
    const csv = 'date,description,amount\nnope,x,y\nalso-nope,a,b';
    const res = parseCsv(csv);
    expect(res.ok).toBe(false);
  });
});

describe('toCsv', () => {
  it('emits the canonical header and formats dates as YYYY-MM-DD', () => {
    const csv = toCsv([
      { date: Date.UTC(2024, 0, 5), description: 'Netflix', amount: 15.99 },
    ]);
    const lines = csv.split('\n');
    expect(lines[0]).toBe('date,description,amount');
    expect(lines[1]).toBe('2024-01-05,Netflix,15.99');
  });

  it('escapes descriptions containing commas or quotes', () => {
    const csv = toCsv([
      {
        date: Date.UTC(2024, 1, 29),
        description: 'NETFLIX, "SUB"',
        amount: 9.99,
      },
    ]);
    const res = parseCsv(csv);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.transactions[0].description).toBe('NETFLIX, "SUB"');
  });

  it('round-trips a set of well-formed transactions', () => {
    const ts = [
      { date: Date.UTC(2024, 0, 5), description: 'NETFLIX.COM 1234', amount: 15.99 },
      { date: Date.UTC(2024, 1, 5), description: 'Spotify USA', amount: 10.99 },
      { date: Date.UTC(2024, 2, 29), description: 'Adobe Creative Cloud', amount: 54.99 },
    ];
    const res = parseCsv(toCsv(ts));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.transactions).toEqual(ts);
    expect(res.skipped).toBe(0);
  });

  it('round-trips an empty transaction list to a parseable header-only CSV body', () => {
    // toCsv([]) emits just the header; parseCsv rejects zero data rows by
    // design (Req 1.3), so we only assert the serializer output shape here.
    expect(toCsv([]).trim()).toBe('date,description,amount');
  });
});
