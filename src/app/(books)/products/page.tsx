'use client';
import { useState } from 'react';
import { Package, PackagePlus, Plus, Search } from 'lucide-react';
import { useScope, useSnap } from '@/lib/store';
import { inScope, isLow } from '@/lib/derive';
import { money, qty } from '@/lib/format';
import { Empty, Meter, Pill, Table, Tile, Toolbar, useColour } from '@/components/ui';
import { adjustStock, editProduct, showProduct } from '@/components/editors';
import { openEntry } from '@/components/entries';

export default function Products() {
  const s = useSnap(), scope = useScope(), c = useColour(), [q, setQ] = useState(''), k = q.trim().toLowerCase(), mine = s.products.filter(inScope(scope)), name = (id: number) => s.businesses.find((b) => b.id === id)?.name || '';
  const list = mine.filter((p) => `${p.name} ${p.sku} ${name(p.business_id)}`.toLowerCase().includes(k));
  return <>
    <Toolbar><div className="relative w-full md:max-w-[420px] md:flex-1"><Search size={18} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-faint" aria-hidden /><input type="search" className="input quiet pl-10!" aria-label="Search products" placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} /></div><span className="flex-1 max-md:hidden" />
      <button className="btn max-md:flex-1 max-md:px-2" onClick={() => adjustStock(null)}>Adjust</button><button className="btn max-md:flex-1 max-md:px-2" onClick={() => openEntry('purchase')}><PackagePlus size={18} aria-hidden />Buy stock</button><button className="btn max-md:flex-1 max-md:px-2" onClick={() => editProduct(null)}><Plus size={18} aria-hidden />Add</button></Toolbar>
    {!list.length ? <Empty icon={Package} action={!mine.length && <button className="btn btn-primary" onClick={() => editProduct(null)}>Add product</button>}>{mine.length ? 'No product matches.' : 'No products yet. Add what you sell and its stock is counted for you.'}</Empty> :
      <Table rows={list} open={(p) => showProduct(p.id)} cols={[
        { label: 'Product', sort: (p) => p.name.toLowerCase(), cell: (p) => <span className="flex items-center gap-3"><Tile id={p.business_id} /><span className="min-w-0"><strong className="font-medium">{p.name}</strong> {isLow(p) ? <Pill tone="bad">Low</Pill> : !p.active && <Pill>Hidden</Pill>}<small className="block text-sm text-mute">{name(p.business_id)}{p.sku && `, ${p.sku}`}</small></span></span> },
        { label: 'In stock', sort: (p) => p.qty, cell: (p) => <span className="block max-w-[150px] min-w-[84px]"><span className="num"><strong className="font-semibold">{qty(p.qty)}</strong> {p.unit}</span><Meter className="mt-1.5" part={p.reorder_level ? p.qty / (p.reorder_level * 3) : p.qty > 0 ? 1 : 0} color={isLow(p) ? 'var(--bad)' : c.of(p.business_id)} /></span> },
        { label: 'Cost', right: true, wide: true, sort: (p) => p.cost, cell: (p) => <span className="num">{money(p.cost)}</span> }, { label: 'Sells for', right: true, wide: true, sort: (p) => p.sale_price, cell: (p) => <span className="num">{money(p.sale_price)}</span> }, { label: 'Worth', right: true, wide: true, sort: (p) => p.value, cell: (p) => <strong className="num font-semibold">{money(p.value)}</strong> },
      ]} />}
  </>;
}
