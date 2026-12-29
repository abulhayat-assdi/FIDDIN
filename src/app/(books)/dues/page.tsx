'use client';
import { CircleCheck } from 'lucide-react';
import { useScope, useSnap } from '@/lib/store';
import { duesOf } from '@/lib/derive';
import { money, niceDay } from '@/lib/format';
import type { Due } from '@/lib/types';
import { cx, Empty, Row, Tile } from '@/components/ui';
import { openEntry } from '@/components/entries';
import { showContact } from '@/components/editors';

export default function Dues() {
  const s = useSnap(), scope = useScope(), who = (id: number) => s.parties.find((p) => p.id === id)?.name || '';
  const side = (title: string, list: Due[], kind: string, button: string, none: string) => {
    const late = list.reduce((t, d) => t + d.overdue, 0);
    return <section className="min-w-0"><h2 className="text-base font-normal tracking-normal text-mute">{title}</h2><p className="figure mt-0.5 mb-1 text-4xl">{money(list.reduce((t, d) => t + d.amount, 0))}</p><p className={cx('mb-2.5 min-h-[22px] font-medium', late > 0 ? 'text-bad' : 'text-mute')}>{late > 0 ? `${money(late)} is overdue` : list.length ? 'Nothing is overdue' : ''}</p>
      {list.length ? <ul>{list.map((d) => <Row key={`${d.party_id}-${d.business_id}`} onClick={() => showContact(d.party_id)} lead={<Tile id={d.business_id} />} title={who(d.party_id)} sub={d.next_due ? `${d.overdue ? 'Was due' : 'Due'} ${niceDay(d.next_due)}` : 'No due date'} end={<span className={cx('num font-semibold', d.overdue > 0 && 'text-bad')}>{money(d.amount)}</span>}><button className="btn btn-sm" aria-label={`${button}: ${who(d.party_id)}`} onClick={() => openEntry(kind, { pick: `${d.party_id}|${d.business_id}` })}>{button}</button></Row>)}</ul> : <Empty icon={CircleCheck}>{none}</Empty>}</section>;
  };
  return <div className="grid gap-x-12 gap-y-9 lg:grid-cols-2">{side('Customers owe you', duesOf(s, scope, 1100), 'receive_due', 'Got paid', 'Nobody owes you money.')}{side('You owe', duesOf(s, scope, 2000), 'pay_due', 'Pay', 'You owe nobody.')}</div>;
}
