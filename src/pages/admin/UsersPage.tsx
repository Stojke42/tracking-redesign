import { useState } from 'react';
import { Check, Minus, Pencil, ShieldCheck } from 'lucide-react';
import { Avatar, Badge, Button, Card, DataTable, PageHeader, Tabs, type Column } from '@/components/ui';
import { PageContainer } from '@/components/layout/AppShell';
import { useLookups, useScope } from '@/hooks/useScope';
import { ROLE_LABELS } from '@/lib/labels';
import { PERMISSION_LABELS, ROLE_PERMISSIONS } from '@/lib/permissions';
import { EmployeeFormModal } from '../EmployeesPage';
import type { Employee, Permission, RoleKey } from '@/types';

const ROLES: RoleKey[] = ['superadmin', 'customer_admin', 'fleet_admin', 'fleet_manager', 'driver', 'gps_integrator'];
const ALL_PERMS = Object.keys(PERMISSION_LABELS) as Permission[];

export function UsersPage() {
  const scope = useScope();
  const lk = useLookups();
  const [tab, setTab] = useState<'matrix' | 'users'>('users');
  const [edit, setEdit] = useState<Employee | null>(null);
  const cols: Column<Employee>[] = [
    { key: 'n', header: 'Korisnik', render: (e) => <div className="flex items-center gap-2.5"><Avatar name={`${e.firstName} ${e.lastName}`} size={28} /><div><div className="font-semibold">{e.firstName} {e.lastName}</div><div className="text-[11px] text-slate-400">{e.email}</div></div></div>, sortValue: (e) => e.lastName },
    { key: 'r', header: 'Uloga', render: (e) => <Badge tone="blue">{ROLE_LABELS[e.role]}</Badge>, sortValue: (e) => e.role },
    { key: 'scope', header: 'Opseg', render: (e) => (e.role === 'customer_admin' ? <span className="text-xs">Ceo klijent ({lk.customers.get(e.customerId)?.name})</span> : <span className="text-xs">{e.groupIds.map((g) => lk.groups.get(g)?.name).join(', ')}</span>) },
    { key: 'x', header: 'Dodatna prava', render: (e) => <div className="flex flex-wrap gap-1">{e.extraPermissions.length ? e.extraPermissions.map((p) => <Badge key={p} tone="violet">{PERMISSION_LABELS[p]}</Badge>) : <span className="text-slate-300">—</span>}</div> },
    { key: 'a', header: '', align: 'right', render: (e) => scope.can('employees.manage') && <Button size="xs" variant="outline" icon={Pencil} onClick={(ev) => { ev.stopPropagation(); setEdit(e); }}>Prava</Button> },
  ];
  return (
    <PageContainer>
      <PageHeader icon={ShieldCheck} title="Korisnička prava" subtitle="Uloge, matrica dozvola i pojedinačno dodeljena prava. Dozvole se primenjuju na nivou podataka." />
      <Tabs className="mb-5" value={tab} onChange={setTab} tabs={[{ id: 'users', label: 'Korisnici i dodatna prava' }, { id: 'matrix', label: 'Matrica uloga' }]} />
      {tab === 'users' && <DataTable rows={scope.employees.filter((e) => e.role !== 'driver' || e.extraPermissions.length)} columns={cols} rowKey={(e) => e.id} searchText={(e) => `${e.firstName} ${e.lastName}`} onRowClick={(e) => scope.can('employees.manage') && setEdit(e)} />}
      {tab === 'matrix' && (
        <Card padded={false} className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/60">
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Dozvola</th>
                {ROLES.map((r) => <th key={r} className="px-2 py-3 text-center text-[11px] font-semibold text-slate-600 dark:text-slate-300">{ROLE_LABELS[r]}</th>)}
              </tr>
            </thead>
            <tbody>
              {ALL_PERMS.map((p) => (
                <tr key={p} className="border-b border-slate-100 hover:bg-slate-50/60 dark:border-slate-800 dark:hover:bg-slate-800/30">
                  <td className="px-4 py-2 text-slate-700 dark:text-slate-200">{PERMISSION_LABELS[p]}<span className="ml-2 font-mono text-[10px] text-slate-400">{p}</span></td>
                  {ROLES.map((r) => (
                    <td key={r} className="px-2 py-2 text-center">
                      {ROLE_PERMISSIONS[r].includes(p) ? <Check size={16} className="mx-auto text-emerald-500" /> : <Minus size={14} className="mx-auto text-slate-200 dark:text-slate-700" />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <EmployeeFormModal open={!!edit} employee={edit} onClose={() => setEdit(null)} />
    </PageContainer>
  );
}
