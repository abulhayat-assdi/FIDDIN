// Every number on the home screen, worked out on the device from the snapshot.
// That is why switching business or month needs no trip to the server.
import type { Due, Share, Snapshot } from './types';
import { shiftDay, shiftMonth } from './format.ts';

export type Scope = number | null;
export const inScope = (scope: Scope) => (x: { business_id: number }) => scope === null || x.business_id === scope;

export function balanceOf(s: Snapshot, scope: Scope, account: number): number {
  let t = 0;
  for (const [b, a, n] of s.balances) if (a === account && (scope === null || b === scope)) t += n;
  return t;
}
/** The money in hand is one sum. bKash, bank or cash only says how an entry was paid. */
export function cashOf(s: Snapshot, scope: Scope) { return s.accounts.reduce((t, a) => (a.kind === 'money' ? t + balanceOf(s, scope, a.id) : t), 0); }

/**
 * Where the money in hand comes from: what was put in, earned and spent since the start, and what is tied up in other things.
 * Every entry has two sides, so these always add up to the money in hand to the paisa.
 */
export function tally(s: Snapshot, scope: Scope): { name: string; v: number }[] {
  const acc = new Map(s.accounts.map((a) => [a.id, a])), ho = headOffice(s), away = scope === ho ? 'Sent to your businesses' : 'From the head office', sum = new Map<string, number>();
  const kinds: Record<number, string> = { 3000: 'Put in by owners', 3100: 'Taken by owners', 3200: 'Put in by investors', 3300: 'Paid to investors', 3900: 'Opening balances', 1600: away, 2200: away, 3400: scope === ho ? 'Profit from your businesses' : 'Profit sent to the head office', 1200: 'Products in stock', 1300: 'Equipment', 1100: 'Customers still to pay', 2000: 'Suppliers still to pay', 2100: 'Loans', 1400: 'Invested elsewhere', 1500: 'Salary in advance' };
  const order = ['Opening balances', 'Put in by owners', 'Put in by investors', away, 'Loans', 'Earned', 'Profit from your businesses', 'Spent'];
  for (const [b, a, n] of s.balances) { const x = acc.get(a); if (!x || x.kind === 'money' || (scope !== null && b !== scope)) continue; const k = x.type === 'Income' ? 'Earned' : x.type === 'Expense' ? 'Spent' : kinds[a] || x.name; sum.set(k, (sum.get(k) || 0) - n); }
  const at = (k: string) => { const i = order.indexOf(k); return i < 0 ? order.length : i; };
  return [...sum].filter((x) => x[1]).map(([name, v]) => ({ name, v })).sort((x, y) => at(x.name) - at(y.name));
}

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

/* ---------- the head office, its businesses and their owners ---------- */

