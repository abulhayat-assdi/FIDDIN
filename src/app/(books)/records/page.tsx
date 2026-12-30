'use client';
import { useSearchParams } from 'next/navigation';
import { Fragment, Suspense, useDeferredValue, useMemo, useState } from 'react';
import { Download, List, Search, X } from 'lucide-react';
import { problem, toast, useRead, useScope, useSnap } from '@/lib/store';
import { read } from '@/lib/api';
import { headOffice, periodDates } from '@/lib/derive';
import { dayName, kindName, money, toPaisa } from '@/lib/format';
import type { Entry, Payload } from '@/lib/types';
import { cx, Empty, Failed, Seg, Spin, Toolbar, Waiting } from '@/components/ui';
import { EntryRow } from '@/components/entry-row';
import { openFinder } from '@/components/search';
import { download } from '@/components/download';
import { toFile } from '@/components/excel';
import { serial, type Cell } from '@/lib/xlsx';

const PAGE = 60;
function Records() {
  const s = useSnap(), here = useScope(), head = here !== null && here === headOffice(s), [own, setOwn] = useState(false), scope = head && !own ? null : here, url = useSearchParams(), account = Number(url.get('account')) || null;
  const [flow, setFlow] = useState<'' | 'in' | 'out' | 'none'>(''), [q, setQ] = useState(url.get('q') || ''), [when, setWhen] = useState('all'), [from, setFrom] = useState(''), [to, setTo] = useState(''), [acc, setAcc] = useState(account), slow = useDeferredValue(q.trim());
  const [seen, setSeen] = useState(account); if (seen !== account) { setSeen(account); setAcc(account); }
  const dates = when === 'custom' ? [from, to] : when === 'all' ? ['', ''] : periodDates(when, s.today, s.settings.fiscal_month);
  const p = useMemo(() => { const o: Payload = { limit: PAGE }; if (scope) o.business_id = scope; if (flow) o.flow = flow; if (acc) o.account_id = acc; if (dates[0]) o.from = dates[0]; if (dates[1]) o.to = dates[1]; if (slow) { o.q = slow; const n = toPaisa(slow); if (n) o.q_amount = n; } return o; }, [scope, flow, acc, dates[0], dates[1], slow]); // eslint-disable-line react-hooks/exhaustive-deps
  // The newest entries are already on the device, so an unfiltered page opens with no wait.
  const bare = !scope && !flow && !acc && !dates[0] && !dates[1] && !slow, r = useRead<Entry[]>('records', p, { first: bare ? s.recent : undefined }), key = JSON.stringify(p) + s.version;
  const [more, setMore] = useState<{ key: string; rows: Entry[]; end: boolean }>({ key: '', rows: [], end: false }), [busy, setBusy] = useState(false), extra = more.key === key ? more : { rows: [], end: false }, rows = [...(r.data || []), ...extra.rows];
  const net = new Map<string, number>(); for (const e of rows) if (!e.void) net.set(e.day, (net.get(e.day) || 0) + e.cash);
  const next = async () => { const last = rows.at(-1)!; setBusy(true); try { const l = await read<Entry[]>('records', { ...p, before_day: last.day, before_id: last.id }); setMore({ key, rows: [...extra.rows, ...l], end: l.length < PAGE }); } catch (e) { toast(problem(e), true); } setBusy(false); };
  const [saving, setSaving] = useState(false);
  const file = async () => {
    setSaving(true);
    try { const all: Entry[] = []; let l: Entry[]; do { const last = all.at(-1); l = await read<Entry[]>('records', { ...p, limit: 1000, ...(last && { before_day: last.day, before_id: last.id }) }); all.push(...l); } while (l.length === 1000);
      const name = (id: number) => s.businesses.find((b) => b.id === id)?.name || '', cols = ['Date', 'What', 'Business', 'Details', 'Note', 'Amount', 'Money in', 'Money out', 'Status'], end = all.length + 1;
      const file = await toFile(`Records ${s.today}`, [{ name: 'Records', cols: [13, 26, 26, 46, 30, 16, 16, 16, 10], freeze: 1, heights: { 0: 24 }, filter: `A1:I${end}`, rows: [cols.map((v, i) => ({ v, look: i > 4 && i < 8 ? 'headRight' as const : 'head' as const })), ...all.map((e): Cell[] => { const cash = e.void ? 0 : e.cash / 100; return [{ v: serial(e.day), look: 'date' }, kindName(e.kind), e.businesses.map(name).join(', '), e.parts.join(', '), e.note, { v: e.amount / 100, look: 'money' }, { v: cash > 0 ? cash : null, look: 'money' }, { v: cash < 0 ? -cash : null, look: 'money' }, e.void ? 'Void' : '']; }),
        [{ v: 'Total', look: 'total' }, ...Array.from({ length: 5 }, (): Cell => ({ v: null, look: 'total' })), ...['G', 'H'].map((c, k): Cell => ({ v: all.reduce((t, e) => t + (e.void ? 0 : Math.max(0, k ? -e.cash : e.cash)), 0) / 100, look: 'totalMoney', f: `SUBTOTAL(109,${c}2:${c}${end})` })), { v: null, look: 'total' }]] }], here, 'Records'); download(file.name, file); } catch (e) { toast(problem(e), true); } setSaving(false);
  };
  return <>
    <Toolbar>
      <div className="relative w-full md:order-2 md:w-auto md:max-w-[420px] md:min-w-[210px] md:flex-1"><Search size={18} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-faint" aria-hidden /><input type="search" className="input quiet pl-10!" aria-label="Search records" placeholder="Search a name, note or amount" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <Seg label="Show" value={flow} onChange={setFlow} items={[['', 'All'], ['in', 'Money in'], ['out', 'Money out'], ['none', 'No cash']]} />
      <select aria-label="Period" className="input quiet w-auto! flex-1 md:order-3 md:flex-none" value={when} onChange={(e) => setWhen(e.target.value)}><option value="all">Any date</option><option value="month">This month</option><option value="last">Last month</option><option value="year">This financial year</option><option value="custom">Choose dates</option></select>
      <button className="btn max-md:btn-icon md:order-4 md:ml-auto" onClick={file} disabled={saving} aria-label="Save this list as an Excel file">{saving ? <Spin /> : <Download size={18} aria-hidden />}<span className="max-md:hidden">Excel</span></button>
    </Toolbar>
    {head && <div className="mb-3"><Seg small label="Whose records" value={own ? 'own' : 'all'} onChange={(v) => setOwn(v === 'own')} items={[['all', 'Every business'], ['own', 'Head office only']]} /></div>}
    {when === 'custom' && <Toolbar><input type="date" aria-label="From date" className="input quiet w-auto!" value={from} onChange={(e) => setFrom(e.target.value)} /><span className="text-mute">to</span><input type="date" aria-label="To date" className="input quiet w-auto!" value={to} onChange={(e) => setTo(e.target.value)} /></Toolbar>}
    {acc && <p className="mb-3"><button className="btn btn-sm bg-wash" onClick={() => setAcc(null)}>{s.accounts.find((a) => a.id === acc)?.name}<X size={15} aria-label="Show every account" /></button></p>}
    {r.error && !r.data ? <Failed text={r.error} again={r.again} /> : !r.data ? <Waiting rows={7} /> : !rows.length ? (bare ? <Empty icon={List} action={<button className="btn btn-primary" onClick={() => openFinder()}>New entry</button>}>No entries yet. Your first one shows up here.</Empty> : <Empty icon={List}>Nothing matches. Change the search or the filter.</Empty>) :
      <ul className={cx(slow !== q.trim() && 'opacity-60')}>{rows.map((e, i) => <Fragment key={e.id}>{e.day !== rows[i - 1]?.day && <li className="sticky top-[66px] z-5 flex items-baseline justify-between bg-sheet pt-5 pb-1.5 font-semibold"><h2 className="text-lg">{dayName(e.day, s.today)}</h2>{!!net.get(e.day) && <span className="num text-[15px] font-normal text-mute">{net.get(e.day)! > 0 && '+'}{money(net.get(e.day)!)}</span>}</li>}<EntryRow e={e} /></Fragment>)}</ul>}
    {r.fresh && !extra.end && rows.length >= PAGE && <button className="btn mt-5 w-full" onClick={next} disabled={busy}>{busy && <Spin />}Show older entries</button>}
  </>;
}
export default function Page() { return <Suspense fallback={<Waiting />}><Records /></Suspense>; }
