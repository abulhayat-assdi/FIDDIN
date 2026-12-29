'use client';
import { Plus } from 'lucide-react';
import { setScope, useSnap } from '@/lib/store';
import { cashOf, monthly } from '@/lib/derive';
import { money, niceDay } from '@/lib/format';
import { cx, Lead, Tile, Toolbar, useColour } from '@/components/ui';
import { useGo } from '@/components/panels';
import { editBusiness } from '@/components/editors';

function Spark({ values }: { values: number[] }) {
  const hi = Math.max(0, ...values), lo = Math.min(0, ...values), span = hi - lo || 1, zero = hi === lo ? 40 : (40 * hi) / span;
  return <svg viewBox="0 0 120 42" preserveAspectRatio="none" className="block h-[46px] w-full" role="img" aria-label={`Profit in the last six months: ${values.map(money).join(', ')}`}>{values.map((v, i) => { const len = Math.max(1, (Math.abs(v) / span) * 40); return <rect key={i} x={i * 20 + 5} width={10} rx={1.5} y={v < 0 ? zero + 1 : zero - len} height={len} fill={v < 0 ? 'var(--out)' : 'var(--b)'} opacity={v ? 1 : 0.35} />; })}</svg>;
}
export default function Businesses() {
  const s = useSnap(), c = useColour(), go = useGo();
  return <>
    <Toolbar><Lead>Each business keeps its own books and its own colour. Open one to see only its numbers.</Lead><button className="btn md:ml-auto" onClick={() => editBusiness(null)}><Plus size={18} aria-hidden />Add business</button></Toolbar>
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-[18px]">{s.businesses.map((b) => {
      const m = monthly(s, b.id, 6), now = m[5], colour = c.of(b.id);
      return <section key={b.id} className={cx('flex flex-col gap-4 rounded-[18px] p-5', !b.active && 'saturate-25')} style={{ '--b': colour, background: `color-mix(in oklab, ${colour} ${c.dark ? 14 : 9}%, var(--sheet))` } as React.CSSProperties}>
        <div className="flex items-center gap-3"><Tile id={b.id} size="l" /><div className="min-w-0"><h2 className="truncate text-lg">{b.name}</h2><p className="truncate text-sm text-mute">{!b.active ? 'Closed' : b.description || `Since ${niceDay(b.start_date)}`}</p></div></div>
        <div><Spark values={m.map((x) => x.profit)} /><small className="text-sm text-mute">Profit, last six months</small></div>
        <dl className="grid grid-cols-[1fr_auto] gap-y-1.5">{([['Money in hand', cashOf(s, b.id)], ['Earned this month', now.income], ['Spent this month', now.expense], ['Profit this month', now.profit]] as const).map(([k, v]) => <div key={k} className="contents"><dt className="text-mute">{k}</dt><dd className={cx('num text-right font-medium', v < 0 && 'text-bad')}>{money(v)}</dd></div>)}</dl>
        <div className="mt-auto flex gap-2">{b.active && <button className="btn btn-sm bg-sheet" onClick={() => { setScope(b.id); go('/'); }}>Open its books</button>}<button className="btn btn-sm btn-ghost" onClick={() => editBusiness(b)}>Edit</button></div>
      </section>;
    })}</div>
  </>;
}