export const headOffice = (s: Snapshot) => s.businesses.find((b) => b.head_office)?.id ?? null;
/** Who owns what part of a business in a month. The newest split that had started by then. */
export function sharesIn(s: Snapshot, business: number, month: string): Share[] {
  let from = '';
  for (const x of s.shares) if (x.business_id === business && x.from <= month && x.from > from) from = x.from;
  return s.shares.filter((x) => x.business_id === business && x.from === from);
}
export type Standing = { owner_id: number | null; name: string; share: number; salary: number; put_in: number; profit: number; took: number; paid: number; balance: number };
type Books = Pick<Snapshot, 'profits' | 'stakes'>;
/** Each month's profit of every business, split by the shares of that month. The head office's part joins the head office's own month. */
function splitAll(s: Snapshot, profits: Snapshot['profits']) {
  const ho = headOffice(s), out: { business: number; month: string; owner: number | null; amount: number }[] = [], own = new Map<string, number>();
  const split = (business: number, month: string, net: number) => { const rows = sharesIn(s, business, month), parts = splitProfit(net, rows.map((r) => r.share)); rows.forEach((r, i) => { out.push({ business, month, owner: r.owner_id, amount: parts[i] }); if (r.owner_id === null) own.set(month, (own.get(month) || 0) + parts[i]); }); };
  for (const [month, b, net] of profits) if (b !== ho) split(b, month, net); else own.set(month, (own.get(month) || 0) + net);
  if (ho) for (const [month, net] of own) split(ho, month, net);
  return out;
}
/** What every owner put in, earned, took and still has: in one business, or in all of them together. */
export function standings(s: Snapshot, scope: Scope, books: Books = s): Standing[] {
  const ho = headOffice(s), out = new Map<number | null, Standing>(), now = s.today.slice(0, 7);
  const at = (id: number | null) => { let x = out.get(id); if (!x) out.set(id, (x = { owner_id: id, name: id === null ? s.businesses.find((b) => b.id === ho)?.name || '' : s.owners.find((o) => o.id === id)?.name || '', share: 0, salary: 0, put_in: 0, profit: 0, took: 0, paid: 0, balance: 0 })); return x; };
  if (scope !== null || ho) for (const r of sharesIn(s, scope ?? ho!, now)) { const x = at(r.owner_id); x.share = r.share; x.salary = r.salary; }
  for (const p of splitAll(s, books.profits)) if (scope === null ? p.owner !== null : p.business === scope) at(p.owner).profit += p.amount;
  for (const [owner, b, put, took, salary] of books.stakes) if (scope === null || b === scope) { const x = at(owner); x.put_in += put; x.took += took; x.paid += salary; }
  if (scope !== null && scope !== ho && out.has(null) && books === s) { const x = at(null); x.put_in = sentTo(s, scope); x.took = balanceOf(s, scope, 3400); }
  for (const x of out.values()) x.balance = x.put_in + x.profit - x.took;
  return [...out.values()].filter((x) => x.share || x.put_in || x.took || x.profit || x.paid);
}
/** What the head office sent a business, less what came back. */
export const sentTo = (s: Snapshot, business: number) => s.funds.find((f) => f[0] === headOffice(s) && f[1] === business)?.[2] || 0;

/** The months of the home screen. The head office also earns its part of what every business made. */
export function monthsOf(s: Snapshot, scope: Scope, count: number): Month[] {
  const out = monthly(s, scope, count);
  if (scope === null || scope !== headOffice(s)) return out;
  for (const m of out) for (const x of monthSheet(s, scope, m.month).from) if (x.amount > 0) m.income += x.amount; else m.expense -= x.amount;
  for (const m of out) m.profit = m.income - m.expense;
  return out;
}

export type LoanMonth = { party_id: number; business_id: number; owed: number; charge: number; back: number; paidCharge: number; paidBack: number; leftCharge: number; leftBack: number };
/** What a month asks for each loan by its plan, and what of it was paid. A loan starts to cost the month after it came. */
export function loansIn(s: Snapshot, scope: Scope, month: string): LoanMonth[] {
  const out = new Map<string, LoanMonth>(), at = (p: number, b: number) => { const k = `${p}|${b}`; let x = out.get(k); if (!x) out.set(k, (x = { party_id: p, business_id: b, owed: 0, charge: 0, back: 0, paidCharge: 0, paidBack: 0, leftCharge: 0, leftBack: 0 })); return x; };
  for (const x of s.positions) if (x.account_id === 2100 && inScope(scope)(x)) at(x.party_id, x.business_id).owed = x.amount;
  for (const [m, b, p, back, charge] of s.loan_paid) if (scope === null || b === scope) { const x = at(p, b); if (m >= month) x.owed += back; if (m === month) { x.paidBack += back; x.paidCharge += charge; } }
  const loans = s.agreements.filter((a) => a.direction === 'In' && a.kind === 'Loan' && inScope(scope)(a));
  for (const x of out.values()) {
    const mine = loans.filter((a) => a.party_id === x.party_id && a.business_id === x.business_id), old = mine.filter((a) => a.day.slice(0, 7) < month && !a.closed), all = old.reduce((t, a) => t + a.amount, 0);
    for (const a of mine) if (a.day.slice(0, 7) >= month) x.owed -= a.amount;
    x.owed = Math.max(0, x.owed);
    for (const a of old) { const part = (x.owed * a.amount) / all; x.charge += Math.round((part * a.charge_pct) / 100); x.back += Math.min(Math.round(part), Math.round((a.amount * a.back_pct) / 100)); }
    x.leftCharge = Math.max(0, x.charge - x.paidCharge); x.leftBack = Math.max(0, x.back - x.paidBack);
  }
  return [...out.values()];
}

