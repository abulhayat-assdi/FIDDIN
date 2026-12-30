'use client';
import { useState, type ReactNode } from 'react';
import { Printer } from 'lucide-react';
import { useRead, useScope, useSnap } from '@/lib/store';
import { headOffice, periodDates, standings } from '@/lib/derive';
import { kindName, money, niceDay } from '@/lib/format';
import type { Report } from '@/lib/types';
import { cx, Failed, Seg, Toolbar, Waiting } from '@/components/ui';
import { OwnerCards } from '@/components/owner-cards';
import { ExcelButton } from '@/components/excel';

let kept = 'year';
export default function Reports() {
  const s = useSnap(), scope = useScope(), [kind, setKind] = useState(kept), [from, setFrom] = useState(''), [to, setTo] = useState('');
  const [a, b] = kind === 'custom' ? [from, to || s.today] : periodDates(kind, s.today, s.settings.fiscal_month), r = useRead<Report>('report', { business_id: scope, from: a, to: b }), d = r.data;
  const pick = (k: string) => { kept = k; if (k === 'custom' && !from) { setFrom(a); setTo(b); } setKind(k); };
  return <>
    <Toolbar><Seg label="Period" value={kind} onChange={pick} items={[['month', 'This month'], ['last', 'Last month'], ['year', 'Financial year'], ['all', 'All time'], ['custom', 'Dates']]} />{kind === 'custom' && <><input type="date" aria-label="From" className="input quiet w-auto!" value={from} onChange={(e) => setFrom(e.target.value)} /><span className="text-mute">to</span><input type="date" aria-label="To" className="input quiet w-auto!" value={to} onChange={(e) => setTo(e.target.value)} /></>}<button className="btn md:ml-auto" onClick={() => window.print()}><Printer size={18} aria-hidden />Print or PDF</button><ExcelButton className="btn-primary" /></Toolbar>
    {r.error && !d ? <Failed text={r.error} again={r.again} /> : !d ? <Waiting rows={6} /> : <Sheet d={d} from={a} dim={!r.fresh} />}
  </>;
}
function Sheet({ d, from, dim }: { d: Report; from: string; dim: boolean }) {
  const s = useSnap(), scope = useScope(), acc = new Map(s.accounts.map((a) => [a.id, a]));
  const part = (rows: [number, number][], type: string, sign: number) => rows.filter(([id]) => acc.get(id)?.type === type && (scope !== null || (id !== 1600 && id !== 2200 && id !== 3400))).map(([id, n]) => [acc.get(id)!.name, n * sign] as const);
  const sum = (l: (readonly [string, number])[]) => l.reduce((t, x) => t + x[1], 0);
  const earned = part(d.period, 'Income', -1), spent = part(d.period, 'Expense', 1), profit = sum(earned) - sum(spent), cash = d.balance.reduce((t, [id, n]) => t + (acc.get(id)?.kind === 'money' ? n : 0), 0), have = [...(cash ? [['Money in hand', cash] as const] : []), ...part(d.balance.filter(([id]) => acc.get(id)?.kind !== 'money'), 'Asset', 1)], owe = part(d.balance, 'Liability', -1), equity = [...part(d.balance, 'Equity', -1), ['Profit to date', d.earned_to_date] as const];
  const row = ([k, v]: readonly [string, number]) => <tr key={k}><td>{k}</td><td className="num">{money(v)}</td></tr>, total = (k: string, v: number, grand?: boolean) => <tr key={'t' + k} className={cx('font-semibold', grand ? 'text-lg' : '')}><td className={cx(grand ? 'border-t-[1.5px] border-ink' : 'border-t border-line')}>{k}</td><td className={cx('num', grand ? 'border-t-[1.5px] border-ink' : 'border-t border-line', v < 0 && grand && 'text-bad')}>{money(v)}</td></tr>, head = (k: string) => <tr key={'h' + k}><td colSpan={2} className="pt-5! font-medium text-mute">{k}</td></tr>;
  const card = (title: string, body: ReactNode) => <section className="keep min-w-0"><h2 className="text-lg">{title}</h2><table className="statement w-full"><tbody>{body}</tbody></table></section>, none = <tr><td className="text-mute">Nothing in this period</td><td /></tr>;
  // A report of one business holds only its own months, so the owners of the head office are complete only in the report of all of them.
  const owners = scope === headOffice(s) ? [] : standings(s, scope, { profits: d.profits, stakes: d.stakes }).filter((o) => o.owner_id !== null);
  return (
    <div className={cx(dim && 'opacity-60')}>
      <p className="text-mute">{scope === null ? `${s.settings.company_name}, all businesses` : s.businesses.find((b) => b.id === scope)?.name}, {from ? niceDay(from) : 'the start'} to {niceDay(d.to)}</p>
      <dl className="mt-4 mb-8 grid grid-cols-2 gap-x-4 gap-y-3.5 md:flex md:flex-wrap md:gap-x-12">{([['Earned', sum(earned)], ['Spent', sum(spent)], ['Profit', profit], ['Money at the end', d.closing_money]] as const).map(([k, v]) => <div key={k}><dt className="text-mute">{k}</dt><dd className={cx('figure mt-0.5 text-[clamp(17px,5.6vw,24px)] md:text-2xl', k === 'Profit' && v < 0 && 'text-bad')}>{money(v)}</dd></div>)}</dl>
      <div className="grid gap-x-12 gap-y-9 lg:grid-cols-2">
        {card('Profit and loss', <>{head('Earned')}{earned.length ? earned.map(row) : none}{total('Total earned', sum(earned))}{head('Spent')}{spent.length ? spent.map(row) : none}{total('Total spent', sum(spent))}{total('Profit', profit, true)}</>)}
        {card('Cash flow', <>{total('Money at the start', d.opening_money)}{d.cash_flow.map(([k, v]) => row([kindName(k), v]))}{total('Money at the end', d.closing_money, true)}</>)}
        {card(`Balance sheet on ${niceDay(d.to)}`, <>{head('What you have')}{have.map(row)}{total('Total', sum(have), true)}{head('What you owe')}{owe.length ? owe.map(row) : <tr><td className="text-mute">Nothing</td><td /></tr>}{total('Total', sum(owe))}{head('Owners and investors')}{equity.map(row)}{total('Total', sum(equity))}{total('Owed and owned together', sum(owe) + sum(equity), true)}</>)}
        {card('Marketing by channel', d.marketing.length ? d.marketing.map(([k, v]) => row([k || 'Not set', v])) : <tr><td className="text-mute">No marketing spend in this period.</td><td /></tr>)}
      </div>
      {owners.length > 0 && <section className="mt-9 border-t border-line pt-6"><h2 className="mb-3.5 text-lg">Owners, up to {niceDay(d.to)}</h2><OwnerCards owners={owners} /></section>}
    </div>
  );
}
