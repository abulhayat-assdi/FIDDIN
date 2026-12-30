// Puts the figures of one business, or of all of them, on the sheets of an Excel file.
import type { Report, Snapshot } from './types';
import { balanceOf, cashOf, headOffice, leftOf, loansIn, monthSheet, payroll, sharesIn, standings, tally, type Scope } from './derive.ts';
import { kindName, longMonth, niceDay } from './format.ts';
import { letter, serial, type Cell, type Look, type Sheet } from './xlsx.ts';

export type SheetEntry = {
  id: number; day: string; kind: string; note?: string; cash: number; amount: number; method?: string; businesses: number[]; who?: string; month?: string; costs?: [number, number][];
  items?: [string, string, number, number][]; number?: string; open?: number; by?: string; route?: [number, number]; plans?: [string, string, number, number][];
};
export type MonthRow = [string, number, number, number];
type Col<T> = { t: string; w: number; look?: Look; sum?: boolean; v: (x: T) => string | number | null | undefined };

const tk = (p: number) => Math.round(p) / 100;
/** Moves the letters of a list so the longest ones still fit, within reason. */
const fit = (least: number, texts: (string | number | null | undefined)[], most = 46) => Math.min(most, Math.max(least, ...texts.slice(0, 2000).map((x) => String(x ?? '').length * 1.08 + 2)));

