'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { ChevronLeft, HandCoins, Printer, Share2, Undo2 } from 'lucide-react';
import { toast, useRead, useSnap } from '@/lib/store';
import { money, niceDay, qty } from '@/lib/format';
import type { Invoice } from '@/lib/types';
import { cx, Failed, Pill, Tile, Waiting } from '@/components/ui';
import { show } from '@/components/panels';
import { ReturnForm } from '@/components/items';
import { openEntry } from '@/components/entries';
import { voidEntry } from '@/components/editors';

function View() {
  const id = Number(useSearchParams().get('id')), s = useSnap(), r = useRead<Invoice | null>('invoice', { id }, { skip: !id }), v = r.data;
  if (r.error && !v) return <Failed text={r.error} again={r.again} />;
  if (v === undefined) return <Waiting rows={5} />;
  if (!v) return <Failed text="This invoice does not exist." again={r.again} />;
  const b = s.businesses.find((x) => x.id === v.business_id), set = s.settings, settled = v.total - v.returned - v.open;
  const share = async () => {
    const text = `${b?.name}\nInvoice ${v.number}, ${niceDay(v.day)}\n${v.lines.map((l) => `${l.description} x ${qty(l.qty)}: ${money(l.amount)}`).join('\n')}\nTotal ${money(v.total)}${v.open ? `\nDue ${money(v.open)}${v.due_date ? ` by ${niceDay(v.due_date)}` : ''}` : '\nPaid'}\n${set.invoice_footer}`;
    if (navigator.share) await navigator.share({ title: `Invoice ${v.number}`, text }).catch(() => {}); else { await navigator.clipboard.writeText(text); toast('Invoice text copied'); }
  };
  const line = (k: string, n: number, big?: boolean) => <div className={cx('flex justify-between py-[5px]', big && 'mt-2 border-t-2 border-[#15211d] pt-3 text-2xl font-semibold')}><span>{k}</span><span className="num">{money(n)}</span></div>;
  return <>
    <div className="noprint mx-auto mb-4 flex max-w-[780px] flex-wrap items-center gap-2"><Link href="/invoices" className="btn btn-ghost -ml-3"><ChevronLeft size={18} aria-hidden />Invoices</Link><span className="flex-1" />
      {!v.void && v.open > 0 && <button className="btn btn-primary" onClick={() => openEntry('receive_due', { pick: `${v.party_id}|${v.business_id}` })}><HandCoins size={18} aria-hidden />Got paid</button>}
      <button className="btn" onClick={share}><Share2 size={18} aria-hidden />Share</button><button className="btn" onClick={() => window.print()}><Printer size={18} aria-hidden />Print or PDF</button></div>
    <article className="mx-auto max-w-[780px] rounded-[18px] border border-[#dfe5e3] bg-white p-6 text-[#15211d] md:p-11 print:border-0 print:p-0">
      <div className="mb-8 flex flex-wrap justify-between gap-6"><div className="flex items-center gap-3.5"><Tile id={v.business_id} size="l" /><div><h2 className="text-[28px]">{b?.name}</h2><p className="text-[15px] text-[#52605b]">{set.company_name}</p></div></div>
        <div className="md:text-right"><h3>Invoice {v.number}</h3><p className="text-[15px] text-[#52605b]">{niceDay(v.day)}{v.open > 0 && v.due_date && <><br />Due by {niceDay(v.due_date)}</>}</p>{v.void && <Pill tone="bad">Void</Pill>}</div></div>
      <div className="mb-8 flex flex-wrap justify-between gap-6"><div><p className="text-[15px] text-[#52605b]">Billed to</p><strong className="font-semibold">{v.customer}</strong>{v.phone && <p>{v.phone}</p>}</div><p className="text-[15px] whitespace-pre-line text-[#52605b] md:text-right">{[set.invoice_address, set.invoice_phone].filter(Boolean).join('\n')}</p></div>
      <table className="w-full"><thead><tr className="border-b border-[#dfe5e3] text-[15px] text-[#52605b]"><th className="pb-2 text-left font-medium">Item</th><th className="pb-2 pl-3 text-right font-medium">Qty</th><th className="pb-2 pl-3 text-right font-medium max-xs:hidden">Price</th><th className="pb-2 pl-3 text-right font-medium">Amount</th></tr></thead>
        <tbody>{v.lines.map((l) => <tr key={l.line_no} className="border-b border-[#dfe5e3] align-top"><td className="py-3">{l.description}{l.returned > 0 && <small className="block text-sm text-[#52605b]">{qty(l.returned)} returned</small>}</td><td className="num py-3 pl-3 text-right">{qty(l.qty)}</td><td className="num py-3 pl-3 text-right max-xs:hidden">{money(l.price)}</td><td className="num py-3 pl-3 text-right">{money(l.amount)}</td></tr>)}</tbody></table>
      <div className="mt-4 ml-auto max-w-[320px]">{line('Subtotal', v.subtotal)}{v.discount > 0 && line('Discount', -v.discount)}{v.delivery > 0 && line('Delivery', v.delivery)}{line('Total', v.total, true)}{v.returned > 0 && line('Returned', -v.returned)}{line('Paid', settled)}{line('Due', v.open)}</div>
      {v.note && <p className="mt-5 text-[15px] text-[#52605b]">{v.note}</p>}{set.invoice_footer && <p className="mt-9 text-[15px] text-[#52605b]">{set.invoice_footer}</p>}
    </article>
    {!v.void && <div className="noprint mx-auto mt-4 flex max-w-[780px] flex-wrap gap-2">{v.lines.some((l) => l.qty > l.returned) && <button className="btn" onClick={() => show(<ReturnForm v={v} />)}><Undo2 size={18} aria-hidden />Goods returned</button>}<button className="btn btn-bad" onClick={() => voidEntry(v.txn_id, `invoice ${v.number}`)}>Void this invoice</button></div>}
  </>;
}
export default function Page() { return <Suspense fallback={<Waiting />}><View /></Suspense>; }
