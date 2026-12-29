// Every number on the home screen, worked out on the device from the snapshot.
// That is why switching business or month needs no trip to the server.
import type { Due, Owner, Snapshot } from './types';
import { shiftDay, shiftMonth } from './format.ts';

export type Scope = number | null;
export const inScope = (scope: Scope) => (x: { business_id: number }) => scope === null || x.business_id === scope;

export function balanceOf(s: Snapshot, scope: Scope, account: number): number {
  let t = 0;
  for (const [b, a, n] of s.balances) if (a === account && (scope === null || b === scope)) t += n;
  return t;
}
export function moneyIn(s: Snapshot, scope: Scope) {
  return s.accounts.filter((a) => a.kind === 'money').map((a) => ({ id: a.id, name: a.name, active: a.active, balance: balanceOf(s, scope, a.id) })).filter((a) => a.active || a.balance);
}
export function cashOf(s: Snapshot, scope: Scope) { return moneyIn(s, scope).reduce((t, a) => t + a.balance, 0); }

export type Month = { month: string; income: number; expense: number; profit: number };
export function monthly(s: Snapshot, scope: Scope, count: number): Month[] {
  const type = new Map(s.accounts.map((a) => [a.id, a.type])), now = s.today.slice(0, 7);
  const out = Array.from({ length: count }, (_, i) => ({ month: shiftMonth(now, i - count + 1), income: 0, expense: 0, profit: 0 }));
  const at = new Map(out.map((m) => [m.month, m]));
  for (const [ym, b, a, n] of s.months) {
    const m = at.get(ym);
    if (!m || (scope !== null && b !== scope)) continue;
    if (type.get(a) === 'Income') m.income -= n; else m.expense += n;
  }
  for (const m of out) m.profit = m.income - m.expense;
  return out;
}
export function spending(s: Snapshot, scope: Scope, month: string) {
  const sum = new Map<number, number>(), acc = new Map(s.accounts.map((a) => [a.id, a]));
  for (const [ym, b, a, n] of s.months) if (ym === month && acc.get(a)?.type === 'Expense' && (scope === null || b === scope)) sum.set(a, (sum.get(a) || 0) + n);
  return [...sum].filter((x) => x[1] > 0).map(([id, amount]) => ({ id, name: acc.get(id)!.name, amount })).sort((a, b) => b.amount - a.amount);
}
export type SubMonth = { month: string; users: number; amount: number; businesses: number[]; plans: { plan: string; users: number; amount: number }[] };
/** Subscription income by month, newest first. */
export function subscriptionMonths(s: Snapshot, scope: Scope): SubMonth[] {
  const out = new Map<string, SubMonth>();
  for (const x of s.subscriptions) {
    if (scope !== null && x.business_id !== scope) continue;
    const m = out.get(x.month) || { month: x.month, users: 0, amount: 0, businesses: [], plans: [] };
    m.users += x.users; m.amount += x.amount; m.plans.push(x); if (!m.businesses.includes(x.business_id)) m.businesses.push(x.business_id);
    out.set(x.month, m);
  }
  return [...out.values()].sort((a, b) => (a.month < b.month ? 1 : -1));
}
export const duesOf = (s: Snapshot, scope: Scope, account: 1100 | 2000): Due[] =>
  s.dues.filter((d) => d.account_id === account && inScope(scope)(d)).sort((a, b) => b.overdue - a.overdue || b.amount - a.amount);
export const isLow = (p: { active: boolean; reorder_level: number; qty: number }) => p.active && p.reorder_level > 0 && p.qty <= p.reorder_level;

/** Splits profit by share so the parts always add up to the whole, paisa included. */
export function splitProfit(total: number, shares: number[]): number[] {
  const sign = total < 0 ? -1 : 1, t = Math.abs(total), raw = shares.map((s) => (t * s) / 100), out = raw.map(Math.floor);
  let left = Math.round(t * shares.reduce((a, b) => a + b, 0) / 100) - out.reduce((a, b) => a + b, 0);
  raw.map((v, i) => [v - out[i], i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (left > 0) { out[i]++; left--; } });
  return out.map((v) => (v ? v * sign : 0));
}
export type OwnerStanding = Owner & { profit: number; balance: number };
export function ownerStandings(owners: Owner[], profit: number, paidOut: number): OwnerStanding[] {
  const parts = splitProfit(profit - paidOut, owners.map((o) => o.share));
  return owners.map((o, i) => ({ ...o, profit: parts[i], balance: o.put_in - o.took + parts[i] }));
}
export function ownersNow(s: Snapshot): OwnerStanding[] {
  let profit = 0;
  for (const a of s.accounts) if (a.type === 'Income' || a.type === 'Expense') profit -= balanceOf(s, null, a.id);
  return ownerStandings(s.owners, profit, balanceOf(s, null, 3300));
}

export type Alert = { kind: 'collect' | 'pay' | 'agreement' | 'stock' | 'backup'; name: string; date?: string | null; amount?: number; left?: string; party_id?: number; business_id?: number; id?: number };
export function alerts(s: Snapshot, scope: Scope): Alert[] {
  const name = new Map(s.parties.map((p) => [p.id, p.name])), out: Alert[] = [];
  for (const d of s.dues) if (d.overdue && inScope(scope)(d)) out.push({ kind: d.account_id === 1100 ? 'collect' : 'pay', name: name.get(d.party_id) || '', date: d.next_due, amount: d.overdue, party_id: d.party_id, business_id: d.business_id });
  for (const a of s.agreements) if (!a.closed && a.end_date && a.end_date <= shiftDay(s.today, 30) && inScope(scope)(a)) out.push({ kind: 'agreement', name: name.get(a.party_id) || '', date: a.end_date, amount: a.amount, id: a.id });
  out.sort((a, b) => ((a.date || '9') < (b.date || '9') ? -1 : 1));
  for (const p of s.products) if (isLow(p) && inScope(scope)(p)) out.push({ kind: 'stock', name: p.name, left: `${p.qty} ${p.unit}`, id: p.id });
  if (s.recent.length > 5 && (!s.last_backup || s.last_backup.slice(0, 10) < shiftDay(s.today, -7))) out.push({ kind: 'backup', name: '', date: s.last_backup?.slice(0, 10) });
  return out;
}

export function periodDates(kind: string, today: string, fiscalMonth: number): [string, string] {
  const month = today.slice(0, 7);
  if (kind === 'month') return [month + '-01', today];
  if (kind === 'last') return [shiftMonth(month, -1) + '-01', shiftDay(month + '-01', -1)];
  if (kind === 'year') { const y = Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) >= fiscalMonth ? 0 : 1); return [`${y}-${String(fiscalMonth).padStart(2, '0')}-01`, today]; }
  return ['', today];
}
