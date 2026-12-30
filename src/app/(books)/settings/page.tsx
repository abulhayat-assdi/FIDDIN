'use client';
import { useSearchParams } from 'next/navigation';
import { Suspense, useRef, useState, type ReactNode } from 'react';
import { Download, LogOut, Pencil, Plus, ShieldCheck } from 'lucide-react';
import { getSnap, newId, problem, refresh, save, signOut, toast, useRead, useScope, useSnap, useStore } from '@/lib/store';
import { read } from '@/lib/api';
import { clock, kindName, money, MONTHS, niceDay } from '@/lib/format';
import type { Account, Activity } from '@/lib/types';
import { cx, Next, Pill, Row, Spin, Tile, Waiting } from '@/components/ui';
import { askFirst, show, useGo } from '@/components/panels';
import { collect, FieldBox, FormPanel, starting, type Field } from '@/components/form';
import { editAccount, editBusiness, editShares } from '@/components/editors';
import { headOffice, sharesIn } from '@/lib/derive';
import { PasswordForm } from '@/components/login';
import { LookChoice } from '@/components/shell';
import { download } from '@/components/download';
import { openExcel } from '@/components/excel';

const TABS = [['business', 'This business'], ['company', 'Company'], ['invoice', 'Invoice'], ['accounts', 'Categories and methods'], ['people', 'People and password'], ['books', 'Books and backup'], ['activity', 'Activity']] as const;
type Tab = (typeof TABS)[number][0];

