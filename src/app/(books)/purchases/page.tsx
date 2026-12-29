'use client';
import { PackageOpen, PackagePlus } from 'lucide-react';
import { useMonth, useRead, useSnap, useTradeScope } from '@/lib/store';
import { dayName, longMonth, money, qty } from '@/lib/format';
import type { Purchase } from '@/lib/types';
import { cx, Empty, Failed, Row, Tile, Waiting } from '@/components/ui';
import { MonthNav } from '@/components/month';
import { editProduct, showEntry } from '@/components/editors';
import { openEntry } from '@/components/entries';

export default function Purchases() {
  const s = useSnap(), scope = useTradeScope(), month = useMonth(), r = useRead<Purchase[]>('purchases', { month, business_id: scope }), rows = r.data || [], live = rows.filter((x) => !x.void), sum = (f: (x: Purchase) => number) => live.reduce((t, x) => t + f(x), 0);
  return <><MonthNav><span className="flex gap-2 max-md:w-full md:ml-auto"><button className="btn max-md:flex-1" onClick={() => editProduct(null)}><PackageOpen size={18} aria-hidden />Add product</button><button className="btn btn-primary max-md:flex-1" onClick={() => openEntry('purchase')}><PackagePlus size={18} aria-hidden />Buy products</button></span></MonthNav>
    {r.error && !r.data ? <Failed text={r.error} again={r.again} /> : !r.data ? <Waiting rows={4} /> : !rows.length ? <Empty icon={PackagePlus}>Nothing bought in {longMonth(month)}. Enter how many pieces and what each cost, and the stock is counted for you.</Empty> : <div className={cx(!r.fresh && 'opacity-60')}>
      <dl className="mb-7 flex flex-wrap gap-x-10 gap-y-4 md:gap-x-14">{([['Bought', money(sum((x) => x.amount))], ['Pieces', qty(sum((x) => x.items.reduce((t, i) => t + Number(i.qty), 0)))], ['Still to pay', money(sum((x) => x.open))]] as const).map(([k, v]) => <div key={k}><dt className="text-[15px] text-mute">{k}</dt><dd className="figure mt-1 text-[clamp(20px,6vw,32px)]">{v}</dd></div>)}</dl>
      <ul>{rows.map((x) => <Row key={x.id} onClick={() => showEntry(x)} className={x.void ? 'line-through opacity-60' : ''} lead={<Tile id={x.businesses[0]} />} title={x.items.map((i) => `${i.name}`).join(', ')} sub={[dayName(x.day, s.today), x.supplier].filter(Boolean).join(', ')} end={<><span className="num font-semibold">{money(x.amount)}</span>{!x.void && x.open > 0 && <small className="block text-sm text-warn">{money(x.open)} to pay</small>}</>}>
        <span className="mb-2.5 flex w-full flex-wrap gap-1.5 pl-[46px]">{x.items.map((i, n) => <span key={n} className="num rounded-lg bg-fill px-2.5 py-1 text-sm text-mute">{qty(i.qty)} {i.unit} at {money(Math.round(i.value / i.qty))}{x.items.length > 1 && `, ${i.name}`}</span>)}</span></Row>)}</ul></div>}
  </>;
}