export type Part = { what: 'salary' | 'profit' | 'head'; owner_id: number | null; employee_id: number | null; name: string; pct: number; amount: number; paid: number };
export type MonthSheet = {
  business: number; month: string; earned: { id: number; name: string; amount: number }[]; goods: number; costs: { id: number; name: string; amount: number }[]; from: { business_id: number; amount: number; sent: number }[];
  profit: number; loans: LoanMonth[]; loanBack: number; loanLeft: number; pool: number; salaries: Part[]; divide: number; parts: Part[];
};
/**
 * One month of one business, the way the owners share it: what came in, less every cost and the month's loan payment,
 * is what there is to share. Salaries that are a percent of it go first, the rest is split by ownership.
 */
export function monthSheet(s: Snapshot, business: number, month: string): MonthSheet {
  const acc = new Map(s.accounts.map((a) => [a.id, a])), ho = headOffice(s), isHead = business === ho;
  const rows = s.months.filter((x) => x[0] === month && x[1] === business), list = (type: string, sign: number) => rows.filter((x) => acc.get(x[2])?.type === type && x[2] !== 5000 && x[2] !== 5250).map((x) => ({ id: x[2], name: acc.get(x[2])!.name, amount: x[3] * sign })).sort((a, b) => b.amount - a.amount);
  const earned = list('Income', -1), costs = list('Expense', 1), goods = rows.find((x) => x[2] === 5000)?.[3] || 0, sum = (l: { amount: number }[]) => l.reduce((t, x) => t + x.amount, 0);
  const paidOf = (account: number, owner: number | null, employee: number | null) => s.paid.filter((x) => x.month === month && x.business_id === business && x.account_id === account && x.owner_id === owner && x.employee_id === employee).reduce((t, x) => t + x.amount, 0);
  const from = isHead ? s.businesses.filter((b) => !b.head_office).map((b) => { const m = monthSheet(s, b.id, month), mine = m.parts.find((p) => p.what === 'head'); return { business_id: b.id, amount: mine?.amount || 0, sent: mine?.paid || 0 }; }).filter((x) => x.amount || x.sent) : [];
  const profit = sum(earned) + sum(from) - goods - sum(costs), loans = loansIn(s, business, month).filter((l) => l.charge || l.back || l.paidBack || l.paidCharge);
  const loanBack = loans.reduce((t, l) => t + l.paidBack + l.leftBack, 0), loanCharge = loans.reduce((t, l) => t + l.leftCharge, 0), pool = profit - loanCharge - loanBack, share = Math.max(0, pool);
  const shares = sharesIn(s, business, month), cut = (pct: number) => Math.round((share * pct) / 100);
  const salaries: Part[] = [
    ...shares.filter((x) => x.owner_id !== null && (x.salary || paidOf(5250, x.owner_id, null))).map((x) => ({ what: 'salary' as const, owner_id: x.owner_id, employee_id: null, name: s.owners.find((o) => o.id === x.owner_id)?.name || '', pct: x.salary, amount: cut(x.salary), paid: paidOf(5250, x.owner_id, null) })),
    ...s.employees.filter((e) => e.business_id === business && ((e.active && e.profit_pct) || paidOf(5250, null, e.id))).map((e) => ({ what: 'salary' as const, owner_id: null, employee_id: e.id, name: e.name, pct: e.active ? e.profit_pct : 0, amount: e.active ? cut(e.profit_pct) : 0, paid: paidOf(5250, null, e.id) })),
  ];
  // With nothing to share, only a loss is split: the head office has to know about it.
  const divide = pool > 0 ? pool - sum(salaries) : Math.min(0, profit), cuts = splitProfit(divide, shares.map((x) => x.share));
  const parts: Part[] = shares.map((x, i) => ({ what: x.owner_id === null ? 'head' : 'profit', owner_id: x.owner_id, employee_id: null, name: x.owner_id === null ? s.businesses.find((b) => b.id === ho)?.name || '' : s.owners.find((o) => o.id === x.owner_id)?.name || '', pct: x.share, amount: cuts[i], paid: x.owner_id === null ? s.paid.filter((p) => p.month === month && p.business_id === business && p.account_id === 3400).reduce((t, p) => t + p.amount, 0) : paidOf(3100, x.owner_id, null) }));
  return { business, month, earned, goods, costs, from, profit, loans, loanBack, loanLeft: loans.reduce((t, l) => t + l.leftCharge + l.leftBack, 0), pool, salaries, divide, parts };
}
export const leftOf = (p: Part) => Math.max(0, p.amount - p.paid);
/** Fixed monthly salaries of the staff, with what was paid for the month. */
export function payroll(s: Snapshot, scope: Scope, month: string) {
  return s.employees.filter((e) => inScope(scope)(e)).map((e) => ({ e, paid: s.paid.filter((x) => x.month === month && x.employee_id === e.id && x.account_id === 5200).reduce((t, x) => t + x.amount, 0) }))
    .filter(({ e, paid }) => paid || (e.active && e.salary > 0 && (!e.join_date || e.join_date.slice(0, 7) <= month))).map((x) => ({ ...x, left: x.e.active ? Math.max(0, x.e.salary - x.paid) : 0 }));
}

