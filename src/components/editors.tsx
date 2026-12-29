'use client';
// Panels for the things behind the entries: businesses, products, staff, contacts, equipment, owners, categories.
import { useEffect, useRef, useState } from 'react';
import { Paperclip, Plus, Receipt, Trash2 } from 'lucide-react';
import { getScope, getSnap, newId, problem, save, toast, useRead, useSnap } from '@/lib/store';
import { receiptLink } from '@/lib/api';
import { isLow, sharesIn } from '@/lib/derive';
import { clock, dayName, kindName, longMonth, money, niceDay, qty, toQty } from '@/lib/format';
import type { Account, Agreement, Asset, Business, Employee, Entry, EntryDetail, Party, Product, StatementRow } from '@/lib/types';
import { cx, Meter, Money, Panel, Pill, Row, Tile, useColour, Waiting } from './ui';
import { askFirst, hide, leave, setDirty, show, stepAside, useGo } from './panels';
import { Chips, FormPanel, SaveBar } from './form';
import { base, businessOptions, lined, openEntry, planFields } from './entries';

const YESNO = [{ v: 'true', t: 'Yes' }, { v: 'false', t: 'No' }];
type Back = (() => void) | undefined;

export function editBusiness(b: Business | null) {
  const s = getSnap();
  show(<FormPanel title={b ? 'Edit business' : 'Add business'} action="business_save" done={b ? 'Business saved' : 'Business added'} label={b ? 'Save business' : 'Add business'} note={b ? undefined : 'If it already runs, add its opening balances afterwards.'}
    fields={[{ n: 'name', label: 'Business name', value: b?.name, required: true, focus: !b }, { n: 'code', label: 'Short code', value: b?.code, required: true, hint: 'Two letters work best, like AG. Invoices read AG-0001.' }, { n: 'color', label: 'Colour', type: 'colour', value: b?.color || (b?.head_office ? s.settings.accent : '#5b3a8e') }, { n: 'description', label: 'What it does', type: 'long', value: b?.description },
      ...(b?.head_office ? [] : [{ n: 'subscriptions', label: 'Do users pay it every month, like a software?', type: 'chips' as const, options: YESNO, value: String(b?.subscriptions ?? false) }]),
      ...(b ? (b.head_office ? [] : [{ n: 'active', label: 'Status', type: 'chips' as const, options: [{ v: 'true', t: 'Active' }, { v: 'false', t: 'Closed' }], value: String(b.active) }]) : [{ n: 'start_date', label: 'Start date', type: 'date' as const, value: s.today }])]}
    shape={(p) => ({ ...p, id: b?.id, color: b?.head_office && p.color === s.settings.accent ? '' : p.color })} />);
}
export function editProduct(p: Product | null, back?: Back, business?: number) {
  const s = getSnap(), scope = getScope(), f = base(s, business ?? (scope !== null && s.businesses.find((b) => b.id === scope)?.head_office ? null : scope));
  show(<FormPanel title={p ? 'Edit product' : 'New product'} action="product_save" done="Product saved" label="Save product" back={back} after={back || (p ? undefined : (r: { id: number }) => showProduct(r.id))}
    fields={[{ n: 'name', label: 'Product name', value: p?.name, required: true, focus: !p }, { ...f.business, value: p ? String(p.business_id) : f.business.value }, { n: 'sale_price', label: 'Sale price', type: 'money', value: lined(p?.sale_price || 0), half: true }, { n: 'unit', label: 'Unit', value: p?.unit || 'pcs', half: true },
      { n: 'reorder_level', label: 'Warn me when stock is', type: 'qty', value: p?.reorder_level ? String(p.reorder_level) : '', half: true }, { n: 'sku', label: 'Code (optional)', value: p?.sku, half: true }, { n: 'active', label: 'Show in sales', type: 'chips', options: YESNO, value: String(p?.active ?? true) }]}
    shape={(x) => ({ ...x, id: p?.id })} />);
}
export function adjustStock(p: Product | null, back?: Back) {
  const s = getSnap();
  if (!s.products.length) return editProduct(null);
  show(<FormPanel title="Correct the stock count" action="stock_adjust" done="Stock updated" label="Update stock" back={back} after={back} extraLabel="Add a note"
    fields={[{ n: 'product_id', label: 'Product', type: 'select', value: String((p || s.products[0]).id), options: s.products.map((g) => ({ v: String(g.id), t: g.name, note: `${qty(g.qty)} ${g.unit} now` })) }, { n: 'direction', label: 'Change', type: 'chips', options: [{ v: 'add', t: 'Add stock' }, { v: 'remove', t: 'Remove stock' }] },
      { n: 'reason', label: 'Why', type: 'chips', options: (d) => (d.direction === 'remove' ? ['Damaged or lost', 'Count correction', 'Sample or gift'] : ['Opening stock', 'Count correction']).map((v) => ({ v, t: v })), value: p ? 'Count correction' : 'Opening stock' },
      { n: 'qty', label: 'Quantity', type: 'qty', required: true, half: true }, { n: 'cost', label: 'Cost each', type: 'money', half: true, required: true, value: lined(p?.cost || 0), when: (d) => d.direction === 'add' }, { n: 'day', label: 'Date', type: 'day' }, { n: 'note', label: 'Note', type: 'long', extra: true }]}
    change={(n, v) => (n === 'direction' ? { reason: v === 'remove' ? 'Damaged or lost' : 'Count correction' } : undefined)} />);
}
function ProductPanel({ id, back }: { id: number; back?: Back }) {
  const s = useSnap(), c = useColour(), p = s.products.find((x) => x.id === id);
  if (!p) return null;
  const again = () => showProduct(id, back), preset = { business: p.business_id, product: p.id, back: again }, gain = p.sale_price - p.cost;
  const fact = (k: string, v: React.ReactNode) => <div className="flex justify-between border-b border-line py-2.5 last:border-0"><dt className="text-mute">{k}</dt><dd className="num">{v}</dd></div>;
  return (
    <Panel title={p.name} close={hide} back={back}>
      <p className="text-mute">{s.businesses.find((b) => b.id === p.business_id)?.name}{p.sku && `, ${p.sku}`}</p>
      <p className="mt-4 mb-6"><span className="figure text-5xl">{qty(p.qty)}</span> <span className="text-mute">{p.unit} in stock</span> {isLow(p) && <Pill tone="bad">Low</Pill>}{p.reorder_level > 0 && <Meter className="mt-3" part={p.qty / (p.reorder_level * 3)} color={isLow(p) ? 'var(--bad)' : c.of(p.business_id)} />}</p>
      <dl>{fact('Average cost', money(p.cost))}{fact('Sells for', money(p.sale_price))}{p.sale_price > 0 && p.cost > 0 && fact('You make on each', <strong className={gain < 0 ? 'text-bad' : 'text-good'}>{money(gain)}</strong>)}{fact('Worth at cost', money(p.value))}{p.reorder_level > 0 && fact('Warn at', `${qty(p.reorder_level)} ${p.unit}`)}</dl>
      <div className="mt-6 flex flex-wrap gap-2"><button className="btn btn-primary" onClick={() => openEntry('sale', preset)}>Sell</button><button className="btn" onClick={() => openEntry('purchase', preset)}>{p.qty > 0 ? 'Buy more' : 'Buy'}</button><button className="btn" onClick={() => adjustStock(p, again)}>Adjust</button><button className="btn" onClick={() => editProduct(p, again)}>Edit</button></div>
    </Panel>
  );
}
export const showProduct = (id: number, back?: Back) => show(<ProductPanel id={id} back={back} />);

