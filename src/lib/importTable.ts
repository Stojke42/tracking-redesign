import { download } from '@/lib/export';

/** One column of an import table. `aliases` are other header spellings that map to it. */
export interface ImportColumn {
  key: string;
  label: string;
  required?: boolean;
  aliases?: string[];
  example?: string;
  hint?: string;
}

export type ImportRow = Record<string, string>;

export interface ImportResult<T> {
  item: T | null;
  errors: string[];
  warnings: string[];
  /** Short label of the row for the preview (e.g. registration, IMEI). */
  label: string;
}

export interface ParsedTable {
  rows: ImportRow[];
  /** Spreadsheet row number (1-based) of every data row, for error messages. */
  lineNumbers: number[];
  matched: string[];
  unknownHeaders: string[];
  missingRequired: string[];
}

/** "Registracija važi do" → "registracijavazido" */
export const normHeader = (s: string) =>
  s
    .toLowerCase()
    .replace(/đ/g, 'dj')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '');

type Cell = string | number | boolean | Date | null | undefined;

const pad = (n: number) => String(n).padStart(2, '0');
function cellText(c: Cell): string {
  if (c === null || c === undefined) return '';
  if (c instanceof Date) return `${c.getFullYear()}-${pad(c.getMonth() + 1)}-${pad(c.getDate())}`;
  if (typeof c === 'number') return Number.isInteger(c) ? c.toFixed(0) : String(c);
  if (typeof c === 'boolean') return c ? 'da' : 'ne';
  return String(c).trim();
}

/** CSV with auto-detected delimiter (; , or tab), quoted fields and a BOM. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const first = src.split(/\r?\n/, 1)[0] ?? '';
  const delim = [';', '\t', ','].map((d) => ({ d, n: first.split(d).length })).sort((a, b) => b.n - a.n)[0].d;
  const out: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"' && src[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"' && cur === '') q = true;
    else if (ch === delim) { row.push(cur.trim()); cur = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cur.trim());
      out.push(row);
      row = [];
      cur = '';
    } else cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur.trim()); out.push(row); }
  return out;
}

export async function readTableFile(file: File): Promise<string[][]> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.xlsx')) {
    const { readSheet } = await import('read-excel-file/browser');
    const data = (await readSheet(file)) as Cell[][];
    return data.map((r) => r.map(cellText));
  }
  if (name.endsWith('.csv') || name.endsWith('.txt')) return parseCsv(await file.text());
  throw new Error('Podržani formati su .xlsx i .csv');
}

/**
 * Finds the header row (it may come after a title, as in our own exports), maps headers to columns
 * and returns the non-empty data rows as { columnKey: text }.
 */
export function mapTable(grid: string[][], columns: ImportColumn[]): ParsedTable {
  const lookup = new Map<string, string>();
  for (const c of columns) for (const h of [c.label, c.key, ...(c.aliases ?? [])]) lookup.set(normHeader(h), c.key);
  let headerIdx = -1;
  let best = 0;
  grid.slice(0, 15).forEach((r, i) => {
    const hits = r.filter((h) => h && lookup.has(normHeader(h))).length;
    if (hits > best) { best = hits; headerIdx = i; }
  });
  if (headerIdx < 0) return { rows: [], lineNumbers: [], matched: [], unknownHeaders: [], missingRequired: columns.filter((c) => c.required).map((c) => c.label) };
  const header = grid[headerIdx];
  const keys = header.map((h) => (h ? lookup.get(normHeader(h)) ?? null : null));
  const matched = [...new Set(keys.filter((k): k is string => !!k))];
  const unknownHeaders = header.filter((h, i) => h && !keys[i]);
  const missingRequired = columns.filter((c) => c.required && !matched.includes(c.key)).map((c) => c.label);
  const rows: ImportRow[] = [];
  const lineNumbers: number[] = [];
  grid.slice(headerIdx + 1).forEach((r, i) => {
    if (!r.some((c) => c && c.trim())) return;
    const o: ImportRow = {};
    keys.forEach((k, j) => { if (k && !o[k]) o[k] = (r[j] ?? '').trim(); });
    rows.push(o);
    lineNumbers.push(headerIdx + i + 2);
  });
  return { rows, lineNumbers, matched, unknownHeaders, missingRequired };
}

export async function downloadTemplate(columns: ImportColumn[], filename: string) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const data = [
    columns.map((c) => ({ value: c.required ? `${c.label} *` : c.label, type: String, fontWeight: 'bold' as const })),
    columns.map((c) => (c.example ? { value: c.example, type: String } : null)),
  ];
  const blob = await writeXlsxFile(data, { sheet: 'Uvoz', columns: columns.map((c) => ({ width: Math.max(12, Math.min(32, c.label.length + 6)) })) }).toBlob();
  download(blob, `${filename}.xlsx`);
}

// ---- value helpers shared by import specs ----
export const numOr = (s: string | undefined, fallback: number): number | null => {
  if (!s) return fallback;
  const n = Number(s.replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

/** Accepts 2027-03-31, 31.03.2027, 31.3.2027. and 31/03/2027 */
export function parseDate(s: string | undefined): string | null {
  if (!s) return null;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  const eu = /^(\d{1,2})[./](\d{1,2})[./](\d{4})\.?$/.exec(s.trim());
  const [y, m, d] = iso ? [+iso[1], +iso[2], +iso[3]] : eu ? [+eu[3], +eu[2], +eu[1]] : [0, 0, 0];
  if (!y) return null;
  const dt = new Date(y, m - 1, d, 12);
  return dt.getMonth() === m - 1 ? dt.toISOString() : null;
}

/** Matches a value against options by normalized label or alias. */
export function pick<T extends string>(s: string | undefined, options: Record<T, string[]>): T | null {
  if (!s) return null;
  const n = normHeader(s);
  for (const [k, names] of Object.entries(options) as [T, string[]][]) if (normHeader(k) === n || names.some((x) => normHeader(x) === n)) return k;
  return null;
}