export type Alert = { kind: 'collect' | 'pay' | 'agreement' | 'stock' | 'backup' | 'short' | 'loan' | 'share'; name: string; date?: string | null; amount?: number; left?: string; party_id?: number; business_id?: number; id?: number; month?: string };
export function alerts(s: Snapshot, scope: Scope): Alert[] {
  const name = new Map(s.parties.map((p) => [p.id, p.name])), out: Alert[] = [];
  for (const d of s.dues) if (d.overdue && inScope(scope)(d)) out.push({ kind: d.account_id === 1100 ? 'collect' : 'pay', name: name.get(d.party_id) || '', date: d.next_due, amount: d.overdue, party_id: d.party_id, business_id: d.business_id });
  for (const a of s.agreements) if (!a.closed && a.end_date && a.end_date <= shiftDay(s.today, 30) && inScope(scope)(a)) out.push({ kind: 'agreement', name: name.get(a.party_id) || '', date: a.end_date, amount: a.amount, id: a.id });
  const ho = headOffice(s), month = s.today.slice(0, 7), last = shiftMonth(month, -1);
  // Spent more than it was given: the head office can send the difference.
  for (const b of s.businesses) if (b.active && b.id !== ho && (scope === null || scope === ho || scope === b.id)) { const have = cashOf(s, b.id); if (have < 0) out.push({ kind: 'short', name: b.name, amount: -have, business_id: b.id, date: '0' }); }
  for (const l of loansIn(s, scope, month)) if (l.leftCharge + l.leftBack) out.push({ kind: 'loan', name: name.get(l.party_id) || '', amount: l.leftCharge + l.leftBack, party_id: l.party_id, business_id: l.business_id, month });
  for (const b of s.businesses) if (b.active && (scope === null || scope === b.id)) { const m = monthSheet(s, b.id, last), left = [...m.salaries, ...m.parts].reduce((t, p) => t + leftOf(p), 0); if (m.pool > 0 && left > 0) out.push({ kind: 'share', name: b.name, amount: left, business_id: b.id, month: last }); }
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
