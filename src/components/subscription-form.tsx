'use client';
// Monthly subscription income: how many users paid, and how much each.
import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { getSnap, newId, problem, save, toast, useScope } from '@/lib/store';
import { longMonth, money, qty as showQty, times, toPaisa, toQty } from '@/lib/format';
import { uploadReceipt, type Receipt } from '@/lib/api';
import type { Snapshot } from '@/lib/types';
import { Panel, Roll } from './ui';
import { leave, setDirty, stepAside } from './panels';
import { collect, FieldBox, focusError, MoneyInput, SaveBar, starting, type Field, type Values } from './form';
import { ReceiptBox } from './receipt';
import { base, businessOptions, lined, switchFor, type Preset } from './entries';

type Plan = { key: number; plan: string; users: string; price: string; was: number };
let keys = 0;
const blank = (): Plan => ({ key: ++keys, plan: '', users: '', price: '', was: 0 });
/** The plans of the last month that was entered, with their price, so only the number of users is left to type. */
function lastPlans(s: Snapshot, business: string): Plan[] {
  const rows = s.subscriptions.filter((x) => String(x.business_id) === business), month = rows[0]?.month;
  const plans = rows.filter((x) => x.month === month).map((x) => ({ ...blank(), plan: x.plan, was: x.users, price: x.amount % x.users ? '' : lined(x.amount / x.users) }));
  return plans.length ? plans : [blank()];
}
export function SubscriptionForm({ preset }: { preset: Preset }) {
  const s = getSnap(), scope = useScope();
  const [fields] = useState<Record<string, Field>>(() => {
    const f = base(s, scope), has = (o: { business?: number }) => !!s.businesses.find((b) => b.id === o.business)?.subscriptions, all = businessOptions(s).filter((o) => !s.businesses.find((b) => b.id === o.business)?.head_office), options = all.some(has) ? all.filter(has) : all;
    const one = [preset.business, scope, options.length === 1 ? options[0].business : null].find((x) => x && options.some((o) => o.business === x));
    return { business: { ...f.business, options, value: one ? String(one) : '' }, month: { n: 'month', label: 'For which month', type: 'month', value: s.today.slice(0, 7), required: true, need: 'Choose the month' }, money: { ...f.money, label: 'Received in' }, day: { ...f.day, label: 'Received on' }, note: { ...f.note, extra: false, label: 'Note (optional)' } };
  });
  const [d, setD] = useState<Values>(() => starting(Object.values(fields), s.today)), [plans, setPlans] = useState<Plan[]>(() => lastPlans(s, d.business_id)), [errors, setErrors] = useState<Values>({}), [busy, setBusy] = useState(false), [receipt, setReceipt] = useState<Receipt | null>(null);
  const request = useRef(''), form = useRef<HTMLFormElement>(null), sent = useRef<string | null>(null);
  useEffect(() => { request.current = newId(); }, []);
  const set = (n: string, v: string) => { setDirty(true); setErrors((e) => ({ ...e, [n]: '' })); setD((o) => ({ ...o, [n]: v })); if (n === 'business_id') setPlans(lastPlans(s, v)); };
  const edit = (key: number, next: Partial<Plan>) => { setDirty(true); setErrors((e) => ({ ...e, items: '' })); setPlans((l) => l.map((p) => (p.key === key ? { ...p, ...next } : p))); };
  const whole = (v: string) => { const n = v.trim() ? toQty(v) : 0; return n === null || !Number.isInteger(n) ? null : n; };
  // A plan nobody paid for this month is left out, so an old plan does not have to be removed by hand.
  const used = plans.filter((p) => p.users.trim() && whole(p.users) !== 0), rows = used.map((p) => ({ users: whole(p.users), price: toPaisa(p.price) }));
  const users = rows.reduce((t, r) => t + (r.users || 0), 0), total = rows.reduce((t, r) => t + times(r.price || 0, r.users || 0), 0);
  const already = s.subscriptions.filter((x) => String(x.business_id) === d.business_id && x.month === d.month), had = already.reduce((t, x) => t + x.users, 0);
  const submit = async () => {
    if (busy) return;
    const { p, errors: bad } = collect(Object.values(fields), d);
    if (rows.some((r) => r.users === null)) bad.items = 'The number of users must be a whole number'; else if (!rows.length) bad.items = 'Enter how many users paid'; else if (rows.some((r) => !r.price)) bad.items = 'Enter how much each user pays';
    setErrors(bad); if (Object.keys(bad).length) return focusError(form.current, bad);
    setBusy(true);
    const aside = stepAside(); toast(receipt ? 'Saving with the receipt' : 'Saving', false, true);
    try {
      if (receipt) p.receipt = sent.current ??= await uploadReceipt(receipt);
      await save('subscription', { ...p, items: used.map((x) => ({ plan: x.plan.trim(), users: String(whole(x.users)), price: toPaisa(x.price) })) }, request.current);
      toast('Subscription income: saved'); aside.done();
    } catch (e) { aside.failed(); toast(problem(e), true); setBusy(false); }
  };
  const box = (f: Field) => <FieldBox f={f} d={d} set={set} error={errors[f.n]} />, small = 'text-sm text-mute', inner = 'input mt-0.5 text-ink';
  return (
    <Panel wide title="Subscription income" close={() => leave()} back={preset.back && (() => leave(preset.back!))}>
      <form ref={form} noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {!preset.back && switchFor('subscription')}
        {box(fields.business)}
        {box({ ...fields.month, hint: had > 0 && `${longMonth(d.month)} already has ${showQty(had)} users, ${money(already.reduce((t, x) => t + x.amount, 0))}. This is added to it.` })}
        <fieldset className="mb-5" data-field="items"><legend className="mb-1.5 font-medium">Users who paid</legend>
          {plans.map((p, at) => { const n = whole(p.users) || 0, each = toPaisa(p.price) || 0; return (
            <div key={p.key} className="mb-2.5 rounded-2xl bg-fill p-3.5">
              <div className="grid grid-cols-2 gap-2.5">
                <label className={small}>How many users<input inputMode="numeric" autoComplete="off" className={inner} placeholder={p.was ? `${p.was} last time` : ''} value={p.users} onChange={(e) => edit(p.key, { users: e.target.value })} /></label>
                <label className={small}>Each user pays<span className="mt-0.5 block text-ink"><MoneyInput value={p.price} onChange={(v) => edit(p.key, { price: v })} /></span></label>
              </div>
              <div className="mt-2.5 flex items-end gap-2"><label className={`${small} min-w-0 flex-1`}>Plan name (optional)<input className={inner} autoComplete="off" value={p.plan} onChange={(e) => edit(p.key, { plan: e.target.value })} /></label>{plans.length > 1 && <button type="button" className="btn btn-ghost btn-icon" aria-label={`Remove plan ${at + 1}`} onClick={() => { setDirty(true); setPlans((l) => l.filter((x) => x.key !== p.key)); }}><Trash2 size={18} aria-hidden /></button>}</div>
              {n > 0 && each > 0 && <p className="mt-2.5 flex items-baseline justify-between gap-3"><span className="num text-sm text-mute">{showQty(n)} {n === 1 ? 'user' : 'users'} at {money(each)}</span><strong className="num font-semibold">{money(times(each, n))}</strong></p>}
            </div>); })}
          <button type="button" className="btn w-full" onClick={() => { setDirty(true); setPlans((l) => [...l, blank()]); }}><Plus size={18} aria-hidden />Add another plan or price</button>
          {errors.items && <p role="alert" className="mt-1.5 text-sm font-medium text-bad">{errors.items}</p>}
        </fieldset>
        <div className="mb-5 flex items-center justify-between rounded-2xl bg-wash px-5 py-4"><span>Total{users > 0 && <small className="block text-sm text-mute">{showQty(users)} {users === 1 ? 'user' : 'users'}</small>}</span><Roll v={total} className="text-[32px]" /></div>
        {box(fields.money)}{box(fields.day)}
        <div className="mb-5"><span className="mb-1.5 block leading-tight font-medium">Receipt photo (optional)</span><ReceiptBox value={receipt} onChange={(r) => { sent.current = null; setReceipt(r); setDirty(true); }} /></div>
        {box(fields.note)}
        <SaveBar busy={busy}>Save{total > 0 && <span className="num">{money(total)}</span>}</SaveBar>
      </form>
    </Panel>
  );
}
