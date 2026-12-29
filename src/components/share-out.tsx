'use client';
// Pays a month's salaries and profit in one entry. Every amount starts at what is still left to pay.
import { useEffect, useRef, useState } from 'react';
import { getSnap, newId, problem, save, toast, useSnap } from '@/lib/store';
import { balanceOf, headOffice, leftOf, monthSheet, payroll, type Part } from '@/lib/derive';
import { longMonth, money, toPaisa } from '@/lib/format';
import { Empty, Panel, Roll } from './ui';
import { hide, leave, setDirty, show, stepAside } from './panels';
import { collect, FieldBox, MoneyInput, SaveBar, starting, type Values } from './form';
import { base, lined, remember } from './entries';
import { Check } from 'lucide-react';

type Line = Pick<Part, 'what' | 'owner_id' | 'employee_id' | 'name'> & { key: string; note: string; left: number; from_profit: boolean };
export const lineKey = (p: Pick<Part, 'what' | 'owner_id' | 'employee_id'>, fixed = false) => `${fixed ? 'fixed' : p.what}|${p.owner_id ?? ''}|${p.employee_id ?? ''}`;
function linesOf(business: number, month: string, which: 'salary' | 'all'): Line[] {
  const s = getSnap(), m = monthSheet(s, business, month), fixed = payroll(s, business, month);
  return [
    ...(which === 'salary' ? fixed.map(({ e, left }): Line => ({ key: `fixed||${e.id}`, what: 'salary', owner_id: null, employee_id: e.id, name: e.name, note: `Monthly salary${e.advance ? `, has ${money(e.advance)} in advance` : ''}`, left, from_profit: false })) : []),
    ...[...m.salaries, ...(which === 'all' ? m.parts : [])].map((p): Line => ({ key: lineKey(p), what: p.what, owner_id: p.owner_id, employee_id: p.employee_id, name: p.name, note: p.what === 'salary' ? `Salary, ${p.pct}% of profit` : `Share of profit, ${p.pct}%`, left: leftOf(p), from_profit: p.what === 'salary' })),
  ].filter((l) => l.left > 0);
}
function ShareOut({ business, month, which, only }: { business: number; month: string; which: 'salary' | 'all'; only?: string }) {
  const s = useSnap(), [lines] = useState(() => linesOf(business, month, which).filter((l) => !only || l.key === only)), [f] = useState(() => base(s, business)), name = s.businesses.find((b) => b.id === business)?.name || '';
  const best = [...s.accounts].filter((a) => a.kind === 'money' && a.active).sort((a, b) => balanceOf(s, business, b.id) - balanceOf(s, business, a.id))[0];
  const [d, setD] = useState<Values>(() => ({ ...starting([f.money, f.day, f.note], s.today), ...(best && balanceOf(s, business, best.id) > 0 ? { money: String(best.id) } : {}) })), [to, setTo] = useState(d.money), [amounts, setAmounts] = useState<Record<string, string>>(() => Object.fromEntries(lines.map((l) => [l.key, lined(l.left)]))), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const request = useRef(''); useEffect(() => { request.current = newId(); }, []);
  const set = (n: string, v: string) => { setDirty(true); setD((o) => ({ ...o, [n]: v })); }, of = (l: Line) => toPaisa(amounts[l.key] || '') || 0, total = lines.reduce((t, l) => t + of(l), 0), have = balanceOf(s, business, Number(d.money)), head = lines.some((l) => l.what === 'head' && of(l) > 0);
  const title = which === 'salary' ? `Salaries of ${longMonth(month)}` : `Share ${longMonth(month)}`;
  if (!lines.length) return <Panel title={title} close={hide}><Empty icon={Check}>Everything for {longMonth(month)} is paid.</Empty></Panel>;
  const submit = async () => {
    if (busy) return;
    if (lines.some((l) => toPaisa(amounts[l.key] || '') === null)) return setError('Enter an amount like 1250 or 1250.50'); if (!total) return setError('Enter at least one amount');
    const { p, errors } = collect([f.money, f.day, f.note], d); if (Object.keys(errors).length) return setError(Object.values(errors)[0]);
    setBusy(true); const aside = stepAside(); toast('Saving', false, true); remember(p);
    try { await save('share_out', { ...p, business_id: business, month, ...(head && { to }), items: lines.filter(of).map((l) => ({ what: l.what, owner_id: l.owner_id, employee_id: l.employee_id, from_profit: l.from_profit, amount: of(l) })) }, request.current); toast(which === 'salary' ? 'Salaries saved' : 'Profit shared'); aside.done(); } catch (e) { aside.failed(); toast(problem(e), true); setBusy(false); }
  };
  return (
    <Panel title={title} close={() => leave()}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <p className="mb-3 text-mute">{name}. Change an amount, or empty it to leave that one for later.</p>
        <ul className="mb-4">{lines.map((l) => { const over = of(l) > l.left; return <li key={l.key} className="flex items-center gap-3 border-b border-line py-2.5 last:border-0"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{l.name}</span><small className="block text-sm text-mute">{l.note}</small>{over && <small className="block text-sm font-medium text-warn">More than the {money(l.left)} left</small>}</span><span className="w-[150px] flex-none"><MoneyInput label={`Amount for ${l.name}`} value={amounts[l.key]} onChange={(v) => { setDirty(true); setError(''); setAmounts((o) => ({ ...o, [l.key]: v })); }} /></span></li>; })}</ul>
        <div className="mb-5 flex items-center justify-between rounded-2xl bg-wash px-5 py-4"><span>Total</span><Roll v={total} className="text-[32px]" /></div>
        {error && <p role="alert" className="-mt-2 mb-4 text-sm font-medium text-bad">{error}</p>}
        <FieldBox f={{ ...f.money, label: 'Paid from', hint: have < total ? `This account of ${name} holds only ${money(have)} in the books.` : undefined }} d={d} set={set} />
        {head && <FieldBox f={{ ...f.money, n: 'to', label: `${s.businesses.find((b) => b.id === headOffice(s))?.name} gets it in` }} d={{ to }} set={(_, v) => { setDirty(true); setTo(v); }} />}
        <FieldBox f={f.day} d={d} set={set} /><FieldBox f={{ ...f.note, label: 'Note (optional)' }} d={d} set={set} />
        <SaveBar busy={busy}>{which === 'salary' ? 'Pay' : 'Share'} <span className="num">{money(total)}</span></SaveBar>
      </form>
    </Panel>
  );
}
export const openShareOut = (business: number, month: string, which: 'salary' | 'all' = 'all', only?: string) => show(<ShareOut business={business} month={month} which={which} only={only} />);
