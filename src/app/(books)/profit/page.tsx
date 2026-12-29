'use client';
import { ChartPie, Share2 } from 'lucide-react';
import { setScope, useMonth, useScope, useSnap } from '@/lib/store';
import { headOffice, leftOf, monthSheet, type MonthSheet, type Part } from '@/lib/derive';
import { longMonth, money } from '@/lib/format';
import { cx, Empty, Head, Pill, Roll, Row, Tile, useColour } from '@/components/ui';
import { MonthNav } from '@/components/month';
import { openShareOut } from '@/components/share-out';
import { openEntry } from '@/components/entries';
import { editShares } from '@/components/editors';
import { shade } from '@/lib/colour';

export default function Profit() {
  const s = useSnap(), scope = useScope(), month = useMonth();
  return scope === null ? <Every /> : <One key={scope} m={monthSheet(s, scope, month)} />;
}
const state = (p: Part) => (p.amount <= 0 && !p.paid ? null : leftOf(p) ? <small className="block text-sm text-warn">{p.paid ? `${money(leftOf(p))} left` : 'Not paid yet'}</small> : <small className="block text-sm text-good">Paid</small>);

function One({ m }: { m: MonthSheet }) {
  const s = useSnap(), c = useColour(), ho = headOffice(s), isHead = m.business === ho, name = longMonth(m.month), running = m.month === s.today.slice(0, 7), who = (id: number) => s.businesses.find((b) => b.id === id)?.name || '';
  const all = [...m.salaries, ...m.parts], left = all.reduce((t, p) => t + leftOf(p), 0), show = all.filter((p) => p.amount > 0), quiet = !m.earned.length && !m.costs.length && !m.goods && !m.from.length && !m.loanBack && !m.loanLeft;
  const line = (k: string, v: number, sign: 1 | -1, note?: string) => <div key={k} className="flex items-baseline justify-between gap-4 py-[7px]"><dt className="min-w-0">{k}{note && <small className="block text-sm text-mute">{note}</small>}</dt><dd className={cx('num', sign < 0 && 'text-mute')}>{sign < 0 ? '−' : ''}{money(v)}</dd></div>;
  const sum = (k: string, v: number, big?: boolean) => <div className={cx('mt-1 mb-3 flex items-baseline justify-between gap-4 border-t pt-2.5', big ? 'border-t-[1.5px] border-ink text-lg font-semibold' : 'border-line font-semibold')}><dt>{k}</dt><dd className={cx('num', v < 0 && 'text-bad')}>{money(v)}</dd></div>;
  const colour = (i: number) => shade(i, c.of(m.business), c.dark);
  return <>
    <MonthNav>{left > 0 && <button className={cx('btn max-md:w-full md:ml-auto', !running && 'btn-primary')} onClick={() => openShareOut(m.business, m.month)}><Share2 size={18} aria-hidden />Share {name.split(' ')[0]}</button>}</MonthNav>
    {quiet ? <Empty icon={ChartPie}>Nothing was earned or spent in {name}.</Empty> : <div className="grid gap-x-12 gap-y-9 lg:grid-cols-2">
      <section className="min-w-0"><p className="text-mute">{m.pool > 0 ? 'To share' : m.profit < 0 ? 'Loss' : 'Nothing to share'}</p><Roll whole v={m.pool > 0 ? m.pool : m.profit < 0 ? m.profit : 0} className={cx('mt-0.5 mb-1 block text-[clamp(36px,11vw,52px)]', m.pool <= 0 && m.profit < 0 && 'text-bad')} />
        <p className="mb-5 text-mute">{running ? `${name.split(' ')[0]} is still running, so this keeps changing until it ends.` : m.pool > 0 ? (left ? `${money(left)} is still to be paid out.` : 'All of it is paid out.') : 'There is no profit to pay out for this month.'}</p>
        <dl>{m.earned.map((x) => line(x.name, x.amount, 1))}{m.from.map((x) => (x.amount >= 0 ? line(`From ${who(x.business_id)}`, x.amount, 1, x.sent >= x.amount ? 'Received' : x.sent ? `${money(x.amount - x.sent)} not sent yet` : 'Not sent yet') : line(`Loss of ${who(x.business_id)}`, -x.amount, -1)))}
          {m.goods !== 0 && line('Cost of the goods sold', m.goods, -1)}{m.costs.map((x) => line(x.name, x.amount, -1))}{sum('Profit', m.profit)}
          {m.loans.map((l) => { const v = l.paidBack + l.leftBack + l.leftCharge; return v > 0 && line(`Loan from ${s.parties.find((p) => p.id === l.party_id)?.name}`, v, -1, l.leftBack + l.leftCharge ? `${money(l.leftBack + l.leftCharge)} still to pay` : 'Paid'); })}{m.loans.length > 0 && sum('To share', Math.max(0, m.pool))}
        </dl>
        {m.loanLeft > 0 && <button className="btn" onClick={() => { const l = m.loans.find((x) => x.leftBack + x.leftCharge)!; openEntry('loan_repay', { pick: `${l.party_id}|${l.business_id}`, month: m.month }); }}>Pay the loan for {name.split(' ')[0]}</button>}</section>
      <section className="min-w-0"><Head action={<button className="btn btn-ghost btn-sm" onClick={() => editShares(m.business)}>Change percentages</button>}>Who gets what</Head>
        {show.length > 0 && <div className="mb-3 flex h-[30px] gap-0.5" aria-hidden>{show.map((p, i) => <i key={i} className="min-w-[4px] rounded-md" style={{ flex: `${p.amount} 0 0`, background: colour(i) }} />)}</div>}
        <ul>{all.map((p) => { const i = show.indexOf(p); return <Row key={`${p.what}${p.owner_id}${p.employee_id}`} lead={p.what === 'head' ? <Tile id={ho} /> : <i aria-hidden className="mx-[11px] size-3 flex-none rounded" style={{ background: i < 0 ? 'var(--fill-2)' : colour(i) }} />} title={p.name} sub={p.what === 'salary' ? `Salary, ${p.pct}% of what there is to share` : `${p.pct}% of the ${p.amount < 0 ? 'loss' : 'profit'}`} end={<><span className={cx('num font-semibold', p.amount < 0 && 'text-bad')}>{money(p.amount)}</span>{state(p)}</>} />; })}</ul>
        <p className="mt-4 text-sm text-mute">{isHead ? 'The head office earns its part of every business. After its own costs, its owners share the rest.' : 'Salaries that are a percent of the profit go first. The rest is split by ownership.'}</p></section>
    </div>}
  </>;
}
function Every() {
  const s = useSnap(), month = useMonth(), ho = headOffice(s), list = s.businesses.filter((b) => b.active && !b.head_office).map((b) => ({ b, m: monthSheet(s, b.id, month) })), head = ho ? monthSheet(s, ho, month) : null;
  return <><MonthNav />
    <div className="grid gap-x-12 gap-y-9 lg:grid-cols-2">
      <section className="min-w-0"><Head>Businesses</Head><ul>{list.map(({ b, m }) => { const h = m.parts.find((p) => p.what === 'head'); return <Row key={b.id} onClick={() => setScope(b.id)} lead={<Tile id={b.id} />} title={b.name} sub={h && h.amount > 0 ? (leftOf(h) ? `${money(leftOf(h))} to send to the head office` : 'Head office has its part') : m.profit || m.earned.length ? 'Nothing to send' : 'No activity'} end={<><span className={cx('num font-semibold', m.profit < 0 && 'text-bad')}>{money(m.profit)}</span><small className="block text-sm text-mute">{m.profit < 0 ? 'loss' : 'profit'}</small></>} />; })}</ul></section>
      {head && <section className="min-w-0"><Head>Owners of the head office</Head><ul>{[...head.salaries, ...head.parts].map((p, i) => <Row key={i} onClick={() => setScope(ho)} title={p.name} sub={p.what === 'salary' ? `Salary, ${p.pct}%` : `Profit, ${p.pct}%`} end={<><span className={cx('num font-semibold', p.amount < 0 && 'text-bad')}>{money(p.amount)}</span>{state(p)}</>} />)}</ul>{head.parts.length === 0 && <p className="text-mute">No owners yet.</p>}</section>}
    </div>
    {!list.length && <Empty icon={ChartPie} action={<Pill>Add one under Businesses</Pill>}>No business yet.</Empty>}</>;
}