export function build(s: Snapshot, o: { scope: Scope; from: string; to: string; report: Report; months: MonthRow[]; entries: SheetEntry[] }): { title: string; sheets: Sheet[] } {
  const { scope, report: r, entries } = o, ho = headOffice(s), one = scope !== null, biz = (id: number) => s.businesses.find((b) => b.id === id)?.name || '', acc = new Map(s.accounts.map((a) => [a.id, a])), who = (id: number) => s.parties.find((p) => p.id === id)?.name || '';
  const mine = <T extends { business_id: number }>(l: T[]) => l.filter((x) => !one || x.business_id === scope), title = one ? biz(scope) : `${s.settings.company_name}, all businesses`, period = `${o.from ? niceDay(o.from) : 'From the start'} to ${niceDay(o.to)}`, unit = `amounts in ${s.settings.currency}`;
  const top = (name: string, note: string, width: number): { rows: Cell[][]; merges: string[]; heights: Record<number, number> } => ({ rows: [[{ v: `${title}: ${name}`, look: 'title' }, ...Array.from({ length: width - 1 }, (): Cell => ({ v: null, look: 'title' }))], [{ v: note, look: 'sub' }, ...Array.from({ length: width - 1 }, (): Cell => ({ v: null, look: 'sub' }))], []], merges: [`A1:${letter(width - 1)}1`, `A2:${letter(width - 1)}2`], heights: { 0: 36, 1: 22, 2: 8 } });
  /** A list with a heading that stays in view, a filter on every column, and totals that follow the filter. */
  function list<T>(name: string, note: string, cols: Col<T>[], rows: T[]): Sheet | null {
    if (!rows.length) return null;
    const t = top(name, note, cols.length), head = 4, last = head + rows.length, side = (c: Col<T>) => c.look === 'money' || c.look === 'qty' || c.look === 'pct', body = rows.map((x) => cols.map((c): Cell => { const v = c.v(x); return { v: v ?? null, look: c.look || 'text' }; }));
    const total = cols.map((c, i): Cell => (c.sum ? { v: Math.round(body.reduce((a, b) => a + (Number((b[i] as { v: number }).v) || 0), 0) * 1000) / 1000, f: `SUBTOTAL(109,${letter(i)}${head + 1}:${letter(i)}${last})`, look: c.look === 'qty' ? 'totalQty' : 'totalMoney' } : { v: i ? null : 'Total', look: 'total' }));
    return { name, cols: cols.map((c, i) => (c.look ? c.w : fit(c.w, body.map((b) => (b[i] as { v: string }).v)))), rows: [...t.rows, cols.map((c): Cell => ({ v: c.t, look: side(c) ? 'headRight' : 'head' })), ...body, ...(cols.some((c) => c.sum) ? [total] : [])], heights: { ...t.heights, 3: 24, ...(cols.some((c) => c.sum) && { [last]: 22 }) }, merges: t.merges, freeze: head, filter: `A${head}:${letter(cols.length - 1)}${last}` };
  }
  const day = (d: string | null | undefined) => (d ? serial(d) : null), where = <T,>(f: (x: T) => string): Col<T>[] => (one ? [] : [{ t: 'Business', w: 16, v: f }]), names = (e: SheetEntry) => e.businesses.map(biz).join(', ');
  const dated = `${period}, ${unit}`, now = `On ${niceDay(s.today)}, ${unit}`;

  /* ---------- the first sheet: the whole picture ---------- */
  const sum = (type: string, only?: (id: number) => boolean) => r.period.reduce((t, [id, n]) => t + (acc.get(id)?.type === type && (!only || only(id)) ? n : 0), 0);
  const earned = -sum('Income'), goods = sum('Expense', (id) => id === 5000), costs = sum('Expense', (id) => id !== 5000), first = top('Summary', dated, 6), put = first.rows;
  const part = (...t: string[]) => { put.push([], Array.from({ length: 6 }, (_, i): Cell => ({ v: t[i] || null, look: i ? 'partRight' : 'part' }))); }, line = (label: string, v: number, look: Look = 'money') => put.push([{ v: label, look: look === 'moneyStrong' ? 'strong' : 'text' }, { v: tk(v), look }]);
  const wide = (cells: [string | number | null, Look][]) => put.push(cells.map(([v, look]) => ({ v, look })));
  if (!one) {
    const net = (b: number, f: (id: number) => boolean) => o.months.reduce((t, x) => t + (x[1] === b && f(x[2]) ? x[3] : 0), 0);
    part('Businesses', 'Head office owns', 'Money in hand', 'Earned', 'Spent', 'Profit'); for (const b of s.businesses.filter((x) => x.active || cashOf(s, x.id))) { const inc = -net(b.id, (id) => acc.get(id)?.type === 'Income'), out = net(b.id, (id) => acc.get(id)?.type === 'Expense'), own = sharesIn(s, b.id, s.today.slice(0, 7)).find((x) => x.owner_id === null)?.share; wide([[b.name, 'strong'], [b.id === ho ? null : own ?? 0, 'pct'], [tk(cashOf(s, b.id)), 'money'], [tk(inc), 'money'], [tk(out), 'money'], [tk(inc - out), 'moneyStrong']]); }
  }
  part('Money'); line('Money at the start', r.opening_money); for (const [k, v] of r.cash_flow) line(kindName(k), v); line('Money at the end', r.closing_money, 'moneyStrong');
  part('Profit and loss'); line('Earned', earned); if (goods) line('Cost of the goods sold', -goods); line('Expenses', -costs); line('Profit', earned - goods - costs, 'moneyStrong');
  part('Today'); line('Money in hand', cashOf(s, scope), 'moneyStrong');
  for (const [k, v] of [['Products in stock, at cost', balanceOf(s, scope, 1200)], ['Equipment, at cost', balanceOf(s, scope, 1300)], ['Customers owe you', balanceOf(s, scope, 1100)], ['You owe suppliers', -balanceOf(s, scope, 2000)], ['Loans to repay', -balanceOf(s, scope, 2100)], ['Invested elsewhere', balanceOf(s, scope, 1400)], ['Salary paid in advance', balanceOf(s, scope, 1500)]] as [string, number][]) if (v) line(k, v);
  part('Where the money in hand comes from'); for (const x of tally(s, scope)) line(x.name, x.v); line('Money in hand', cashOf(s, scope), 'moneyStrong');
  const owners = standings(s, scope);
  if (owners.length) { part('Owners, to date', 'Share', 'Put in', 'Profit', 'Took out', 'Has in it'); for (const x of owners) wide([[x.name, 'strong'], [x.share || null, 'pct'], [tk(x.put_in), 'money'], [tk(x.profit), 'money'], [tk(x.took), 'money'], [tk(x.balance), 'moneyStrong']]); }
  put.push([], [{ v: `Made on ${niceDay(s.today)} by ${s.user.name || 'the app'}`, look: 'mute' }]);
  const sheets: (Sheet | null)[] = [{ name: 'Summary', cols: [40, 17, 17, 17, 17, 17], rows: put, merges: first.merges, heights: first.heights, tall: true }];

  /* ---------- every entry, with the money left after it ---------- */
  let have = tk(r.opening_money); const lefts = new Map<number, number>(); for (const e of entries) lefts.set(e.id, (have = Math.round((have + tk(e.cash)) * 100) / 100));
  const detail = (e: SheetEntry) => [e.number, e.route && `${biz(e.route[0])} to ${biz(e.route[1])}`, ...(e.plans || []).map((p) => `${p[2]} ${p[2] === 1 ? 'user' : 'users'}${p[1] ? ` of ${p[1]}` : ''}, ${longMonth(p[0])}`), ...(e.kind === 'purchase' || e.kind.includes('stock') || e.kind === 'sale' ? (e.items || []).map((x) => `${Math.abs(x[2])} ${x[1]} ${x[0]}`) : []), ...(e.costs || []).filter(([id]) => acc.get(id)?.kind === 'category').map(([id]) => acc.get(id)!.name), e.month && longMonth(e.month)].filter(Boolean).join(', ');
  sheets.push(list('All entries', dated, [{ t: 'Date', w: 13, look: 'date', v: (e) => day(e.day) }, { t: 'What', w: 20, v: (e) => kindName(e.kind) }, ...where(names), { t: 'Details', w: 26, v: detail }, { t: 'Who', w: 16, v: (e) => e.who }, { t: 'Method', w: 11, v: (e) => e.method }, { t: 'Note', w: 18, v: (e) => e.note }, { t: 'Entered by', w: 13, v: (e) => e.by }, { t: 'Money in', w: 15, look: 'money', sum: true, v: (e) => (e.cash > 0 ? tk(e.cash) : null) }, { t: 'Money out', w: 15, look: 'money', sum: true, v: (e) => (e.cash < 0 ? tk(-e.cash) : null) }, { t: 'Money in hand', w: 17, look: 'money', v: (e) => lefts.get(e.id) }], entries));
  type Side = { e: SheetEntry; id: number; v: number };
  const side = (type: string, sign: number): Side[] => entries.flatMap((e) => (e.costs || []).filter(([id]) => acc.get(id)?.type === type && id !== 5000).map(([id, n]) => ({ e, id, v: n * sign }))), cols = (what: string, whom: string): Col<Side>[] => [{ t: 'Date', w: 13, look: 'date', v: (x) => day(x.e.day) }, { t: what, w: 22, v: (x) => acc.get(x.id)?.name }, ...where<Side>((x) => names(x.e)), { t: whom, w: 18, v: (x) => x.e.who }, { t: 'Method', w: 11, v: (x) => x.e.method || (x.e.open ? 'Pay later' : '') }, { t: 'Note', w: 20, v: (x) => x.e.note }, { t: 'Amount', w: 16, look: 'money', sum: true, v: (x) => tk(x.v) }];
  sheets.push(list('Expenses', dated, cols('What for', 'Paid to'), side('Expense', 1)), list('Income', dated, cols('Kind of income', 'From'), side('Income', -1)));

  /* ---------- month by month ---------- */
  if (o.months.length) {
    const ms = [...new Set(o.months.map((x) => x[0]))].sort(), w = ms.length + 2, t = top('Month by month', dated, w), at = (id: number, m: string) => o.months.reduce((a, x) => a + (x[2] === id && x[0] === m ? x[3] : 0), 0);
    const ids = (type: string) => [...new Set(o.months.map((x) => x[2]))].filter((id) => acc.get(id)?.type === type).sort((a, b) => a - b), rows: Cell[][] = [...t.rows, ['Month', ...ms.map((m) => `${longMonth(m).slice(0, 3)} ${m.slice(0, 4)}`), 'Total'].map((v, i): Cell => ({ v, look: i ? 'headRight' : 'head' }))];
    const block = (name: string, l: number[], sign: number) => {
      rows.push([{ v: name, look: 'part' }, ...Array.from({ length: w - 1 }, (): Cell => ({ v: null, look: 'part' }))]); const from = rows.length + 1;
      for (const id of l) { const n = rows.length + 1, v = ms.map((m) => tk(at(id, m) * sign)); rows.push([acc.get(id)!.name, ...v.map((x): Cell => ({ v: x || null, look: 'money' })), { v: Math.round(v.reduce((a, b) => a + b, 0) * 100) / 100, look: 'moneyStrong', f: `SUM(B${n}:${letter(w - 2)}${n})` }]); }
      const to = rows.length; rows.push([{ v: `Total ${name.toLowerCase()}`, look: 'total' }, ...Array.from({ length: w - 1 }, (_, i): Cell => ({ v: tk(l.reduce((a, id) => a + (i < ms.length ? at(id, ms[i]) : ms.reduce((b, m) => b + at(id, m), 0)) * sign, 0)), look: 'totalMoney', f: l.length ? `SUM(${letter(i + 1)}${from}:${letter(i + 1)}${to})` : '0' }))]); return rows.length;
    };
    const up = block('Earned', ids('Income'), -1), down = block('Spent', ids('Expense'), 1);
    rows.push([], [{ v: 'Profit', look: 'total' }, ...Array.from({ length: w - 1 }, (_, i): Cell => ({ v: tk(-o.months.reduce((a, x) => a + (i === ms.length || x[0] === ms[i] ? x[3] : 0), 0)), look: 'totalMoney', f: `${letter(i + 1)}${up}-${letter(i + 1)}${down}` }))]);
    sheets.push({ name: 'Month by month', cols: [32, ...ms.map(() => 14), 16], rows, merges: t.merges, heights: { ...t.heights, 3: 24 }, freeze: 4 });
  }

  /* ---------- who gets what of each month ---------- */
  type Got = { month: string; b: number; name: string; what: string; pct: number | null; amount: number; paid: number; left: number };
  const known = [...new Set(s.months.map((x) => x[0]))].filter((m) => (!o.from || m >= o.from.slice(0, 7)) && m <= o.to.slice(0, 7)).sort(), got: Got[] = known.flatMap((month) => s.businesses.filter((b) => !one || b.id === scope).flatMap((b) => {
    const m = monthSheet(s, b.id, month);
    return [...payroll(s, b.id, month).map((x): Got => ({ month, b: b.id, name: x.e.name, what: 'Monthly salary', pct: null, amount: Math.max(x.e.active ? x.e.salary : 0, x.paid), paid: x.paid, left: x.left })), ...[...m.salaries, ...m.parts].map((p): Got => ({ month, b: b.id, name: p.name, what: p.what === 'salary' ? 'Salary from profit' : 'Share of profit', pct: p.pct, amount: p.amount, paid: p.paid, left: leftOf(p) }))].filter((x) => x.amount || x.paid);
  }));
  sheets.push(list('Salary and profit', dated, [{ t: 'Month', w: 16, v: (x) => longMonth(x.month) }, ...where<Got>((x) => biz(x.b)), { t: 'Name', w: 20, v: (x) => x.name }, { t: 'What', w: 20, v: (x) => x.what }, { t: 'Percent', w: 11, look: 'pct', v: (x) => x.pct }, { t: 'Amount', w: 16, look: 'money', sum: true, v: (x) => tk(x.amount) }, { t: 'Paid', w: 16, look: 'money', sum: true, v: (x) => tk(x.paid) }, { t: 'Still to pay', w: 16, look: 'money', sum: true, v: (x) => tk(x.left) }], got));

  /* ---------- the rest, only where there is something ---------- */
  const of = (k: string) => entries.filter((e) => e.kind === k), bought = of('purchase').flatMap((e) => (e.items || []).map((i) => ({ e, i }))), sent = of('business_transfer');
  sheets.push(
    list(one && scope !== ho ? 'Money from head office' : 'Sent to businesses', dated, [{ t: 'Date', w: 13, look: 'date', v: (e) => day(e.day) }, { t: 'From', w: 22, v: (e) => e.route && biz(e.route[0]) }, { t: 'To', w: 22, v: (e) => e.route && biz(e.route[1]) }, { t: 'Method', w: 11, v: (e) => e.method }, { t: 'Note', w: 24, v: (e) => e.note }, { t: 'Amount', w: 16, look: 'money', sum: true, v: (e) => tk(e.amount) }], sent),
    list('Sales', dated, [{ t: 'Date', w: 13, look: 'date', v: (e) => day(e.day) }, { t: 'Invoice', w: 14, v: (e) => e.number }, ...where(names), { t: 'Customer', w: 22, v: (e) => e.who }, { t: 'Products', w: 26, v: (e) => (e.items || []).map((x) => `${Math.abs(x[2])} ${x[1]} ${x[0]}`).join(', ') }, { t: 'Total', w: 16, look: 'money', sum: true, v: (e) => tk(e.amount) }, { t: 'Still due', w: 16, look: 'money', sum: true, v: (e) => (e.open ? tk(e.open) : null) }], of('sale')),
    list('Purchases', dated, [{ t: 'Date', w: 13, look: 'date', v: (x) => day(x.e.day) }, { t: 'Product', w: 24, v: (x) => x.i[0] }, ...where<(typeof bought)[number]>((x) => names(x.e)), { t: 'Supplier', w: 18, v: (x) => x.e.who }, { t: 'Quantity', w: 12, look: 'qty', sum: true, v: (x) => x.i[2] }, { t: 'Unit', w: 8, v: (x) => x.i[1] }, { t: 'Price each', w: 14, look: 'money', v: (x) => tk(x.i[3] / x.i[2]) }, { t: 'Total', w: 16, look: 'money', sum: true, v: (x) => tk(x.i[3]) }], bought),
    list('Subscriptions', dated, [{ t: 'Month', w: 16, v: (x) => longMonth(x.p[0]) }, ...where<{ e: SheetEntry; p: [string, string, number, number] }>((x) => names(x.e)), { t: 'Plan', w: 18, v: (x) => x.p[1] || 'Subscription' }, { t: 'Users', w: 10, look: 'qty', sum: true, v: (x) => x.p[2] }, { t: 'Price each', w: 14, look: 'money', v: (x) => tk(x.p[3] / x.p[2]) }, { t: 'Total', w: 16, look: 'money', sum: true, v: (x) => tk(x.p[3]) }], entries.flatMap((e) => (e.plans || []).map((p) => ({ e, p })))),
    list('Products', now, [{ t: 'Product', w: 26, v: (p) => p.name }, ...where<Snapshot['products'][number]>((p) => biz(p.business_id)), { t: 'In stock', w: 12, look: 'qty', v: (p) => p.qty }, { t: 'Unit', w: 8, v: (p) => p.unit }, { t: 'Cost each', w: 14, look: 'money', v: (p) => tk(p.cost) }, { t: 'Sells for', w: 14, look: 'money', v: (p) => (p.sale_price ? tk(p.sale_price) : null) }, { t: 'Worth, at cost', w: 17, look: 'money', sum: true, v: (p) => tk(p.value) }], mine(s.products).filter((p) => p.active || p.qty)),
    list('Dues', now, [{ t: 'Name', w: 24, v: (d) => who(d.party_id) }, { t: 'What', w: 18, v: (d) => (d.account_id === 1100 ? 'Owes you' : 'You owe') }, ...where<Snapshot['dues'][number]>((d) => biz(d.business_id)), { t: 'Next due', w: 13, look: 'date', v: (d) => day(d.next_due) }, { t: 'Overdue', w: 16, look: 'money', sum: true, v: (d) => (d.overdue ? tk(d.overdue) : null) }, { t: 'Amount', w: 16, look: 'money', sum: true, v: (d) => tk(d.amount) }], [...mine(s.dues)].sort((a, b) => a.account_id - b.account_id || b.amount - a.amount)),
  );
  const loans = loansIn(s, scope, s.today.slice(0, 7)), positions = mine(s.positions);
  sheets.push(
    list('Loans and investments', now, [{ t: 'Name', w: 24, v: (x) => who(x.party_id) }, { t: 'What', w: 20, v: (x) => (x.account_id === 2100 ? 'Loan to repay' : 'Invested there') }, ...where<(typeof positions)[number]>((x) => biz(x.business_id)), { t: 'Amount', w: 16, look: 'money', sum: true, v: (x) => tk(x.amount) }, { t: 'To pay this month', w: 18, look: 'money', sum: true, v: (x) => { const l = x.account_id === 2100 && loans.find((y) => y.party_id === x.party_id && y.business_id === x.business_id); return l ? tk(l.leftBack + l.leftCharge) : null; } }], positions),
    list('Staff', now, [{ t: 'Name', w: 22, v: (e) => e.name }, ...where<Snapshot['employees'][number]>((e) => biz(e.business_id)), { t: 'Role', w: 18, v: (e) => e.designation }, { t: 'Phone', w: 16, v: (e) => e.phone }, { t: 'Joined', w: 13, look: 'date', v: (e) => day(e.join_date) }, { t: 'Percent of profit', w: 17, look: 'pct', v: (e) => e.profit_pct || null }, { t: 'Monthly salary', w: 16, look: 'money', sum: true, v: (e) => tk(e.salary) }, { t: 'In advance', w: 14, look: 'money', sum: true, v: (e) => (e.advance ? tk(e.advance) : null) }], mine(s.employees).filter((e) => e.active)),
    list('Equipment', now, [{ t: 'What', w: 24, v: (a) => a.name }, ...where<Snapshot['assets'][number]>((a) => biz(a.business_id)), { t: 'Type', w: 14, v: (a) => a.category }, { t: 'Bought', w: 13, look: 'date', v: (a) => day(a.bought_on) }, { t: 'Who keeps it', w: 18, v: (a) => a.keeper }, { t: 'Where', w: 16, v: (a) => a.place }, { t: 'Condition', w: 12, v: (a) => a.status }, { t: 'Cost', w: 16, look: 'money', sum: true, v: (a) => tk(a.cost) }], mine(s.assets).filter((a) => a.status !== 'Gone')),
  );
  return { title, sheets: sheets.filter((x): x is Sheet => !!x) };
}
