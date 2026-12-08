import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Upload, XCircle, type LucideIcon } from 'lucide-react';
import { Badge, Button, Checkbox, Modal, cn } from '@/components/ui';
import { toast } from '@/store/toast';
import { downloadTemplate, mapTable, readTableFile, type ImportColumn, type ImportResult, type ImportRow, type ParsedTable } from '@/lib/importTable';

/**
 * Generic "import from a spreadsheet" dialog: choose an .xlsx/.csv file, columns are matched by header,
 * every row is validated and previewed, and only valid rows are imported.
 */
export function ImportModal<T>({
  open,
  onClose,
  title,
  icon,
  columns,
  validate,
  onImport,
  settings,
  templateName,
  entityLabel,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  icon: LucideIcon;
  columns: ImportColumn[];
  /** Validates all rows at once (so duplicates inside the file can be found). */
  validate: (rows: ImportRow[]) => ImportResult<T>[];
  /** Saves valid items; returns how many were saved. */
  onImport: (items: T[]) => number;
  /** Default values shown above the file / preview (e.g. group, client). */
  settings?: ReactNode;
  templateName: string;
  /** Genitive plural used in texts, e.g. "vozila", "uređaja". */
  entityLabel: string;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [table, setTable] = useState<ParsedTable | null>(null);
  const [loading, setLoading] = useState(false);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) { setFile(null); setTable(null); setOnlyProblems(false); }
  }, [open]);

  const load = async (f: File | undefined) => {
    if (!f) return;
    setLoading(true);
    try {
      const grid = await readTableFile(f);
      setFile(f);
      setTable(mapTable(grid, columns));
    } catch (e) {
      toast.error('Fajl nije moguće pročitati', e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const results = useMemo(() => (table && !table.missingRequired.length ? validate(table.rows) : []), [table, validate]);
  const ok = results.filter((r) => r.item && !r.errors.length);
  const bad = results.length - ok.length;
  const warned = ok.filter((r) => r.warnings.length).length;
  const shown = results.map((r, i) => ({ r, line: table?.lineNumbers[i] ?? i + 2 })).filter(({ r }) => !onlyProblems || r.errors.length || r.warnings.length);

  const run = () => {
    const n = onImport(ok.map((r) => r.item as T));
    if (n > 0) {
      toast.success(`Uvezeno ${n} ${entityLabel}`, bad ? `${bad} redova sa greškom je preskočeno` : file?.name);
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={icon}
      size="xl"
      title={title}
      subtitle="Uvoz iz Excel (.xlsx) ili CSV tabele – prvi red sa nazivima kolona, svaki sledeći red je jedan zapis"
      footer={
        <>
          {table ? <Button variant="outline" onClick={() => { setTable(null); setFile(null); }}>Drugi fajl</Button> : <Button variant="outline" onClick={onClose}>Otkaži</Button>}
          <Button variant="primary" icon={Upload} disabled={!ok.length} onClick={run}>
            {ok.length ? `Uvezi ${ok.length} ${entityLabel}` : 'Uvezi'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {settings && <div className="rounded-lg border border-secondary bg-secondary/40 p-3">{settings}</div>}

        {!table ? (
          <>
            <label
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); void load(e.dataTransfer.files[0]); }}
              className={cn(
                'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition',
                drag ? 'border-brand-500 bg-brand-50' : 'border-secondary hover:border-brand-300 hover:bg-secondary/40',
              )}
            >
              <FileSpreadsheet size={32} className="text-brand-600" />
              <span className="text-sm font-semibold text-primary">{loading ? 'Učitavanje…' : 'Prevucite fajl ovde ili kliknite za izbor'}</span>
              <span className="text-xs text-tertiary">.xlsx ili .csv (razdvojeno sa ; ili ,)</span>
              <input ref={inputRef} type="file" accept=".xlsx,.csv,.txt" className="sr-only" onChange={(e) => void load(e.target.files?.[0])} />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-primary">Kolone tabele</p>
              <Button size="sm" variant="outline" icon={Download} onClick={() => void downloadTemplate(columns, templateName)}>Preuzmi šablon (.xlsx)</Button>
            </div>
            <div className="grid grid-cols-1 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-2">
              {columns.map((c) => (
                <div key={c.key} className="flex items-baseline gap-2">
                  <span className={cn('font-medium', c.required ? 'text-primary' : 'text-secondary')}>{c.label}{c.required && <span className="text-red-600"> *</span>}</span>
                  <span className="truncate text-xs text-tertiary">{c.hint ?? (c.example ? `npr. ${c.example}` : '')}</span>
                </div>
              ))}
            </div>
            <p className="text-xs text-tertiary">Kolone označene sa * su obavezne. Redosled kolona nije bitan, a kolone koje sistem ne prepoznaje se zanemaruju.</p>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <FileSpreadsheet size={16} className="text-brand-600" />
              <span className="font-semibold text-primary">{file?.name}</span>
              <span className="text-tertiary">· {table.rows.length} redova</span>
              <span className="flex-1" />
              {!table.missingRequired.length && (
                <>
                  <Badge tone="green" icon={CheckCircle2}>{ok.length} ispravnih</Badge>
                  {warned > 0 && <Badge tone="amber" icon={AlertTriangle}>{warned} sa napomenom</Badge>}
                  {bad > 0 && <Badge tone="red" icon={XCircle}>{bad} sa greškom</Badge>}
                </>
              )}
            </div>
            {table.missingRequired.length > 0 && (
              <div className="rounded-lg bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200">
                U tabeli nedostaju obavezne kolone: <b>{table.missingRequired.join(', ')}</b>. Proverite nazive kolona u prvom redu ili preuzmite šablon.
              </div>
            )}
            {table.unknownHeaders.length > 0 && (
              <p className="text-xs text-tertiary">Zanemarene kolone: {table.unknownHeaders.join(', ')}</p>
            )}
            {results.length > 0 && (
              <>
                <Checkbox checked={onlyProblems} onChange={setOnlyProblems} label="Prikaži samo redove sa greškom ili napomenom" />
                <div className="max-h-[46vh] overflow-auto rounded-lg border border-secondary">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-secondary text-left text-xs text-tertiary">
                      <tr><th className="px-3 py-2 font-medium">Red</th><th className="px-3 py-2 font-medium">Zapis</th><th className="px-3 py-2 font-medium">Status</th></tr>
                    </thead>
                    <tbody>
                      {shown.map(({ r, line }) => (
                        <tr key={line} className={cn('border-t border-secondary align-top', r.errors.length ? 'bg-red-50/60' : '')}>
                          <td className="px-3 py-2 font-mono text-xs text-tertiary">{line}</td>
                          <td className="px-3 py-2 font-medium text-primary">{r.label || <span className="text-tertiary">—</span>}</td>
                          <td className="px-3 py-2">
                            {r.errors.length ? (
                              <ul className="space-y-0.5 text-red-700">{r.errors.map((e) => <li key={e} className="flex gap-1.5"><XCircle size={14} className="mt-0.5 shrink-0" />{e}</li>)}</ul>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-green-700"><CheckCircle2 size={14} />Spremno za uvoz</span>
                            )}
                            {r.warnings.length > 0 && <ul className="mt-0.5 space-y-0.5 text-amber-700">{r.warnings.map((w) => <li key={w} className="flex gap-1.5"><AlertTriangle size={14} className="mt-0.5 shrink-0" />{w}</li>)}</ul>}
                          </td>
                        </tr>
                      ))}
                      {!shown.length && <tr><td colSpan={3} className="px-3 py-6 text-center text-tertiary">Nema redova sa greškom.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            {!table.missingRequired.length && !table.rows.length && <p className="text-sm text-tertiary">Tabela nema redova sa podacima.</p>}
          </>
        )}
      </div>
    </Modal>
  );
}