export function editStaff(e: Employee | null, back?: Back) {
  const f = base(getSnap(), e ? null : getScope());
  show(<FormPanel title={e ? 'Edit staff member' : 'New staff member'} action="employee_save" done="Staff member saved" label="Save staff member" back={back}
    fields={[{ n: 'name', label: 'Name', value: e?.name, required: true, focus: !e }, { n: 'phone', label: 'Phone', type: 'tel', value: e?.phone, half: true }, { n: 'designation', label: 'Role', value: e?.designation, half: true }, { ...f.business, label: 'Works for', value: e ? String(e.business_id) : f.business.value }, { n: 'salary', label: 'Monthly salary', type: 'money', value: lined(e?.salary || 0), half: true }, { n: 'profit_pct', label: 'And % of the profit', type: 'qty', value: e?.profit_pct ? String(e.profit_pct) : '', half: true }, { n: 'join_date', label: 'Joined on', type: 'date', value: e?.join_date || '', },
      { n: 'active', label: 'Status', type: 'chips', options: [{ v: 'true', t: 'Working' }, { v: 'false', t: 'Left' }], value: String(e?.active ?? true) }]} shape={(p) => ({ ...p, id: e?.id })} />);
}
export function editContact(p: Party | null, back?: Back) {
  show(<FormPanel title={p ? 'Edit contact' : 'New contact'} action="party_save" done="Contact saved" label="Save contact" back={back} after={back}
    fields={[{ n: 'name', label: 'Name', value: p?.name, required: true, focus: !p }, { n: 'type', label: 'Who they are', type: 'chips', options: ['Customer', 'Supplier', 'Lender', 'Investor', 'Company'].map((v) => ({ v, t: v })), value: p?.type }, { n: 'phone', label: 'Phone', type: 'tel', value: p?.phone }, { n: 'note', label: 'Note', type: 'long', value: p?.note }]} shape={(x) => ({ ...x, id: p?.id })} />);
}
function ContactPanel({ id, back }: { id: number; back?: Back }) {
  const s = useSnap(), p = s.parties.find((x) => x.id === id)!, r = useRead<StatementRow[]>('statement', { party_id: id }), again = () => showContact(id, back);
  const due = (a: number) => s.dues.filter((d) => d.party_id === id && d.account_id === a), owesUs = due(1100), weOwe = due(2000);
  const wa = p.phone.replace(/\D/g, '').replace(/^0(?=1\d{9}$)/, '880'), total = owesUs.reduce((t, d) => t + d.amount, 0);
  return (
    <Panel title={p.name} close={hide} back={back}>
      <p className="text-mute">{[p.type, p.phone, p.note].filter(Boolean).join(', ')}</p>
      {[...owesUs, ...weOwe].map((d) => <div key={`${d.account_id}-${d.business_id}`} className="mt-4 flex items-center gap-3 rounded-2xl bg-wash px-4 py-3.5"><Tile id={d.business_id} /><span className="min-w-0 flex-1"><span className="block text-mute">{d.account_id === 1100 ? 'Owes you' : 'You owe'}</span><strong className="num text-xl">{money(d.amount)}</strong>{d.overdue > 0 && <span className="block text-sm font-medium text-bad">{money(d.overdue)} overdue</span>}</span><button className="btn bg-sheet" onClick={() => openEntry(d.account_id === 1100 ? 'receive_due' : 'pay_due', { pick: `${d.party_id}|${d.business_id}`, back: again })}>{d.account_id === 1100 ? 'Got paid' : 'Pay'}</button></div>)}
      <div className="mt-4 flex flex-wrap gap-2"><button className="btn" onClick={() => editContact(p, again)}>Edit</button>{p.phone && <a className="btn" href={`tel:${p.phone}`}>Call</a>}{wa.length > 9 && total > 0 && <a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/${wa}?text=${encodeURIComponent(`Hello ${p.name}, ${money(total)} is due to ${s.settings.company_name}. Thank you.`)}`}>Remind on WhatsApp</a>}</div>
      <h3 className="mt-7 mb-1">History</h3>
      {!r.data ? r.error || <Waiting rows={3} /> : r.data.length ? <ul>{r.data.map((x, i) => <Row key={i} title={kindName(x.kind) + (x.number ? ` ${x.number}` : '')} sub={[niceDay(x.day), x.note].filter(Boolean).join(', ')} end={<><Money v={x.amount} />{(x.debit || 0) !== (x.credit || 0) && <small className="block text-sm text-mute">{(x.debit || 0) > (x.credit || 0) ? 'added to due' : 'off the due'} {money(Math.abs((x.debit || 0) - (x.credit || 0)))}</small>}</>} />)}</ul> : <p className="text-mute">No entries with this name yet.</p>}
    </Panel>
  );
}
export const showContact = (id: number, back?: Back) => show(<ContactPanel id={id} back={back} />);

export function editAsset(a: Asset) {
  if (a.status === 'Gone') return toast('This one was already sold or thrown away', true);
  const s = getSnap(), again = () => editAsset(a);
  show(<FormPanel title={a.name} action="asset_save" done="Saved" note={<button type="button" className="btn w-full text-ink" onClick={() => show(<FormPanel title="Sold or thrown away" back={again} action="entry" done="Saved" note={a.name} extraLabel="Add a note" fields={[{ n: 'amount', label: 'Sold for', type: 'amount', hint: 'Leave empty if it was thrown away' }, { ...base(s, null).money, label: 'Received in', when: (d) => !!d.amount }, { n: 'day', label: 'Date', type: 'day' }, { n: 'note', label: 'Note', type: 'long', extra: true }]} shape={(p) => ({ ...p, kind: 'asset_sell', asset_id: a.id })} />)}>Sold or thrown away</button>}
    fields={[{ n: 'status', label: 'Condition', type: 'chips', options: ['In use', 'Idle', 'Damaged'].map((v) => ({ v, t: v })), value: a.status }, { n: 'keeper', label: 'Who keeps it', value: a.keeper }, { n: 'place', label: 'Where it is', value: a.place }]} shape={(p) => ({ ...p, id: a.id })} />);
}
export function editAccount(a: Account | null) {
  show(<FormPanel title={a ? `Edit ${a.name}` : 'Add account or category'} action="account_save" done={a ? 'Saved' : 'Added'} label={a ? 'Save' : 'Add'}
    fields={[...(a ? [] : [{ n: 'group', label: 'What', type: 'chips' as const, options: [{ v: 'expense', t: 'Expense category' }, { v: 'income', t: 'Income category' }, { v: 'money', t: 'Money account' }] }]), { n: 'name', label: 'Name', value: a?.name, required: true, focus: true }, ...(a ? [{ n: 'active', label: 'Show in forms', type: 'chips' as const, options: YESNO, value: String(a.active) }] : [])]} shape={(p) => ({ ...p, id: a?.id })} />);
}

export type OwnerRow = { key: number; id?: number; name: string; share: string };
let ownerKey = 0;
export const ownerRow = (id?: number, name = '', share = ''): OwnerRow => ({ key: ++ownerKey, id, name, share });
export function OwnerRows({ rows, change }: { rows: OwnerRow[]; change: (r: OwnerRow[]) => void }) {
  const total = Math.round(rows.reduce((t, r) => t + (Number(r.share) || 0), 0) * 1000) / 1000, edit = (k: number, n: Partial<OwnerRow>) => change(rows.map((r) => (r.key === k ? { ...r, ...n } : r)));
  return <>
    {rows.map((r) => <div key={r.key} className="mb-2.5 grid grid-cols-[1fr_92px_42px] gap-2"><input className="input" aria-label="Owner name" placeholder="Owner name" value={r.name} onChange={(e) => edit(r.key, { name: e.target.value })} /><input className="input text-right" aria-label={`Share of ${r.name || 'owner'} in percent`} placeholder="%" inputMode="decimal" value={r.share} onChange={(e) => edit(r.key, { share: e.target.value })} /><button type="button" className="btn btn-ghost btn-icon" aria-label={`Remove ${r.name || 'owner'}`} onClick={() => change(rows.filter((x) => x.key !== r.key))}><Trash2 size={18} aria-hidden /></button></div>)}
    <div className="mt-1 flex items-center justify-between"><button type="button" className="btn" onClick={() => change([...rows, ownerRow()])}><Plus size={18} aria-hidden />Add owner</button><span aria-live="polite" className={cx('font-medium', total === 100 ? 'text-good' : 'text-bad')}>Total {total}%</span></div>
  </>;
}
type ShareRow = { key: number; owner_id?: number; name: string; share: string; salary: string };
/** Who owns one business, and who of them gets a percent of the profit as salary. The head office always holds what is left. */
function SharesForm({ business }: { business: number }) {
  const s = useSnap(), b = s.businesses.find((x) => x.id === business)!, now = s.today.slice(0, 7), head = b.head_office, started = s.paid.some((x) => x.business_id === business && (x.account_id === 3400 || x.account_id === 3100));
  const [rows, setRows] = useState<ShareRow[]>(() => sharesIn(s, business, now).filter((x) => x.owner_id !== null).map((x) => ({ key: ++ownerKey, owner_id: x.owner_id!, name: s.owners.find((o) => o.id === x.owner_id)?.name || '', share: String(x.share), salary: x.salary ? String(x.salary) : '' }))), [from, setFrom] = useState(started ? now : ''), [busy, setBusy] = useState(false), [error, setError] = useState(''), request = useRef('');
  useEffect(() => { request.current = newId(); }, []);
  const num = (v: string) => { const n = toQty(v || '0'); return n === null || n > 100 ? NaN : n; }, round = (n: number) => Math.round(n * 1000) / 1000, sum = round(rows.reduce((t, r) => t + num(r.share), 0)), rest = round(100 - sum), pay = round(rows.reduce((t, r) => t + num(r.salary), 0));
  const change = (l: ShareRow[]) => { setDirty(true); setError(''); setRows(l); }, edit = (k: number, n: Partial<ShareRow>) => change(rows.map((r) => (r.key === k ? { ...r, ...n } : r)));
  const submit = async () => {
    if (rows.some((r) => !r.name.trim())) return setError('Enter the name of every owner');
    if ([sum, pay].some(Number.isNaN)) return setError('Every percent must be between 0 and 100'); if (head ? sum !== 100 : rest < 0) return setError(head ? `The shares add up to ${sum}. They must add up to 100` : `The shares are ${sum}, more than 100`); if (pay > 100) return setError('The salaries are more than 100 percent of the profit');
    setBusy(true); const aside = stepAside(); toast('Saving', false, true);
    try { await save('shares_save', { business_id: business, from, rows: [...(head ? [] : [{ head: true, share: String(rest) }]), ...rows.map((r) => ({ owner_id: r.owner_id, name: r.name.trim(), share: String(num(r.share)), salary: String(num(r.salary)) }))] }, request.current); toast('Owners saved'); aside.done(); } catch (e) { aside.failed(); toast(problem(e), true); setBusy(false); }
  };
  const small = 'text-sm text-mute', inner = 'input mt-0.5 text-right text-ink';
  return <Panel title={`Owners of ${b.name}`} close={() => leave()}><form noValidate onSubmit={(e) => { e.preventDefault(); if (!busy) submit(); }}>
    <p className="mb-4 text-mute">{head ? 'The head office gets its part of every business. These people share what it makes.' : 'Add an investor or partner of this business only. The head office holds the rest.'}</p>
    {!head && <div className="mb-2.5 flex items-center gap-3 rounded-2xl bg-wash p-3.5"><Tile id={s.businesses.find((x) => x.head_office)?.id ?? null} /><span className="min-w-0 flex-1 truncate font-medium">{s.businesses.find((x) => x.head_office)?.name}</span><span className={cx('figure text-2xl', (rest < 0 || Number.isNaN(rest)) && 'text-bad')}>{Number.isNaN(rest) ? '?' : rest}%</span></div>}
    {rows.map((r) => <div key={r.key} className="mb-2.5 rounded-2xl bg-fill p-3.5"><div className="flex gap-2"><input className="input min-w-0 flex-1" aria-label="Owner name" placeholder="Name" autoComplete="off" value={r.name} onChange={(e) => edit(r.key, { name: e.target.value })} /><button type="button" className="btn btn-ghost btn-icon" aria-label={`Remove ${r.name || 'owner'}`} onClick={() => change(rows.filter((x) => x.key !== r.key))}><Trash2 size={18} aria-hidden /></button></div>
      <div className="mt-2.5 grid grid-cols-2 gap-2.5"><label className={small}>Share of profit, %<input className={inner} aria-label={`Share of ${r.name || 'owner'} in percent`} inputMode="decimal" autoComplete="off" value={r.share} onChange={(e) => edit(r.key, { share: e.target.value })} /></label><label className={small}>Salary, % of profit<input className={inner} aria-label={`Salary of ${r.name || 'owner'} in percent`} inputMode="decimal" autoComplete="off" placeholder="0" value={r.salary} onChange={(e) => edit(r.key, { salary: e.target.value })} /></label></div></div>)}
    <div className="mt-1 mb-5 flex items-center justify-between gap-3"><button type="button" className="btn" onClick={() => change([...rows, { key: ++ownerKey, name: '', share: '', salary: '' }])}><Plus size={18} aria-hidden />{head ? 'Add owner' : 'Add owner or investor'}</button>{head && <span aria-live="polite" className={cx('font-medium', sum === 100 ? 'text-good' : 'text-bad')}>Total {Number.isNaN(sum) ? '?' : sum}%</span>}</div>
    {error && <p role="alert" className="-mt-2 mb-4 text-sm font-medium text-bad">{error}</p>}
    <p className="mb-5 text-sm text-mute">Salaries are taken first{pay > 0 && !Number.isNaN(pay) ? `, ${pay}% in all` : ''}. The shares split what is left.</p>
    <span className="mb-1.5 block leading-tight font-medium">These percentages count</span><div className="mb-5"><Chips name="from" label="These percentages count" value={from} onChange={(v) => { setDirty(true); setFrom(v); }} options={[{ v: '', t: 'From the beginning' }, { v: now, t: `From ${longMonth(now)}` }]} /></div>
    <SaveBar busy={busy}>Save owners</SaveBar></form></Panel>;
}
export const editShares = (business: number) => show(<SharesForm business={business} />);

/** The monthly plan of a loan, its terms, and whether it is still open. */
export function editAgreement(a: Agreement) {
  const s = getSnap(), who = s.parties.find((p) => p.id === a.party_id)?.name || '', loan = a.kind === 'Loan';
  show(<FormPanel title={loan ? `Loan from ${who}` : `Agreement with ${who}`} action="agreement_save" done="Saved" fields={[...(loan ? planFields(a) : []), { n: 'end_date', label: 'Ends on (optional)', type: 'date', value: a.end_date || '' }, { n: 'terms', label: 'Terms', type: 'long', value: a.terms }, { n: 'closed', label: 'Status', type: 'chips', options: [{ v: 'false', t: 'Open' }, { v: 'true', t: 'Closed' }], value: String(a.closed), hint: 'Closing it moves no money.' }]} shape={(p) => ({ ...p, id: a.id })} />);
}

/* ---------- one entry, with how it was booked ---------- */
export function voidEntry(id: number, what = 'this entry') { askFirst({ text: `Void ${what}? It stays in your records but stops counting.`, yes: 'Void it', run: async () => { try { await save('void', { txn_id: String(id) }, newId()); toast('Entry voided'); hide(); } catch (e) { toast(problem(e), true); } } }); }
function EntryPanel({ e }: { e: Entry }) {
  const s = useSnap(), go = useGo(), r = useRead<EntryDetail>('record', { id: e.id }), name = (id: number) => s.businesses.find((b) => b.id === id)?.name || '', acc = (id: number) => s.accounts.find((a) => a.id === id)?.name || '';
  const receipt = async () => { const w = window.open('', '_blank'); try { const url = await receiptLink(e.receipt!); if (w) w.location.href = url; else window.location.href = url; } catch (x) { w?.close(); toast(problem(x), true); } };
  return (
    <Panel title={kindName(e.kind)} close={hide}>
      <p className={cx('figure mt-1 mb-2.5 text-5xl', e.void && 'line-through opacity-60')}>{money(e.amount)}</p>
      <p className="text-mute">{dayName(e.day, s.today)}, {e.businesses.map(name).join(' and ')}</p>
      {e.void && <p className="mt-3"><Pill tone="bad">Void, does not count</Pill></p>}
      {e.parts.length > 0 && <p className="mt-4">{e.parts.join(', ')}</p>}{e.note && <p className="mt-2 whitespace-pre-line">{e.note}</p>}
      <div className="mt-4 flex flex-wrap gap-2">{e.receipt && <button className="btn" onClick={receipt}><Paperclip size={18} aria-hidden />Open receipt</button>}{r.data?.invoice_id && <button className="btn" onClick={() => go(`/invoice?id=${r.data!.invoice_id}`)}><Receipt size={18} aria-hidden />Open invoice</button>}</div>
      {r.data && r.data.items.length > 0 && <ul className="mt-6">{r.data.items.map((x, i) => <Row key={i} title={x.name} sub={`${qty(x.qty)} ${x.unit}, ${money(Math.round(x.value / x.qty))} each${e.kind === 'sale' ? ' at cost' : ''}`} end={<span className="num font-semibold">{money(x.value)}</span>} />)}</ul>}
      {r.data && r.data.plans.length > 0 && <ul className="mt-6">{r.data.plans.map((x, i) => <Row key={i} title={`${x.plan || 'Subscription'}, ${longMonth(x.month)}`} sub={`${qty(x.users)} ${x.users === 1 ? 'user' : 'users'} at ${money(x.price)}`} end={<span className="num font-semibold">{money(x.amount)}</span>} />)}</ul>}
      <h3 className="mt-7 mb-1">How it was booked</h3>
      {!r.data ? r.error || <Waiting rows={2} /> : <>
        <table className="w-full"><thead><tr className="border-b border-line text-left text-[15px] text-mute"><th className="pb-2 font-medium">Account</th><th className="pb-2 text-right font-medium">Debit</th><th className="pb-2 text-right font-medium">Credit</th></tr></thead><tbody>{r.data.lines.map((l, i) => <tr key={i} className="border-b border-line last:border-0"><td className="py-2.5 pr-3">{acc(l.account_id)}<small className="block text-sm text-mute">{name(l.business_id)}</small></td><td className="num py-2.5 text-right">{l.debit ? money(l.debit) : ''}</td><td className="num py-2.5 pl-3 text-right">{l.credit ? money(l.credit) : ''}</td></tr>)}</tbody></table>
        <p className="mt-4 text-sm text-faint">Added by {r.data.created_by}, {clock(r.data.created_at)}{r.data.voided_at && <><br />Voided by {r.data.voided_by}, {clock(r.data.voided_at)}</>}</p></>}
      {!e.void && <button className="btn btn-bad mt-4 -ml-4" onClick={() => voidEntry(e.id)}><Trash2 size={18} aria-hidden />Void this entry</button>}
    </Panel>
  );
}
export const showEntry = (e: Entry) => show(<EntryPanel e={e} />);
export { businessOptions };
