'use client';
// Makes an Excel file of one business, or of all of them, on this device.
import { useState } from 'react';
import { Download, FileSpreadsheet, Share2 } from 'lucide-react';
import { getSnap, problem, refresh, toast, useScope, useSnap } from '@/lib/store';
import { read } from '@/lib/api';
import { headOffice, periodDates } from '@/lib/derive';
import { businessColour, pair } from '@/lib/colour';
import { niceDay } from '@/lib/format';
import type { Report } from '@/lib/types';
import type { MonthRow, SheetEntry } from '@/lib/workbook';
import type { Sheet } from '@/lib/xlsx';
import { cx, Panel, Seg, Spin, Tile } from './ui';
import { hide, show } from './panels';
import { download } from './download';

const TOGETHER = 'all';
type Done = { file: File; sheets: number };
/** The colour headings get: the one the business has in the app, dark enough for white letters. */
const colourOf = (scope: number | null) => { const s = getSnap(); return pair(businessColour(s.businesses.find((b) => b.id === scope), s.settings.accent))[0]; };
export async function toFile(name: string, sheets: Sheet[], scope: number | null, title: string) {
  const s = getSnap(), { workbook } = await import('@/lib/xlsx'), blob = await workbook(sheets, { colour: colourOf(scope), lakh: s.settings.number_style === 'lakh', title, by: s.settings.company_name });
  return new File([blob], `${name.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()}.xlsx`, { type: blob.type });
}
async function make(scope: number | null, from: string, to: string, tell: (n: number) => void): Promise<Done> {
  for (let tries = 0; tries < 3; tries++) {
    await refresh(); // the sheets and the figures of today have to be of the same moment
    const s = getSnap(), p = { ...(scope !== null && { business_id: scope }), ...(from && { from }), to }, entries: SheetEntry[] = [];
    const [report, months] = await Promise.all([read<Report>('report', p), read<MonthRow[]>('sheet', { ...p, part: 'months' })]);
    for (let l: SheetEntry[]; ;) { const last = entries.at(-1); l = await read<SheetEntry[]>('sheet', { ...p, ...(last && { after_day: last.day, after_id: last.id }) }); entries.push(...l); tell(entries.length); if (l.length < 5000) break; }
    if ((await read<number>('version')) !== s.version) continue;
    const { build } = await import('@/lib/workbook'), { title, sheets } = build(s, { scope, from, to, report, months, entries });
    return { file: await toFile(`${title} ${from || 'all'} to ${to}`, sheets, scope, title), sheets: sheets.length };
  }
  throw new Error('Someone kept saving entries. Try again in a moment.');
}
const canShare = (file: File) => { try { return matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [file] }); } catch { return false; } };

function ExcelPanel({ start }: { start: number | null }) {
  const s = useSnap(), ho = headOffice(s), live = s.businesses.filter((b) => b.active), [pick, setPick] = useState<string>(start === null || (start === ho && live.length > 1) ? TOGETHER : String(start));
  const [kind, setKind] = useState('all'), [from, setFrom] = useState(''), [to, setTo] = useState(s.today), [busy, setBusy] = useState(false), [count, setCount] = useState(0), [done, setDone] = useState<Done | null>(null);
  const scope = pick === TOGETHER ? null : Number(pick), [a, b] = kind === 'custom' ? [from, to || s.today] : periodDates(kind, s.today, s.settings.fiscal_month), wrong = !!a && a > b;
  const change = (f: () => void) => { setDone(null); f(); };
  const run = async () => { if (busy || wrong) return; setBusy(true); setCount(0); try { const d = await make(scope, a, b, setCount); setDone(d); download(d.file.name, d.file); } catch (e) { toast(problem(e), true); } setBusy(false); };
  const option = (v: string, id: number | null, name: string, note: string) => <label key={v} className={cx('flex min-h-[58px] cursor-pointer items-center gap-3 rounded-2xl px-3.5 py-2 has-focus-visible:outline-2', pick === v ? 'bg-wash ring-2 ring-accent' : 'bg-fill')}><input type="radio" name="what" className="sr-only" checked={pick === v} onChange={() => change(() => setPick(v))} /><Tile id={id} /><span className="min-w-0 leading-tight"><span className="block truncate font-semibold">{name}</span><small className="block text-sm text-mute">{note}</small></span></label>;
  return (
    <Panel title="Excel file" close={hide}>
      <fieldset className="mb-5"><legend className="mb-2 font-medium">Whose books</legend><div className="grid gap-2">{live.length > 1 && option(TOGETHER, null, 'Everything together', `Head office and all ${live.length - 1} businesses`)}{live.map((x) => option(String(x.id), x.id, x.name, x.id === ho ? 'Only the head office itself' : 'Only this business'))}</div></fieldset>
      <div className="mb-5"><p className="mb-2 font-medium">Which time</p><div className="flex flex-wrap gap-2"><Seg label="Which time" value={kind} onChange={(k) => change(() => { if (k === 'custom' && !from) setFrom(a || s.today.slice(0, 8) + '01'); setKind(k); })} items={[['all', 'All'], ['month', 'This month'], ['last', 'Last month'], ['year', 'This year'], ['custom', 'Dates']]} /></div>
        {kind === 'custom' && <div className="mt-2.5 flex items-center gap-2.5"><input type="date" aria-label="From" className="input" value={from} onChange={(e) => change(() => setFrom(e.target.value))} /><span className="text-mute">to</span><input type="date" aria-label="To" className="input" value={to} onChange={(e) => change(() => setTo(e.target.value))} /></div>}
        {wrong ? <p role="alert" className="mt-2 text-sm font-medium text-bad">The first date is after the last one.</p> : <p className="mt-2 text-sm text-mute">{a ? `${niceDay(a)} to ${niceDay(b)}` : `From the first entry to ${niceDay(b)}`}</p>}</div>
      {!done && <button className="btn btn-primary min-h-[52px] w-full" onClick={run} disabled={busy || wrong}>{busy ? <Spin /> : <Download size={18} aria-hidden />}{busy ? (count > 4999 ? `${count} entries so far` : 'Making the file') : 'Download Excel file'}</button>}
      {done && <div role="status" className="rounded-2xl bg-wash p-4"><p className="flex items-start gap-3"><FileSpreadsheet size={22} strokeWidth={1.75} className="mt-0.5 flex-none text-accent-text" aria-hidden /><span className="min-w-0"><span className="block font-semibold break-words">{done.file.name}</span><small className="block text-sm text-mute">Saved in your downloads. {done.sheets} sheets, opens in Excel or Google Sheets.</small></span></p>
        <div className="mt-3.5 flex flex-wrap gap-2">{canShare(done.file) && <button className="btn btn-primary" onClick={() => { navigator.share({ files: [done.file], title: done.file.name }).catch(() => {}); }}><Share2 size={18} aria-hidden />Share</button>}<button className="btn bg-raise" onClick={() => download(done.file.name, done.file)}><Download size={18} aria-hidden />Save again</button></div></div>}
    </Panel>
  );
}
export const openExcel = (start: number | null) => show(<ExcelPanel start={start} />);
export function ExcelButton({ className, short }: { className?: string; short?: boolean }) { const scope = useScope(); return <button className={cx('btn', className)} onClick={() => openExcel(scope)} aria-label={short ? 'Excel file' : undefined}><FileSpreadsheet size={18} aria-hidden />{short ? 'Excel' : 'Excel file'}</button>; }
