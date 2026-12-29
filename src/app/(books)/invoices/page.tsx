'use client';
import { useDeferredValue, useMemo, useState } from 'react';
import { Receipt, Search, ShoppingCart } from 'lucide-react';
import { problem, toast, useRead, useTradeScope, warm } from '@/lib/store';
import { read } from '@/lib/api';
import { money, niceDay } from '@/lib/format';
import type { InvoiceRow, Payload } from '@/lib/types';
import { Empty, Failed, Pill, Seg, Spin, Table, Tile, Toolbar, Waiting } from '@/components/ui';
import { useGo } from '@/components/panels';
import { openEntry } from '@/components/entries';
import { invoiceState } from '@/components/invoice-state';

const PAGE = 60;
export default function Invoices() {
  const scope = useTradeScope(), go = useGo(), [state, setState] = useState<'' | 'paid' | 'due' | 'void'>(''), [q, setQ] = useState(''), slow = useDeferredValue(q.trim());
  const p = useMemo(() => { const o: Payload = {}; if (scope) o.business_id = scope; if (state) o.state = state; if (slow) o.q = slow; return o; }, [scope, state, slow]);
  const r = useRead<InvoiceRow[]>('invoices', p), key = JSON.stringify(p) + r.fresh, [more, setMore] = useState({ key: '', rows: [] as InvoiceRow[], end: false }), [busy, setBusy] = useState(false), extra = more.key === key ? more : { rows: [], end: false }, rows = [...(r.data || []), ...extra.rows];
  const next = async () => { const last = rows.at(-1)!; setBusy(true); try { const l = await read<InvoiceRow[]>('invoices', { ...p, before_day: last.day, before_id: last.id }); setMore({ key, rows: [...extra.rows, ...l], end: l.length < PAGE }); } catch (e) { toast(problem(e), true); } setBusy(false); };
  return <>
    <Toolbar>
      <div className="relative w-full md:order-2 md:w-auto md:max-w-[420px] md:min-w-[210px] md:flex-1"><Search size={18} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-faint" aria-hidden /><input type="search" className="input quiet pl-10!" aria-label="Search invoices" placeholder="Search a customer or number" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <Seg label="Show" value={state} onChange={setState} items={[['', 'All'], ['paid', 'Paid'], ['due', 'With due'], ['void', 'Void']]} />
      <button className="btn max-md:flex-1 md:order-3 md:ml-auto" onClick={() => openEntry('sale')}><ShoppingCart size={18} aria-hidden />New sale</button>
    </Toolbar>
    {r.error && !r.data ? <Failed text={r.error} again={r.again} /> : !r.data ? <Waiting rows={7} /> : !rows.length ? <Empty icon={Receipt}>{state || slow ? 'No invoice matches.' : 'No invoices yet. Each new sale makes one.'}</Empty> :
      <Table rows={rows} open={(v) => { warm('invoice', { id: v.id }); go(`/invoice?id=${v.id}`); }} dim={(v) => v.void} cols={[
        { label: 'Invoice', sort: (v) => v.id, cell: (v) => <span className="flex items-center gap-3"><Tile id={v.business_id} /><span><strong className="num font-medium">{v.number}</strong><small className="block text-sm text-mute">{niceDay(v.day)}</small></span></span> },
        { label: 'Customer', wide: true, sort: (v) => v.customer.toLowerCase(), cell: (v) => v.customer },
        { label: 'Status', wide: true, sort: (v) => invoiceState(v)[0], cell: (v) => { const [t, tone] = invoiceState(v); return <Pill tone={tone}>{t}</Pill>; } },
        { label: 'Total', right: true, sort: (v) => v.total, cell: (v) => <><strong className="num font-semibold">{money(v.total)}</strong><small className="block max-w-[46vw] truncate text-sm text-mute md:hidden">{v.customer}</small>{v.open > 0 && !v.void && <small className="num block text-sm text-warn">{money(v.open)} due</small>}</> },
      ]} />}
    {r.fresh && !extra.end && rows.length >= PAGE && <button className="btn mt-5 w-full" onClick={next} disabled={busy}>{busy && <Spin />}Show older invoices</button>}
  </>;
}
