'use client';
import { useState } from 'react';
import { Plus, WalletCards, X } from 'lucide-react';
import { setScope, useMonth, useRead, useScope, useSnap } from '@/lib/store';
import { headOffice, spending } from '@/lib/derive';
import { longMonth, money, shiftMonth } from '@/lib/format';
import { shade } from '@/lib/colour';
import type { Cost } from '@/lib/types';
import { cx, Empty, Failed, Head, Roll, Row, Tile, Waiting, useColour } from '@/components/ui';
import { MonthNav } from '@/components/month';
import { EntryRow } from '@/components/entry-row';
import { openEntry } from '@/components/entries';

export default function Expenses() {
  const s = useSnap(), scope = useScope(), month = useMonth(), c = useColour(), [only, setOnly] = useState<number | null>(null), name = longMonth(month).split(' ')[0];
  const list = spending(s, scope, month).filter((x) => x.id !== 5000), total = list.reduce((t, x) => t + x.amount, 0), before = spending(s, scope, shiftMonth(month, -1)).filter((x) => x.id !== 5000).reduce((t, x) => t + x.amount, 0), goods = spending(s, scope, month).find((x) => x.id === 5000)?.amount || 0;
  const r = useRead<Cost[]>('expenses', { month, business_id: scope }), pick = list.some((x) => x.id === only) ? only : null, rows = (r.data || []).filter((e) => pick === null || e.accounts.includes(pick)), colour = (i: number) => shade(i, c.of(scope), c.dark);
  const others = s.businesses.filter((b) => b.active && b.id !== scope).map((b) => ({ b, v: spending(s, b.id, month).filter((x) => x.id !== 5000).reduce((t, x) => t + x.amount, 0) })).filter((x) => x.v > 0);
  const add = <button className="btn btn-primary max-md:w-full md:ml-auto" onClick={() => openEntry('expense')}><Plus size={18} aria-hidden />Add expense</button>;
  return <><MonthNav>{add}</MonthNav>
    <p className="text-mute">Spent in {longMonth(month)}</p><Roll whole v={total} className="mt-0.5 mb-1 block text-[clamp(36px,11vw,52px)]" />
    <p className="mb-5 min-h-[22px] text-mute">{before > 0 && total !== before && `${money(Math.abs(total - before))} ${total > before ? 'more' : 'less'} than the month before. `}{goods > 0 && `The goods sold cost another ${money(goods)}.`}</p>
    {list.length > 0 && <>
      <div className="mb-4 flex h-[30px] gap-0.5" aria-hidden>{list.map((x, i) => <i key={x.id} className={cx('min-w-[4px] rounded-md transition-opacity', pick !== null && pick !== x.id && 'opacity-30')} style={{ flex: `${x.amount} 0 0`, background: colour(i) }} />)}</div>
      <div role="group" aria-label="Show one kind" className="mb-8 flex flex-wrap gap-x-5 gap-y-1">{list.map((x, i) => <button key={x.id} type="button" aria-pressed={pick === x.id} onClick={() => setOnly(pick === x.id ? null : x.id)} className={cx('-mx-1.5 flex min-h-[44px] gap-2.5 rounded-lg px-1.5 py-1 text-left hover:bg-fill', pick === x.id && 'bg-wash')}><i aria-hidden className="mt-1 size-[11px] rounded" style={{ background: colour(i) }} /><span><small className="block text-sm text-mute">{x.name}</small><b className="num mt-0.5 block text-[17px] font-semibold">{money(x.amount)}</b></span></button>)}</div></>}
    <Head action={pick !== null && <button className="btn btn-sm btn-ghost" onClick={() => setOnly(null)}>{list.find((x) => x.id === pick)?.name}<X size={15} aria-label="Show every kind" /></button>}>Every cost of {name}</Head>
    {r.error && !r.data ? <Failed text={r.error} again={r.again} /> : !r.data ? <Waiting rows={4} /> : rows.length ? <ul className={cx(!r.fresh && 'opacity-60')}>{rows.map((e) => <EntryRow key={e.id} e={{ ...e, amount: Math.abs(e.cost) }} day />)}</ul> : <Empty icon={WalletCards}>No costs in {name}. Rent, salaries, marketing, transport and every other cost show up here.</Empty>}
    {(scope === null || scope === headOffice(s)) && others.length > 0 && <section className="mt-9"><Head>{scope === null ? 'By business' : 'What the businesses spent'}</Head><ul>{others.map((x) => <Row key={x.b.id} onClick={() => setScope(x.b.id)} lead={<Tile id={x.b.id} />} title={x.b.name} end={<span className="num font-semibold">{money(x.v)}</span>} />)}</ul></section>}
  </>;
}
