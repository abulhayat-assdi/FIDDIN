'use client';
// Forms with several items: a sale, a stock purchase, and goods coming back.
import { useEffect, useRef, useState } from 'react';
import { PackagePlus, Plus, Trash2 } from 'lucide-react';
import { getSnap, newId, problem, save, toast, useSnap, useStore, warm } from '@/lib/store';
import { money, qty as showQty, times, toPaisa, toQty } from '@/lib/format';
import type { Invoice, Payload } from '@/lib/types';
import { cx, Empty, Panel, Roll } from './ui';
import { hide, leave, setDirty, show, useGo } from './panels';
import { collect, FieldBox, focusError, MoneyInput, SaveBar, starting, type Field, type Values } from './form';
import { base, businessOptions, lined, type Preset } from './entries';
import { editProduct } from './editors';

type Item = { key: number; product: string; text: string; qty: string; price: string };
let keys = 0;

export function ItemsForm({ kind, preset }: { kind: 'sale' | 'purchase'; preset: Preset }) {
  const s = useSnap(), scope = useStore((x) => x.scope), go = useGo(), sale = kind === 'sale';
  const [fields] = useState<Record<string, Field>>(() => {
    const f = base(s, scope), list = businessOptions(s).filter((o) => !s.businesses.find((b) => b.id === o.business)?.head_office || s.products.some((p) => p.business_id === o.business));
    const options = list.length ? list : businessOptions(s), one = preset.business ?? scope ?? (options.length === 1 ? options[0].business : null);
    return {
      business: { ...f.business, options, value: one && options.some((o) => o.business === one) ? String(one) : '' }, party: { n: 'party_name', label: sale ? 'Customer' : 'Supplier', type: 'party' },
      discount: { n: 'discount', label: 'Discount', type: 'money', half: true }, delivery: { n: 'delivery', label: 'Delivery charge', type: 'money', half: true }, extra: { n: 'extra_cost', label: 'Transport or other cost on this stock', type: 'money' },
      paid: { n: 'paid', label: 'Paid now', type: 'amount' }, money: { ...f.money, label: sale ? 'Received in' : 'Paid from' }, due: { n: 'due_date', label: 'The rest is due on', type: 'date' }, day: f.day, note: { ...f.note, extra: false, label: 'Note (optional)' },
    };
  });
  const [d, setD] = useState<Values>(() => starting(Object.values(fields), s.today)), [errors, setErrors] = useState<Values>({}), [busy, setBusy] = useState(false), [touched, setTouched] = useState(false);
  const goods = s.products.filter((p) => String(p.business_id) === d.business_id && p.active);
  const blank = (business: string, product?: number): Item => {
    const list = getSnap().products.filter((p) => String(p.business_id) === business && p.active), p = list.find((x) => x.id === product) || list[0];
    return { key: ++keys, product: p ? String(p.id) : '', text: '', qty: '1', price: p ? lined(sale ? p.sale_price : p.cost) : '' };
  };
  const [items, setItems] = useState<Item[]>(() => (d.business_id ? [blank(d.business_id, preset.product)] : []));
  const request = useRef(''), form = useRef<HTMLFormElement>(null);
  useEffect(() => { request.current = newId(); }, []);
  const set = (n: string, v: string) => {
    setDirty(true); setErrors((e) => ({ ...e, [n]: '' })); if (n === 'paid') setTouched(true);
    setD((o) => ({ ...o, [n]: v })); if (n === 'business_id') setItems([blank(v)]);
  };
  const edit = (key: number, next: Partial<Item>) => { setDirty(true); setErrors((e) => ({ ...e, items: '' })); setItems((l) => l.map((i) => (i.key === key ? { ...i, ...next } : i))); };
  const amounts = items.map((i) => { const q = toQty(i.qty), p = toPaisa(i.price); return q && p ? times(p, q) : 0; }), n = (k: string) => toPaisa(d[k]) || 0;
  const total = Math.max(0, amounts.reduce((a, b) => a + b, 0) + (sale ? n('delivery') - n('discount') : n('extra_cost')));
  // A sale is usually paid in full, so that is where the form starts until someone types an amount.
  const paid = touched ? n('paid') : total, owes = Math.max(0, total - paid);
  const taken = new Map<string, number>(); for (const i of items) if (i.product) taken.set(i.product, (taken.get(i.product) || 0) + (toQty(i.qty) || 0));

  const submit = async () => {
    if (busy) return;
    const list = [fields.business, { ...fields.party, required: owes > 0, need: `Not fully paid, so enter the ${sale ? 'customer' : 'supplier'}` }, ...(sale ? [fields.discount, fields.delivery] : [fields.extra]), fields.day, fields.note];
    const { p, errors: bad } = collect(list, d);
    if (!items.length) bad.items = 'Add at least one item';
    for (const i of items) {
      if (!toQty(i.qty)) bad.items = 'Every item needs a quantity'; else if (toPaisa(i.price) === null || (!sale && !toPaisa(i.price))) bad.items = `Every item needs a ${sale ? 'price' : 'cost'}`; else if (!i.product && (!sale || !i.text.trim())) bad.items = 'Say what each item is';
    }
    if (paid > total) bad.paid = `That is more than the total, ${money(total)}`;
    setErrors(bad); if (Object.keys(bad).length) return focusError(form.current, bad);
    const body: Payload = { ...p, paid, money: d.money, due_date: owes ? d.due_date : '', items: items.map((i) => ({ product_id: i.product || null, description: i.product ? '' : i.text, qty: String(toQty(i.qty)), [sale ? 'price' : 'cost']: toPaisa(i.price) })) };
    setBusy(true);
    try {
      const r = await save<{ invoice_id?: number }>(kind, body, request.current);
      setDirty(false); toast(sale ? 'Sale saved' : 'Stock added');
      if (r.invoice_id) { warm('invoice', { id: r.invoice_id }); go(`/invoice?id=${r.invoice_id}`); } else hide();
    } catch (e) { toast(problem(e), true); setBusy(false); }
  };
  const box = (f: Field) => <FieldBox f={f} d={d} set={set} error={errors[f.n]} />;
  return (
    <Panel wide title={sale ? 'New sale' : 'Buy stock'} close={() => leave()} back={preset.back && (() => leave(preset.back!))}>
      <form ref={form} noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {box(fields.business)}
        {d.business_id && <>
          <fieldset className="mb-5" data-field="items"><legend className="mb-1.5 font-medium">Items</legend>
            {!sale && !goods.length ? <Empty icon={PackagePlus} action={<button type="button" className="btn btn-primary" onClick={() => leave(() => editProduct(null, () => show(<ItemsForm kind={kind} preset={{ ...preset, business: Number(d.business_id) }} />), Number(d.business_id)))}>Add product</button>}>This business has no product yet.</Empty> : items.map((i, at) => {
              const p = goods.find((g) => String(g.id) === i.product), short = sale && p && !s.settings.allow_negative_stock && (taken.get(i.product) || 0) > p.qty;
              return (
                <div key={i.key} className="mb-2.5 rounded-2xl bg-fill p-3.5">
                  <select aria-label={`Item ${at + 1}`} className="input border-line!" value={i.product} onChange={(e) => { const g = goods.find((x) => String(x.id) === e.target.value); edit(i.key, { product: e.target.value, price: g ? lined(sale ? g.sale_price : g.cost) : '' }); }}>
                    {goods.map((g) => <option key={g.id} value={g.id}>{g.name} ({showQty(g.qty)} {g.unit} in stock)</option>)}{sale && <option value="">Other item or service</option>}
                  </select>
                  {!i.product && <input aria-label="What is it" placeholder="What is it" className="input mt-2 border-line!" value={i.text} onChange={(e) => edit(i.key, { text: e.target.value })} />}
                  <div className="mt-2.5 grid grid-cols-[84px_1fr_auto] items-end gap-2.5 xs:grid-cols-[92px_1fr_110px_42px]">
                    <label className="text-sm text-mute">Quantity<input inputMode="decimal" className="input mt-0.5 border-line! text-ink" value={i.qty} onChange={(e) => edit(i.key, { qty: e.target.value })} onFocus={(e) => e.target.select()} /></label>
                    <label className="text-sm text-mute">{sale ? 'Price each' : 'Cost each'}<span className="mt-0.5 block text-ink"><MoneyInput value={i.price} onChange={(v) => edit(i.key, { price: v })} /></span></label>
                    <span className="num grid min-h-[46px] items-center text-right font-semibold max-xs:order-3 max-xs:col-span-3 max-xs:min-h-0">{money(amounts[at])}</span>
                    <button type="button" className="btn btn-ghost btn-icon" aria-label={`Remove item ${at + 1}`} onClick={() => { setDirty(true); setItems((l) => l.filter((x) => x.key !== i.key)); }}><Trash2 size={18} aria-hidden /></button>
                  </div>
                  {short && <p className="mt-2 text-sm font-medium text-bad">Only {showQty(p.qty)} {p.unit} in stock.</p>}
                  {sale && p && p.cost > 0 && (toPaisa(i.price) || 0) > 0 && (toPaisa(i.price) || 0) < p.cost && <p className="mt-2 text-sm font-medium text-warn">Below its cost of {money(p.cost)}.</p>}
                </div>
              );
            })}
            {(sale || goods.length > 0) && <button type="button" className="btn w-full" onClick={() => { setDirty(true); setItems((l) => [...l, blank(d.business_id)]); }}><Plus size={18} aria-hidden />Add another item</button>}
            {errors.items && <p role="alert" className="mt-1.5 text-sm font-medium text-bad">{errors.items}</p>}
          </fieldset>
          <div className="grid grid-cols-2 gap-x-3.5">{sale ? <>{box(fields.discount)}{box(fields.delivery)}</> : box(fields.extra)}</div>
          <div className="mb-5 flex items-center justify-between rounded-2xl bg-wash px-5 py-4"><span>Total</span><Roll v={total} className="text-[32px]" /></div>
          <div className="mb-5" data-field="paid"><span className="mb-1.5 block font-medium">Paid now</span>
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={!owes} className={cx('btn', !owes && 'bg-ink! text-sheet')} onClick={() => { setTouched(false); setErrors((e) => ({ ...e, paid: '' })); }}>All of it</button>
              <button type="button" aria-pressed={touched && !paid} className={cx('btn', touched && !paid && total > 0 && 'bg-ink! text-sheet')} onClick={() => set('paid', '')}>Nothing yet</button>
              <span className="min-w-[130px] flex-1"><MoneyInput label="Paid now" value={touched ? d.paid : ''} invalid={!!errors.paid} onChange={(v) => set('paid', v)} /></span>
            </div>
            {errors.paid ? <p role="alert" className="mt-1.5 text-sm font-medium text-bad">{errors.paid}</p> : owes > 0 && <p className="mt-1.5 text-sm text-warn"><span className="num">{money(owes)}</span> will stay due</p>}
          </div>
          {paid > 0 && box(fields.money)}
          {box({ ...fields.party, label: owes ? fields.party.label : `${fields.party.label} (optional)` })}
          {owes > 0 && box(fields.due)}
          {box(fields.day)}{box(fields.note)}
        </>}
        <SaveBar busy={busy}>{sale ? 'Save sale' : 'Save purchase'}{total > 0 && <span className="num">{money(total)}</span>}</SaveBar>
      </form>
    </Panel>
  );
}