function Form({ fields, shape }: { fields: Field[]; shape?: (p: Record<string, unknown>) => Record<string, unknown> }) {
  const { today } = useSnap(), [d, setD] = useState(() => starting(fields, today)), [errors, setErrors] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false);
  const submit = async () => { const { p, errors: bad } = collect(fields, d); setErrors(bad); if (Object.keys(bad).length || busy) return; setBusy(true); try { await save('settings_save', shape ? shape(p) : p, newId()); toast('Settings saved'); } catch (e) { toast(problem(e), true); } setBusy(false); };
  return <form noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}><div className="grid grid-cols-1 gap-x-3.5 xs:grid-cols-2">{fields.map((f) => <FieldBox key={f.n} f={f} d={d} set={(n, v) => { setErrors({}); setD((o) => ({ ...o, [n]: v })); }} error={errors[f.n]} />)}</div><button className="btn btn-primary" disabled={busy}>{busy && <Spin />}Save changes</button></form>;
}
function Accounts() {
  const s = useSnap(), group = (t: string, l: Account[]) => <section className="mt-5"><h3>{t}</h3><ul>{l.map((a) => <Row key={a.id} onClick={() => editAccount(a)} title={a.name} end={a.active ? <Pencil size={16} className="text-mute" aria-hidden /> : <Pill>Hidden</Pill>} />)}</ul></section>, cat = (t: string) => s.accounts.filter((a) => a.kind === 'category' && a.type === t);
  return <><div className="flex items-center justify-between gap-3"><p className="text-mute">Rename these or add your own. Hidden ones stay in old records. A payment method only says how something was paid.</p><button className="btn" onClick={() => editAccount(null)}><Plus size={18} aria-hidden />Add</button></div>{group('Payment methods', s.accounts.filter((a) => a.kind === 'money'))}{group('Expense categories', cat('Expense'))}{group('Income categories', cat('Income'))}</>;
}
/** Everything that belongs to the business on screen, in one place. */
function BusinessTab({ id }: { id: number }) {
  const s = useSnap(), go = useGo(), b = s.businesses.find((x) => x.id === id)!, staff = s.employees.filter((e) => e.business_id === id && e.active).length, goods = s.products.filter((p) => p.business_id === id && p.active).length;
  const who = sharesIn(s, id, s.today.slice(0, 7)).map((x) => `${x.owner_id === null ? 'Head office' : s.owners.find((o) => o.id === x.owner_id)?.name} ${x.share}%`).join(', ');
  return <><div className="mb-4 flex items-center gap-4"><Tile id={id} size="xl" /><div className="min-w-0"><h2 className="truncate text-2xl">{b.name}</h2><p className="text-mute">{b.description || `Since ${niceDay(b.start_date)}`}</p></div></div>
    <ul><Row onClick={() => editBusiness(b)} title="Name, code and colour" sub={`${b.name}, ${b.code}`} end={<Pencil size={16} className="text-mute" aria-hidden />} /><Row onClick={() => editShares(id)} title="Owners, shares and their salary" sub={who || 'Not set yet'} end={<Pencil size={16} className="text-mute" aria-hidden />} />
      <Row onClick={() => go('/staff')} title="Staff" sub={staff ? `${staff} working` : 'Nobody yet'} end={<Next />} />{id !== headOffice(s) && <Row onClick={() => go('/products')} title="Products" sub={goods ? `${goods} on sale` : 'None yet'} end={<Next />} />}<Row onClick={() => openExcel(id)} title="Excel file" sub="Its books, to download" end={<Download size={16} className="text-mute" aria-hidden />} /></ul></>;
}
function People() {
  const s = useSnap(), r = useRead<{ user_id: string; email: string; name: string }[]>('members', {}), [change, setChange] = useState(false);
  return <>
    <div className="flex items-center justify-between gap-3"><p className="text-mute">These people can open the app and see everything in it.</p><button className="btn" onClick={() => show(<FormPanel title="Add person" action="member_add" done="Person added" label="Give access" note="First create their login in Supabase, under Authentication, Users. Then enter the same email here. They get full access to the books." fields={[{ n: 'name', label: 'Name' }, { n: 'email', label: 'Email', type: 'email', required: true }]} />)}><Plus size={18} aria-hidden />Add person</button></div>
    {!r.data ? r.error || <Waiting rows={2} /> : <ul className="mt-2">{r.data.map((u) => <Row key={u.user_id} title={u.name || u.email} sub={u.name && u.email} end={u.user_id === s.user.id ? <Pill tone="good">You</Pill> : undefined}>{u.user_id !== s.user.id && <button className="btn btn-sm btn-bad" onClick={() => askFirst({ text: `Remove access for ${u.name || u.email}?`, yes: 'Remove', run: async () => { try { await save('member_remove', { user_id: u.user_id }, newId()); toast('Access removed'); } catch (e) { toast(problem(e), true); } } })}>Remove</button>}</Row>)}</ul>}
    <section className="mt-7 border-t border-line pt-6"><h3 className="mb-3">Your login</h3>{change ? <PasswordForm done={() => setChange(false)} className="max-w-[400px]" /> : <div className="flex flex-wrap gap-2"><button className="btn" onClick={() => setChange(true)}>Change password</button><button className="btn" onClick={() => askFirst({ text: `Sign out ${s.user.email}? The saved copy on this device is removed.`, yes: 'Sign out', no: 'Stay', calm: true, run: signOut })}><LogOut size={18} aria-hidden />Sign out</button></div>}</section>
  </>;
}
/** Everything in one file. Read table by table, and started over if someone saves in between. */
async function backup(tell: (t: string) => void) {
  for (let tries = 0; tries < 3; tries++) {
    const { version, tables } = await read<{ version: number; tables: string[] }>('export'), out: Record<string, unknown[]> = {};
    for (const [i, table] of tables.entries()) { tell(`${i + 1} of ${tables.length}`); out[table] = []; let rows: unknown[]; do { rows = await read<unknown[]>('export', { table, offset: out[table].length }); out[table].push(...rows); } while (rows.length === 2000); }
    if ((await read<number>('version')) !== version) continue;
    const s = getSnap(); download(`${s.settings.company_name || 'books'}-backup-${s.today}.json`, JSON.stringify({ format: 'business-books-1', made: new Date().toISOString(), version, tables: out }), 'application/json');
    return save('backup_done', {}, newId());
  }
  throw new Error('Someone kept saving entries. Try again in a moment.');
}
function BooksTab() {
  const s = useSnap(), [step, setStep] = useState(''), [check, setCheck] = useState<string[] | null>(null), [busy, setBusy] = useState(false);
  return <>
    <Form fields={[{ n: 'lock_date', label: 'Lock entries up to this date', type: 'date', value: s.settings.lock_date || '', hint: 'Nothing on or before it can be added or voided.' }, { n: 'allow_negative_stock', label: 'Sell more than you have in stock', type: 'chips', options: [{ v: 'false', t: 'Do not allow' }, { v: 'true', t: 'Allow' }], value: String(s.settings.allow_negative_stock) }]} />
    <section className="mt-7 border-t border-line pt-6"><h3>Backup</h3><p className="mt-1.5 mb-3.5 text-mute">The free database keeps no copies of its own, so download one every week and keep it in your Google Drive. Last one: {s.last_backup ? clock(s.last_backup) : 'none yet'}. Receipt photos are not in the file. To read or print the books, make an Excel file from Reports.</p><button className="btn" disabled={!!step} onClick={async () => { setStep('starting'); try { await backup(setStep); toast('Backup downloaded'); } catch (e) { toast(problem(e), true); } setStep(''); }}>{step ? <Spin /> : <Download size={18} aria-hidden />}{step ? `Collecting ${step}` : 'Download backup'}</button></section>
    <section className="mt-7 border-t border-line pt-6"><h3>Check the books</h3><p className="mt-1.5 mb-3.5 text-mute">Recounts every entry, all stock and every total from the start.</p><button className="btn" disabled={busy} onClick={async () => { setBusy(true); try { setCheck(await read<string[]>('check')); await refresh(); } catch (e) { toast(problem(e), true); } setBusy(false); }}>{busy ? <Spin /> : <ShieldCheck size={18} aria-hidden />}Check now</button>{check && <p role="status" className={cx('mt-3 font-medium', check.length ? 'text-bad' : 'text-good')}>{check.length ? check.join('. ') : 'Everything adds up.'}</p>}</section>
  </>;
}
const THING: Record<string, string> = { settings: 'Settings', members: 'Access', owners: 'Owner', businesses: 'Business', accounts: 'Account', parties: 'Contact', products: 'Product', employees: 'Staff member', txns: 'Entry', assets: 'Equipment', agreements: 'Agreement' };
function say(a: Activity): [string, string] {
  const [t, op] = a.what.split(' '), x = (a.after || a.before || {}) as Record<string, unknown>;
  if (t === 'txns') return [`${kindName(String(x.kind))} ${op === 'insert' ? 'added' : 'voided'}`, [niceDay(String(x.day)), x.note].filter(Boolean).join(', ')];
  const show = (k: string, v: unknown) => (v === null || v === '' ? 'empty' : /price|salary|^cost$|^amount$/.test(k) ? money(Number(v)) : typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v));
  const changed = a.before && a.after ? Object.keys(a.after).filter((k) => JSON.stringify(a.after![k]) !== JSON.stringify(a.before![k])).map((k) => `${k.replace(/_/g, ' ')}: ${show(k, a.before![k])} to ${show(k, a.after![k])}`).join(', ') : '';
  return [`${THING[t] || t}${x.name || x.email ? ` ${x.name || x.email}` : ''} ${op === 'insert' ? 'added' : op === 'delete' ? 'removed' : 'changed'}`, changed];
}
function ActivityTab() {
  const s = useSnap(), r = useRead<Activity[]>('activity', {}), [more, setMore] = useState<Activity[]>([]), [end, setEnd] = useState(false), v = useRef(s.version), rows = [...(r.data || []), ...(v.current === s.version ? more : [])]; // eslint-disable-line react-hooks/refs
  return <><p className="mb-2 text-mute">Every change, who made it and when. Nothing here can be edited.</p>{!r.data ? r.error || <Waiting rows={6} /> : <ul>{rows.map((a) => { const [t, n] = say(a); return <li key={a.id} className="border-b border-line py-2.5 last:border-0"><span className="block font-medium">{t}</span>{n && <span className="block text-sm break-words text-mute">{n}</span>}<span className="block text-sm text-faint">{a.who}, {clock(a.at)}</span></li>; })}</ul>}
    {r.data && !end && rows.length >= 60 && <button className="btn mt-4 w-full" onClick={async () => { try { v.current = s.version; const l = await read<Activity[]>('activity', { before_id: rows.at(-1)!.id }); setMore([...more, ...l]); setEnd(l.length < 60); } catch (e) { toast(problem(e), true); } }}>Show older changes</button>}</>;
}
function Settings() {
  const s = useSnap(), wanted = useSearchParams().get('tab') as Tab | null, scope = useScope(), [chosen, setTab] = useState<Tab | null>(wanted && TABS.some((t) => t[0] === wanted) ? wanted : null), inside = scope !== null, first: Tab = inside && scope !== headOffice(s) ? 'business' : 'company', tab = chosen && (chosen !== 'business' || inside) ? chosen : first, dark = useStore((x) => x.dark), set = s.settings;
  const panes: Record<Tab, () => ReactNode> = {
    business: () => <BusinessTab id={scope!} />,
    company: () => <><div className="mb-6 border-b border-line pb-4"><LookChoice /></div><Form key={String(dark)} fields={[{ n: 'company_name', label: 'Company name', value: set.company_name, required: true }, { n: 'tagline', label: 'Short line under the name (optional)', value: set.tagline }, { n: 'currency', label: 'Currency sign', value: set.currency, required: true, half: true }, { n: 'number_style', label: 'Number style', type: 'select', half: true, value: set.number_style, options: [{ v: 'lakh', t: '1,00,000 (lakh)' }, { v: 'thousand', t: '100,000' }] }, { n: 'fiscal_month', label: 'Financial year starts in', type: 'select', value: String(set.fiscal_month), options: MONTHS.map((m, i) => ({ v: String(i + 1), t: m })) }, { n: 'accent', label: 'Company colour', type: 'colour', value: set.accent }]} /></>,
    invoice: () => <Form fields={[{ n: 'invoice_address', label: 'Address printed on invoices', type: 'long', value: set.invoice_address }, { n: 'invoice_phone', label: 'Phone on invoices', type: 'tel', value: set.invoice_phone }, { n: 'invoice_footer', label: 'Line at the bottom', value: set.invoice_footer }]} />,
    accounts: () => <Accounts />, people: () => <People />, books: () => <BooksTab />, activity: () => <ActivityTab />,
  };
  return <div className="grid gap-x-10 md:grid-cols-[200px_minmax(0,600px)]"><div role="tablist" aria-label="Settings" className="mb-5 flex gap-0.5 self-start max-md:overflow-x-auto max-md:[scrollbar-width:none] md:sticky md:top-[84px] md:flex-col">{TABS.filter(([k]) => k !== 'business' || inside).map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cx('min-h-[42px] rounded-[10px] px-3.5 text-left whitespace-nowrap', tab === k ? 'font-semibold max-md:bg-ink max-md:text-sheet md:bg-fill-2' : 'text-mute hover:text-ink')}>{k === 'business' ? s.businesses.find((b) => b.id === scope)?.name : t}</button>)}</div><div role="tabpanel" key={tab} className="min-w-0">{panes[tab]()}</div></div>;
}
export default function Page() { return <Suspense fallback={<Waiting />}><Settings /></Suspense>; }
