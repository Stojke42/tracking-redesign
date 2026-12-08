import { format } from 'date-fns';

export interface ExportColumn<T> {
  key: string;
  label: string;
  value: (row: T) => string | number | null | undefined;
}

export type ExportFormat = 'pdf' | 'xlsx' | 'csv';

const stamp = () => format(new Date(), 'yyyyMMdd-HHmm');
const safe = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function toCsv<T>(rows: T[], cols: ExportColumn<T>[]) {
  const esc = (v: unknown) => {
    let s = v === null || v === undefined ? '' : String(v);
    // Spreadsheet apps run a cell that starts with = + - @ as a formula: text like that is kept as text (numbers stay numbers)
    if (/^[=+\-@\t\r]/.test(s) && !/^[-+]?\d[\d.,\s]*%?$/.test(s)) s = `'${s}`;
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.map((c) => esc(c.label)).join(';'), ...rows.map((r) => cols.map((c) => esc(c.value(r))).join(';'))].join('\r\n');
}

let fontCache: { regular: string; bold: string } | null = null;
async function loadFonts() {
  if (fontCache) return fontCache;
  const toB64 = async (url: string) => {
    const buf = await (await fetch(url)).arrayBuffer();
    let binary = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  };
  fontCache = { regular: await toB64('/fonts/DejaVuSansCondensed.ttf'), bold: await toB64('/fonts/DejaVuSansCondensed-Bold.ttf') };
  return fontCache;
}

export async function exportRows<T>(
  rows: T[],
  cols: ExportColumn<T>[],
  fmt: ExportFormat,
  opts: { title: string; subtitle?: string; filename?: string },
): Promise<string> {
  const base = `${safe(opts.filename ?? opts.title)}-${stamp()}`;
  if (fmt === 'csv') {
    const name = `${base}.csv`;
    download(new Blob(['﻿' + toCsv(rows, cols)], { type: 'text/csv;charset=utf-8' }), name);
    return name;
  }
  if (fmt === 'xlsx') {
    const { default: writeXlsxFile } = await import('write-excel-file/browser');
    // values are written as typed cells (text stays text, never a formula)
    const cell = (v: string | number | null | undefined) => (v === null || v === undefined || v === '' ? null : typeof v === 'number' ? { value: v, type: Number } : { value: String(v), type: String });
    const data = [
      [{ value: opts.title, type: String, fontWeight: 'bold' as const }],
      [cell(opts.subtitle)],
      [],
      cols.map((c) => ({ value: c.label, type: String, fontWeight: 'bold' as const })),
      ...rows.map((r) => cols.map((c) => cell(c.value(r)))),
    ];
    const name = `${base}.xlsx`;
    download(await writeXlsxFile(data, { sheet: 'Izveštaj', columns: cols.map((c) => ({ width: Math.max(10, Math.min(40, c.label.length + 6)) })) }).toBlob(), name);
    return name;
  }
  const [{ jsPDF }, autoTable, fonts] = await Promise.all([import('jspdf'), import('jspdf-autotable'), loadFonts()]);
  const doc = new jsPDF({ orientation: cols.length > 6 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
  doc.addFileToVFS('DejaVu.ttf', fonts.regular);
  doc.addFont('DejaVu.ttf', 'DejaVu', 'normal');
  doc.addFileToVFS('DejaVu-Bold.ttf', fonts.bold);
  doc.addFont('DejaVu-Bold.ttf', 'DejaVu', 'bold');
  doc.setFont('DejaVu', 'bold');
  const w = doc.internal.pageSize.getWidth();
  doc.setFillColor(15, 33, 71);
  doc.rect(0, 0, w, 56, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.text('ST Fleet Solutions', 32, 34);
  doc.setFont('DejaVu', 'normal');
  doc.setFontSize(9);
  doc.text(`Generisano: ${format(new Date(), 'dd.MM.yyyy HH:mm')}`, w - 32, 34, { align: 'right' });
  doc.setTextColor(15, 23, 42);
  doc.setFont('DejaVu', 'bold');
  doc.setFontSize(13);
  doc.text(opts.title, 32, 84);
  doc.setFont('DejaVu', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  if (opts.subtitle) doc.text(opts.subtitle, 32, 100);
  (autoTable.default as unknown as (d: unknown, o: unknown) => void)(doc, {
    startY: 112,
    head: [cols.map((c) => c.label)],
    body: rows.map((r) => cols.map((c) => String(c.value(r) ?? ''))),
    styles: { font: 'DejaVu', fontSize: 7.5, cellPadding: 4, textColor: [30, 41, 59] },
    headStyles: { font: 'DejaVu', fontStyle: 'bold', fillColor: [43, 127, 255], textColor: 255 },
    alternateRowStyles: { fillColor: [245, 247, 251] },
    margin: { left: 32, right: 32 },
    didDrawPage: () => {
      const h = doc.internal.pageSize.getHeight();
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(`ST Fleet Solutions · strana ${doc.getNumberOfPages()}`, 32, h - 18);
    },
  });
  const name = `${base}.pdf`;
  doc.save(name);
  return name;
}

export function downloadText(content: string, filename: string, type = 'application/json') {
  download(new Blob([content], { type }), filename);
}
