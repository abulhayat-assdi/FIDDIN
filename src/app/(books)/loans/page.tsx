'use client';
import { Landmark, Plus } from 'lucide-react';
import { useMonth, useScope, useSnap } from '@/lib/store';
import { inScope, loansIn } from '@/lib/derive';
import { longMonth, money, niceDay } from '@/lib/format';
import { cx, Empty, Head, Row, Tile } from '@/components/ui';
import { MonthNav } from '@/components/month';
import { openEntry } from '@/components/entries';
import { editAgreement, showContact } from '@/components/editors';

export default function Loans() {
  const s = useSnap(), scope = useScope(), month = useMonth(), name = longMonth(month).split(' ')[0], who = (id: number) => s.parties.find((p) => p.id === id)?.name || '', where = (id: number) => s.businesses.find((b) => b.id === id)?.name || '', deals = s.agreements.filter(inScope(scope));
  const plan = loansIn(s, scope, month), due = plan.reduce((t, l) => t + l.leftBack + l.leftCharge, 0), done = plan.reduce((t, l) => t + l.paidBack + l.paidCharge, 0), at = (p: number, b: number) => plan.find((l) => l.party_id === p && l.business_id === b);
  const loans = s.positions.filter((x) => x.account_id === 2100 && inScope(scope)(x)), out = s.positions.filter((x) => x.account_id === 1400 && inScope(scope)(x)), sum = (l: { amount: number }[]) => l.reduce((t, x) => t + x.amount, 0);
  const pct = (a: { charge_pct: number; back_pct: number }) => [a.charge_pct && `${a.charge_pct}% extra`, a.back_pct && `${a.back_pct}% paid back`].filter(Boolean).join(', ');
  return <>
    <MonthNav><span className="flex gap-2 max-md:w-full md:ml-auto"><button className="btn max-md:flex-1 max-md:px-2" onClick={() => openEntry('investment_out')}>Invest elsewhere</button><button className="btn btn-primary max-md:flex-1 max-md:px-2" onClick={() => openEntry('investment_in')}><Plus size={18} aria-hidden />Loan received</button></span></MonthNav>
    <div className="grid gap-x-12 gap-y-9 lg:grid-cols-2">
      <section className="min-w-0"><h2 className="text-base font-normal tracking-normal text-mute">Loans to repay</h2><p className="figure mt-0.5 mb-1 text-4xl">{money(sum(loans))}</p><p className={cx('mb-3 min-h-[22px]', due ? 'font-medium text-warn' : 'text-mute')}>{due ? `${money(due)} to pay for ${name}` : done ? `${money(done)} paid for ${name}` : loans.length ? `Nothing planned for ${name}` : ''}</p>
        {loans.length ? <ul>{loans.map((x) => { const l = at(x.party_id, x.business_id), left = l ? l.leftBack + l.leftCharge : 0; return <Row key={`${x.party_id}-${x.business_id}`} onClick={() => showContact(x.party_id)} lead={<Tile id={x.business_id} />} title={who(x.party_id)} sub={left ? `${money(left)} for ${name}` : where(x.business_id)} end={<span className="num font-semibold">{money(x.amount)}</span>}><button className="btn btn-sm" aria-label={`Repay ${who(x.party_id)}`} onClick={() => openEntry('loan_repay', { pick: `${x.party_id}|${x.business_id}`, month })}>Repay</button></Row>; })}</ul> : <p className="text-mute">No open loan.</p>}</section>
      <section className="min-w-0"><h2 className="text-base font-normal tracking-normal text-mute">Invested elsewhere</h2><p className="figure mt-0.5 mb-3 text-4xl">{money(sum(out))}</p>{out.length ? <ul>{out.map((x) => <Row key={`${x.party_id}-${x.business_id}`} onClick={() => showContact(x.party_id)} lead={<Tile id={x.business_id} />} title={who(x.party_id)} sub={where(x.business_id)} end={<span className="num font-semibold">{money(x.amount)}</span>}><button className="btn btn-sm" onClick={() => openEntry('investment_return', { pick: `${x.party_id}|${x.business_id}` })}>Money back</button></Row>)}</ul> : <p className="text-mute">Nothing invested elsewhere.</p>}</section>
    </div>
    <section className="mt-8 border-t border-line pt-6"><Head className="mb-0!">Agreements</Head><p className="mb-2 text-mute">Choose one to set what it takes every month, or to close it.</p>{deals.length ? <ul>{deals.map((a) => <Row key={a.id} onClick={() => editAgreement(a)} lead={<Tile id={a.business_id} />} title={`${a.direction === 'In' ? (a.kind === 'Equity' ? 'Investment from' : 'Loan from') : 'Invested in'} ${who(a.party_id)}`} sub={[pct(a) ? `${pct(a)} each month` : a.kind === 'Loan' && !a.closed ? 'No monthly plan yet' : '', niceDay(a.day), a.end_date && `until ${niceDay(a.end_date)}`, a.terms].filter(Boolean).join(', ')} end={<><span className="num font-semibold">{money(a.amount)}</span><small className="block text-sm text-mute">{a.closed ? 'Closed' : 'Open'}</small></>} />)}</ul> : <Empty icon={Landmark}>No agreements yet.</Empty>}</section>
    <p className="mt-6 max-w-[62ch] text-sm text-mute">Someone who invests for a share of the profit is an owner of that business. Add them under Owners.</p>
  </>;
}
