import type { Database, DemoUser } from '@/types';

/** Applies the user's own profile changes (employee record or account profile) on top of the base account. */
export function resolveUser(base: DemoUser | null, db: Database): DemoUser | null {
  if (!base) return null;
  const acc = db.accounts?.[base.id];
  const emp = base.employeeId ? db.employees.find((e) => e.id === base.employeeId) : null;
  const name = emp ? `${emp.firstName} ${emp.lastName}` : acc?.name || base.name;
  if (name === base.name) return base;
  return { ...base, name, shortName: emp ? emp.firstName : name.split(' ')[0] };
}

export const PASSWORD_RULES = [
  { id: 'len', label: 'Najmanje 8 karaktera', test: (p: string) => p.length >= 8 },
  { id: 'letter', label: 'Bar jedno slovo', test: (p: string) => /\p{L}/u.test(p) },
  { id: 'digit', label: 'Bar jedna cifra', test: (p: string) => /\d/.test(p) },
] as const;
