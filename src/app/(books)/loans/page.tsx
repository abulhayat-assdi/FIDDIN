'use client';
import { Landmark, Plus } from 'lucide-react';
import { newId, problem, save, toast, useScope, useSnap } from '@/lib/store';
import { inScope } from '@/lib/derive';
import { money, niceDay } from '@/lib/format';
import type { Agreement } from '@/lib/types';
import { Empty, Head, Row, Tile, Toolbar } from '@/components/ui';
import { askFirst } from '@/components/panels';
import { openEntry } from '@/components/entries';
import { showContact } from '@/components/editors';

export default function Loans() {
  const s = useSnap(), scope = useScope(), who = (id: number) => s.parties.find((p) => p.id === id)?.name || '', where = (id: number) => s.businesses.find((b) => b.id === id)?.name || '', deals = s.agreements.filter(inScope(scope));
  const side = (title: string, account: number, kind: string, button: string, none: string) => { const list = s.positions.filter((x) => x.account_id === account && inScope(scope)(x)); return <section><h2 className="text-base font-normal tracking-normal text-mute">{title}</h2><p className="figure mt-0.5 mb-3 text-4xl">{money(list.reduce((t, x) => t + x.amount, 0))}</p>{list.length ? <ul>{list.map((x) => <Row key={`${x.party_id}-${x.business_id}`} onClick={() => showContact(x.party_id)} lead={<Tile id={x.business_id} />} title={who(x.party_id)} sub={where(x.business_id)} end={<span className="num font-semibold">{money(x.amount)}</span>}><button className="btn btn-sm" onClick={() => openEntry(kind, { pick: `${x.party_id}|${x.business_id}` })}>{button}</button></Row>)}</ul> : <p className="text-mute">{none}</p>}</section>; };
  const toggle = (a: Agreement) => askFirst({ calm: true, no: 'Leave it', yes: a.closed ? 'Reopen it' : 'Close it', text: `${a.closed ? 'Reopen' : 'Close'} the agreement with ${who(a.party_id)}? No money moves.`, run: async () => { try { await save('agreement_toggle', { id: a.id }, newId()); toast(a.closed ? 'Agreement reopened' : 'Agreement closed'); } catch (e) { toast(problem(e), true); } } });
  return <>
    <Toolbar><span className="flex-1 max-md:hidden" /><button className="btn max-md:flex-1 max-md:px-2" onClick={() => openEntry('investment_out')}>Invest elsewhere</button><button className="btn max-md:flex-1 max-md:px-2" onClick={() => openEntry('investment_in')}><Plus size={18} aria-hidden />Money received</button></Toolbar>
    <div className="grid gap-x-12 gap-y-9 lg:grid-cols-2">{side('Loans to repay', 2100, 'loan_repay', 'Repay', 'No open loan.')}{side('Invested elsewhere', 1400, 'investment_return', 'Money back', 'Nothing invested elsewhere.')}</div>
    <section className="mt-8 border-t border-line pt-6"><Head className="mb-0!">Agreements</Head><p className="mb-2 text-mute">Choose one to close or reopen it.</p>{deals.length ? <ul>{deals.map((a) => <Row key={a.id} onClick={() => toggle(a)} lead={<Tile id={a.business_id} />} title={`${a.direction === 'In' ? (a.kind === 'Equity' ? 'Investment from' : 'Loan from') : 'Invested in'} ${who(a.party_id)}`} sub={[niceDay(a.day), a.end_date && `until ${niceDay(a.end_date)}`, a.terms].filter(Boolean).join(', ')} end={<><span className="num font-semibold">{money(a.amount)}</span><small className="block text-sm text-mute">{a.closed ? 'Closed' : 'Open'}</small></>} />)}</ul> : <Empty icon={Landmark}>No agreements yet.</Empty>}</section>
  </>;
}