export function ReturnForm({ v }: { v: Invoice }) {
  const s = useSnap(), [f] = useState(() => base(s, v.business_id)), rows = v.lines.filter((l) => l.qty > l.returned);
  const [d, setD] = useState<Values>(() => starting([f.money, f.day, f.note], s.today)), [back, setBack] = useState<Record<number, string>>({}), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const request = useRef(''); useEffect(() => { request.current = newId(); }, []);
  const set = (n: string, x: string) => { setDirty(true); setD((o) => ({ ...o, [n]: x })); };
  const net = (l: Invoice['lines'][0]) => l.amount - (v.subtotal ? Math.round((v.discount * l.amount) / v.subtotal) : 0);
  const worth = rows.reduce((t, l) => t + Math.round((net(l) * (toQty(back[l.line_no] || '') || 0)) / l.qty), 0);
  const owed = s.dues.find((x) => x.account_id === 1100 && x.party_id === v.party_id && x.business_id === v.business_id)?.amount || 0, refund = Math.max(0, worth - owed);
  const submit = async () => {
    const items = rows.filter((l) => back[l.line_no]).map((l) => ({ line_no: l.line_no, qty: back[l.line_no], left: l.qty - l.returned }));
    if (!items.length) return setError('Enter how many came back');
    if (items.some((i) => !toQty(i.qty) || toQty(i.qty)! > i.left)) return setError('More came back than was sold');
    if (busy) return; setBusy(true);
    try {
      const r = await save<{ refund: number; off_due: number }>('sale_return', { invoice_id: v.id, day: d.day, note: d.note, money: d.money, items: items.map((i) => ({ line_no: i.line_no, qty: String(toQty(i.qty)) })) }, request.current);
      setDirty(false); toast(r.refund ? `Return saved, ${money(r.refund)} paid back` : 'Return saved'); hide();
    } catch (e) { toast(problem(e), true); setBusy(false); }
  };
  return (
    <Panel title={`Goods returned, ${v.number}`} close={() => leave()}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <p className="mb-4 text-mute">The goods go back into stock. What the customer still owes shrinks first, and only the rest is paid back.</p>
        {rows.map((l) => <div key={l.line_no} className="flex items-center gap-3 border-b border-line py-3"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{l.description}</span><small className="text-sm text-mute">{showQty(l.qty - l.returned)} sold at {money(l.price)}</small></span>
          <button type="button" className="btn btn-sm" onClick={() => { setDirty(true); setBack((b) => ({ ...b, [l.line_no]: String(l.qty - l.returned) })); }}>All</button>
          <input aria-label={`How many of ${l.description} came back`} inputMode="decimal" placeholder="0" className="input w-20 text-right" value={back[l.line_no] || ''} onChange={(e) => { setDirty(true); setError(''); setBack((b) => ({ ...b, [l.line_no]: e.target.value })); }} /></div>)}
        {error && <p role="alert" className="mt-2 text-sm font-medium text-bad">{error}</p>}
        <dl className="my-5 grid grid-cols-[1fr_auto] gap-y-1.5 rounded-2xl bg-wash px-5 py-4"><dt>Worth</dt><dd className="num text-right font-semibold">{money(worth)}</dd><dt className="text-mute">Off what they owe</dt><dd className="num text-right">{money(worth - refund)}</dd><dt className="text-mute">Paid back</dt><dd className="num text-right">{money(refund)}</dd></dl>
        {refund > 0 && <FieldBox f={{ ...f.money, label: 'Paid back from' }} d={d} set={set} />}
        <FieldBox f={f.day} d={d} set={set} /><FieldBox f={{ ...f.note, label: 'Note (optional)' }} d={d} set={set} />
        <SaveBar busy={busy}>Save return</SaveBar>
      </form>
    </Panel>
  );
}
