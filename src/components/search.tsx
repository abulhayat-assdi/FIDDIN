'use client';
// New entry and search: one place that reaches every form, page, person and product.
import { useState, type ReactNode } from 'react';
import { ContactRound, FileSpreadsheet, Package, PackagePlus, Search, Users, X, type LucideIcon } from 'lucide-react';
import { setScope, useScope, useSnap } from '@/lib/store';
import { qty } from '@/lib/format';
import { Command, cx, Empty, Tile } from './ui';
import { hide, show, useGo } from './panels';
import { GROUPS, KINDS, openEntry } from './entries';
import { editProduct, editStaff, showContact, showProduct } from './editors';
import { pagesFor } from './nav';
import { openExcel } from './excel';

type Hit = { icon?: LucideIcon; lead?: ReactNode; text: string; note?: string; run: () => void };
function Finder({ find }: { find: boolean }) {
  const s = useSnap(), scope = useScope(), go = useGo(), [q, setQ] = useState(''), [at, setAt] = useState(0), k = q.trim().toLowerCase(), has = (t: string) => t.toLowerCase().includes(k), back = () => openFinder(find);
  const usable = (id: string) => id !== 'investor_payout' || s.parties.some((p) => p.type === 'Investor');
  const act = (id: string): Hit => ({ icon: KINDS[id].icon, text: KINDS[id].title, run: () => openEntry(id, { back }) });
  const addProduct: Hit = { icon: PackagePlus, text: 'Add product', run: () => editProduct(null, back) };
  const pages = pagesFor(s, scope).map((p): Hit => ({ icon: p.icon, text: p.name, run: () => go(p.path) })).concat({ icon: FileSpreadsheet, text: 'Excel file', run: () => openExcel(scope) });
  const groups: [string, Hit[]][] = (!k ? (find ? [['Pages', pages]] : GROUPS.map(([g, ids], i) => [g, [...ids.filter(usable).map(act), ...(i ? [] : [addProduct])]])) : [
    ['Make an entry', Object.keys(KINDS).filter((id) => usable(id) && has(KINDS[id].title + ' ' + KINDS[id].group)).sort((a, b) => Number(KINDS[b].title.toLowerCase().startsWith(k)) - Number(KINDS[a].title.toLowerCase().startsWith(k))).map(act).concat(has('Add product') ? [addProduct] : [])],
    ['Businesses', s.businesses.filter((b) => b.active && has(b.name + ' ' + b.code)).map((b): Hit => ({ lead: <Tile id={b.id} size="s" />, text: b.name, note: 'Show only this', run: () => { setScope(b.id); hide(); } }))],
    ['Contacts', s.parties.filter((p) => has(p.name + ' ' + p.phone)).map((p): Hit => ({ icon: ContactRound, text: p.name, note: p.type, run: () => showContact(p.id, back) }))],
    ['Products', s.products.filter((p) => has(p.name + ' ' + p.sku)).map((p): Hit => ({ icon: Package, text: p.name, note: `${qty(p.qty)} ${p.unit}`, run: () => showProduct(p.id, back) }))],
    ['Staff', s.employees.filter((e) => has(e.name + ' ' + e.designation)).map((e): Hit => ({ icon: Users, text: e.name, note: e.designation, run: () => editStaff(e, back) }))],
    ['Pages', pages.filter((p) => has(p.text))], ['Records', [{ icon: Search, text: `Search all records for "${q.trim()}"`, run: () => go(`/records?q=${encodeURIComponent(q.trim())}`) }]],
  ] as [string, Hit[]][]).map(([g, l]) => [g, l.slice(0, k ? 6 : 20)] as [string, Hit[]]).filter(([, l]) => l.length);
  const flat = groups.flatMap(([, l]) => l);
  const starts = groups.map((_, i) => groups.slice(0, i).reduce((t, [, l]) => t + l.length, 0));
  return (
    <Command label={find ? 'Search' : 'New entry'} close={hide}>
      <div className="flex items-center gap-3 border-b border-line px-5 py-2.5"><Search size={20} className="flex-none text-faint" aria-hidden />
        <input data-focus={find || (typeof window !== 'undefined' && !matchMedia('(pointer: coarse)').matches) || undefined} role="combobox" aria-expanded aria-controls="hits" aria-activedescendant={`hit${at}`} aria-label={find ? 'Search' : 'Find an entry'} autoComplete="off" value={q} placeholder={find ? 'Search people, products, pages or entries' : 'What happened? Type to find it'} className="min-h-[46px] w-full min-w-0 bg-transparent text-[19px] outline-none placeholder:text-faint" onChange={(e) => { setQ(e.target.value); setAt(0); }}
          onKeyDown={(e) => { const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (d && flat.length) { e.preventDefault(); const n = Math.max(0, Math.min(flat.length - 1, at + d)); setAt(n); document.getElementById(`hit${n}`)?.scrollIntoView({ block: 'nearest' }); } if (e.key === 'Enter' && flat[at]) { e.preventDefault(); flat[at].run(); } }} />
        <button type="button" className="btn btn-ghost btn-icon -mr-2" aria-label="Close" onClick={hide}><X size={20} aria-hidden /></button></div>
      <div id="hits" className="overflow-y-auto overscroll-contain px-3 pb-3">
        {flat.length ? groups.map(([g, list], gi) => <section key={g}><h3 className="mx-3 mt-3.5 mb-1 text-[15px] font-medium tracking-normal text-mute">{g}</h3><div className={cx('grid gap-0.5', !k && 'xs:grid-cols-2')}>{list.map((h, i) => { const n = starts[gi] + i, Icon = h.icon; return <button key={i} id={`hit${n}`} type="button" onClick={h.run} onPointerMove={() => setAt(n)} className={cx('flex min-h-[46px] items-center gap-3 rounded-xl px-3 text-left leading-tight', n === at && 'md:bg-fill')}>{h.lead || (Icon && <Icon size={18} strokeWidth={1.75} className="flex-none text-mute" aria-hidden />)}<span className="min-w-0 truncate">{h.text}</span>{h.note && <small className="ml-auto flex-none text-sm text-mute">{h.note}</small>}</button>; })}</div></section>) : <div className="p-3"><Empty icon={Search}>Nothing matches. Try part of a name.</Empty></div>}
      </div>
    </Command>
  );
}
export const openFinder = (find = false) => show(<Finder find={find} />);
