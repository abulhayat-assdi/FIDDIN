'use client';
// Every kind of money entry, described as fields.
import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight, Banknote, HandCoins, Landmark, Laptop, PackagePlus, Repeat, Send, ShoppingCart, Users, Wallet, type LucideIcon } from 'lucide-react';
import { getSnap, useScope } from '@/lib/store';
import { balanceOf, headOffice, loansIn, sharesIn } from '@/lib/derive';
import { money, plain, toPaisa, group } from '@/lib/format';
import type { Snapshot } from '@/lib/types';
import { Empty, Panel, Seg } from './ui';
import { hide, leave, show } from './panels';
import { FormPanel, type Field, type Option, type Values } from './form';
import { ItemsForm } from './items';
import { SubscriptionForm } from './subscription-form';
import { editStaff } from './editors';

export type Preset = { back?: () => void; pick?: string; owner?: number; staff?: number; what?: string; business?: number; product?: number; to?: number; amount?: number; month?: string };
export const lined = (v: number) => { const [w, r] = plain(v).split('.'); return w ? group(w) + (r ? '.' + r : '') : ''; };
export const businessOptions = (s: Snapshot): Option[] => s.businesses.filter((b) => b.active).map((b) => ({ v: String(b.id), t: b.name, business: b.id }));
/** The account used last, so the usual one is already chosen. */
const lastUsed = (s: Snapshot) => { try { const v = localStorage.getItem('account') || ''; return s.accounts.some((a) => String(a.id) === v && a.kind === 'money' && a.active) ? v : undefined; } catch { return undefined; } };
export const remember = (p: Record<string, unknown>) => { const v = [p.money, p.paid_by, p.from].find((x) => typeof x === 'string' && /^\d+$/.test(x)); try { if (v) localStorage.setItem('account', String(v)); } catch {} };
/** The account of a business with the most money in it. */
const fullest = (s: Snapshot, business: number | null) => { const l = s.accounts.filter((a) => a.kind === 'money' && a.active).map((a) => [balanceOf(s, business, a.id), a.id]).sort((a, b) => b[0] - a[0]); return l[0]?.[0] > 0 ? String(l[0][1]) : lastUsed(s); };
const moneyOptions = (s: Snapshot): Option[] => s.accounts.filter((a) => a.kind === 'money' && a.active).map((a) => ({ v: String(a.id), t: a.name }));
/** Categories, the ones this business really uses first. */
const categories = (s: Snapshot, type: string, scope: number | null = null): Option[] => {
  const used = new Map<number, number>(); for (const [, b, a, n] of s.months) if (scope === null || b === scope) used.set(a, (used.get(a) || 0) + Math.abs(n));
  return s.accounts.filter((a) => a.kind === 'category' && a.active && a.type === type).sort((a, b) => (used.get(b.id) || 0) - (used.get(a.id) || 0) || a.id - b.id).map((a) => ({ v: String(a.id), t: a.name }));
};
const nameOf = (s: Snapshot, id: number) => s.parties.find((p) => p.id === id)?.name || '';
const businessOf = (s: Snapshot, id: number) => s.businesses.find((b) => b.id === id)?.name || '';
const CHANNELS = ['Facebook', 'Instagram', 'TikTok', 'YouTube', 'Google', 'Influencer', 'Offline', 'Other'];

/** Says so when a payment is more than the account holds, without stopping it. */
function afterwards(d: Values, account: string, business: string): string | undefined {
  const s = getSnap(), a = Number(d[account]), b = Number(d[business]), amt = toPaisa(d.amount || '') || 0;
  if (!a || !b || !amt || !s.accounts.some((x) => x.id === a && x.kind === 'money')) return;
  const have = balanceOf(s, b, a);
  return have < amt ? `${s.accounts.find((x) => x.id === a)!.name} of ${businessOf(s, b)} holds only ${money(have)} in the books.` : undefined;
}

type Kind = { title: string; icon: LucideIcon; group: string; extraLabel?: string; build: (s: Snapshot, p: Preset, scope: number | null) => Field[]; pick?: 'dues' | 'positions'; account?: number; none?: string };
export function base(s: Snapshot, scope: number | null) {
  // Inside one business its forms stay with that business. The head office can enter for any of them.
  const inside = scope !== null && scope !== headOffice(s), options = businessOptions(s).filter((o) => !inside || o.business === scope), business = scope ?? (options.length === 1 ? Number(options[0].v) : null);
  return {
    amount: { n: 'amount', label: 'Amount', type: 'amount', required: true, focus: true } as Field,
    day: { n: 'day', label: 'Date', type: 'day', required: true } as Field,
    business: { n: 'business_id', label: 'Business', type: 'chips', options, value: business ? String(business) : '', required: true, need: 'Choose the business' } as Field,
    money: { n: 'money', label: 'Account', type: 'chips', options: moneyOptions(s), value: lastUsed(s) } as Field,
    note: { n: 'note', label: 'Note', type: 'long', extra: true } as Field,
    receipt: { n: 'receipt', label: 'Receipt photo (optional)', type: 'file' } as Field,
  };
}
function paidBy(s: Snapshot, more: Option[] = []): Field {
  return { n: 'paid_by', label: 'Paid by', type: 'chips', value: lastUsed(s), options: (d) => [...moneyOptions(s), { v: 'credit', t: 'Pay later' }, ...ownersFor(s, Number(d.business_id)).map((o) => ({ v: `owner:${o.id}`, t: `${o.name} paid` })), ...more], hint: (d) => afterwards(d, 'paid_by', 'business_id') };
}
const later = (d: Values) => d.paid_by === 'credit';
const pickField = (label: string, options: Option[], value?: string): Field => ({ n: 'pick', label, type: options.length > 4 ? 'select' : 'chips', options, value: value || options[0]?.v, required: true });
const standing = (s: Snapshot, account: number, scope: number | null): (Option & { amount: number })[] =>
  (account === 1100 || account === 2000 ? s.dues : s.positions).filter((d) => d.account_id === account && (scope === null || d.business_id === scope)).map((d) => ({ v: `${d.party_id}|${d.business_id}`, t: nameOf(s, d.party_id), note: money(d.amount), business: d.business_id, amount: d.amount }));
const staffOptions = (s: Snapshot, scope: number | null): Option[] => s.employees.filter((e) => e.active && (scope === null || e.business_id === scope)).map((e) => ({ v: String(e.id), t: e.name, note: e.advance ? `${money(e.advance)} advance` : undefined, business: e.business_id }));

/** Fills in everything that is still open. */
const allOfIt = (s: Snapshot, account: number, target: string): Field['hint'] => function AllOfIt(d, set) {
  const v = standing(s, account, null).find((o) => o.v === d.pick)?.amount || 0;
  return v && toPaisa(d[target] || '') !== v ? <button type="button" className="btn btn-sm mt-1.5 text-ink" onClick={() => set(target, lined(v))}>All of it, <span className="num">{money(v)}</span></button> : null;
};

export const KINDS: Record<string, Kind> = {
  sale: { title: 'New sale', icon: ShoppingCart, group: 'Every day', build: () => [] },
  subscription: { title: 'Subscription income', icon: Repeat, group: 'Every day', build: () => [] },
  expense: { title: 'Expense', icon: ArrowUpRight, group: 'Every day', build: (s, _, scope) => { const f = base(s, scope); return [f.amount, { n: 'category', label: 'What for', type: 'chips', options: categories(s, 'Expense', scope), fold: 9, required: true, need: 'Choose what it was for' },
    { n: 'channel', label: 'Marketing channel', type: 'chips', options: [...CHANNELS.map((c) => ({ v: c, t: c })), { v: '', t: 'Not sure' }], value: '', when: (d) => d.category === '5100' }, f.business, paidBy(s),
    { n: 'party_name', label: 'Paid to', type: 'party', required: later, need: 'Enter who you will pay' }, { n: 'due_date', label: 'Pay by', type: 'date', when: later }, f.day, f.note, f.receipt]; } },
  income: { title: 'Income', icon: ArrowDownLeft, group: 'Every day', build: (s, _, scope) => { const f = base(s, scope); return [f.amount, { n: 'category', label: 'Kind of income', type: 'chips', options: categories(s, 'Income', scope), required: true, need: 'Choose the kind of income' }, f.business, f.money, { n: 'party_name', label: 'Received from (optional)', type: 'party' }, f.day, f.note, f.receipt]; } },
  purchase: { title: 'Buy products', icon: PackagePlus, group: 'Every day', build: () => [] },
  receive_due: { title: 'Customer paid a due', icon: HandCoins, group: 'Dues and owners', pick: 'dues', account: 1100, none: 'No customer owes you money right now.', build: (s, p, scope) => { const f = base(s, scope); return [pickField('Who paid', standing(s, 1100, scope), p.pick), { ...f.amount, hint: allOfIt(s, 1100, 'amount') }, f.money, f.day, f.note]; } },
  pay_due: { title: 'Pay a supplier', icon: Banknote, group: 'Dues and owners', pick: 'dues', account: 2000, none: 'You have no supplier dues right now.', build: (s, p, scope) => { const f = base(s, scope); return [pickField('Whom you paid', standing(s, 2000, scope), p.pick), { ...f.amount, hint: allOfIt(s, 2000, 'amount') }, f.money, f.day, f.note, f.receipt]; } },
  owner_add: { title: 'Owner added money', icon: ArrowDownLeft, group: 'Dues and owners', build: (s, p, scope) => { const f = base(s, scope); return [f.amount, ownerField(s, p.owner), f.business, f.money, f.day, f.note]; } },
  owner_take: { title: 'Owner took money', icon: ArrowUpRight, group: 'Dues and owners', build: (s, p, scope) => { const f = base(s, scope); return [f.amount, ownerField(s, p.owner), f.business, { ...f.money, hint: (d) => afterwards(d, 'money', 'business_id') }, f.day, f.note]; } },
  transfer: { title: 'Move between accounts', icon: ArrowLeftRight, group: 'Move money', build: (s, _, scope) => { const f = base(s, scope), m = moneyOptions(s); return [f.amount, f.business, { n: 'from', label: 'From', type: 'chips', options: m, hint: (d) => afterwards(d, 'from', 'business_id') }, { n: 'to', label: 'To', type: 'chips', options: m, value: (m[1] || m[0])?.v }, { n: 'fee', label: 'Charge, like a cash-out fee (optional)', type: 'money' }, f.day, f.note]; } },
  business_transfer: { title: 'Send money to a business', icon: Send, group: 'Move money', build: (s, p, scope) => { const f = base(s, null), m = moneyOptions(s), b = businessOptions(s), ho = headOffice(s), from = p.business ?? (p.to && p.to !== ho ? ho : scope ?? ho), to = p.to ?? (from !== headOffice(s) ? headOffice(s) : null); return [{ ...f.amount, value: lined(p.amount || 0) }, { ...f.business, label: 'From', value: from ? String(from) : '' }, { n: 'from', label: 'Out of', type: 'chips', options: m, value: fullest(s, from), hint: (d) => afterwards(d, 'from', 'business_id') }, { n: 'to_business_id', label: 'To', type: 'chips', options: (d) => b.filter((o) => o.v !== d.business_id), value: to ? String(to) : '', required: true, need: 'Choose the business that gets it' }, { n: 'to', label: 'Into', type: 'chips', options: m, value: lastUsed(s) }, f.day, f.note]; } },
  salary: { title: 'Pay salary', icon: Users, group: 'Staff and equipment', build: (s, p, scope) => { const f = base(s, scope), o = staffOptions(s, scope), e = s.employees.find((x) => String(x.id) === String(p.staff ?? o[0]?.v)); return [{ n: 'employee_id', label: 'Staff member', type: 'chips', options: o, value: e && String(e.id) }, { ...f.amount, label: 'Salary', value: lined(p.amount ?? e?.salary ?? 0) },
    { n: 'bonus', label: 'Bonus', type: 'money', half: true }, { n: 'advance_cut', label: 'Cut from advance', type: 'money', half: true, when: (d) => !!s.employees.find((x) => String(x.id) === d.employee_id)?.advance }, f.money, { n: 'month', label: 'Salary month', type: 'month', value: p.month || s.today.slice(0, 7) }, f.day, f.note]; } },
  salary_advance: { title: 'Salary advance', icon: Users, group: 'Staff and equipment', build: (s, p, scope) => { const f = base(s, scope); return [{ n: 'employee_id', label: 'Staff member', type: 'chips', options: staffOptions(s, scope), value: p.staff ? String(p.staff) : undefined }, f.amount, f.money, f.day, f.note]; } },
  asset_buy: { title: 'Buy equipment', icon: Laptop, group: 'Staff and equipment', extraLabel: 'Add type, keeper, place or a note', build: (s, _, scope) => { const f = base(s, scope); return [{ ...f.amount, label: 'Cost' }, { n: 'asset_name', label: 'What it is', required: true }, f.business, paidBy(s, [{ v: 'opening', t: 'Owned before' }]), { n: 'party_name', label: 'Seller', type: 'party', required: later, when: later, need: 'Enter who you will pay' }, { n: 'due_date', label: 'Pay by', type: 'date', when: later }, f.day,
    { n: 'asset_category', label: 'Type, like laptop', extra: true }, { n: 'keeper', label: 'Who keeps it', extra: true, half: true }, { n: 'place', label: 'Where it is', extra: true, half: true }, f.note, f.receipt]; } },
  investment_in: { title: 'Loan received', icon: Landmark, group: 'Loans and investments', extraLabel: 'Add terms or a note', build: (s, _, scope) => { const f = base(s, scope); return [f.amount, { n: 'party_name', label: 'From whom', type: 'party', required: true }, ...planFields(), f.business, f.money, f.day, { n: 'end_date', label: 'Ends on (optional)', type: 'date' }, { n: 'terms', label: 'Terms', type: 'long', extra: true }, f.note, f.receipt]; } },
  loan_repay: { title: 'Repay a loan', icon: ArrowUpRight, group: 'Loans and investments', pick: 'positions', account: 2100, none: 'There is no open loan.', build: (s, p, scope) => { const f = base(s, scope); const list = standing(s, 2100, scope), month = p.month || s.today.slice(0, 7), pick = p.pick || list[0]?.v || '', plan = planned(s, pick, month); return [pickField('Loan', list, pick), { n: 'month', label: 'For which month', type: 'month', value: month }, { n: 'principal', label: 'Loan paid back', type: 'money', half: true, value: plan.principal, hint: allOfIt(s, 2100, 'principal') }, { n: 'interest', label: 'Extra charge', type: 'money', half: true, value: plan.interest }, f.money, f.day, f.note, f.receipt]; } },
  investor_payout: { title: 'Pay profit to an investor', icon: ArrowUpRight, group: 'Loans and investments', build: (s, _, scope) => { const f = base(s, scope); return [f.amount, { n: 'party_id', label: 'Investor', type: 'chips', options: s.parties.filter((p) => p.type === 'Investor').map((p) => ({ v: String(p.id), t: p.name })) }, f.business, f.money, f.day, f.note]; } },
  investment_out: { title: 'Invest in another company', icon: Landmark, group: 'Loans and investments', extraLabel: 'Add terms or a note', build: (s, _, scope) => { const f = base(s, scope); return [f.amount, { n: 'party_name', label: 'Company or person', type: 'party', required: true }, f.business, { ...f.money, hint: (d) => afterwards(d, 'money', 'business_id') }, f.day, { n: 'end_date', label: 'Ends on (optional)', type: 'date' }, { n: 'terms', label: 'Terms', type: 'long', extra: true }, f.note, f.receipt]; } },
  investment_return: { title: 'Money back from an investment', icon: ArrowDownLeft, group: 'Loans and investments', pick: 'positions', account: 1400, none: 'Nothing is invested elsewhere.', build: (s, p, scope) => { const f = base(s, scope); return [pickField('Investment', standing(s, 1400, scope), p.pick), { n: 'capital', label: 'Capital returned', type: 'money', half: true, hint: allOfIt(s, 1400, 'capital') }, { n: 'profit', label: 'Profit received', type: 'money', half: true }, f.money, f.day, f.note]; } },
  opening: { title: 'Opening balance', icon: Wallet, group: 'Starting out', build: (s, p, scope) => { const f = base(s, scope), is = (...a: string[]) => (d: Values) => a.includes(d.what), named = is('receivable', 'payable', 'loan', 'investment'); return [f.amount, { n: 'what', label: 'What is it', type: 'chips', value: p.what || 'money', options: [['money', 'Money in an account'], ['receivable', 'A customer owes us'], ['payable', 'We owe a supplier'], ['loan', 'A loan we owe'], ['investment', 'Invested elsewhere'], ['capital', 'Owner had put in']].map(([v, t]) => ({ v, t })) },
    { ...f.money, when: is('money') }, { n: 'party_name', label: 'Name', type: 'party', required: true, when: named, need: 'Enter the name' }, { ...ownerField(s), when: is('capital') }, f.business, { ...f.day, label: 'As of' }, { n: 'due_date', label: 'Due date (optional)', type: 'date', when: is('receivable', 'payable') }, f.note]; } },
};
/** The people who own something: the owners of the head office, and those of the business in the form. */
function ownersFor(s: Snapshot, business: number) {
  const now = s.today.slice(0, 7), ho = headOffice(s), ids = new Set([...(ho ? sharesIn(s, ho, now) : []), ...(business ? sharesIn(s, business, now) : [])].map((x) => x.owner_id));
  return s.owners.filter((o) => ids.has(o.id));
}
export const planFields = (a?: { charge_pct: number; back_pct: number }): Field[] => [{ n: 'charge_pct', label: 'Extra to pay each month, %', type: 'qty', half: true, value: a?.charge_pct ? String(a.charge_pct) : '', hint: 'Of what is still owed' }, { n: 'back_pct', label: 'Paid back each month, %', type: 'qty', half: true, value: a?.back_pct ? String(a.back_pct) : '', hint: 'Of the whole loan' }];
function planned(s: Snapshot, pick: string, month: string) { const [party, business] = pick.split('|').map(Number), l = loansIn(s, business || null, month).find((x) => x.party_id === party && x.business_id === business); return { principal: lined(l?.leftBack || 0), interest: lined(l?.leftCharge || 0) }; }
function ownerField(s: Snapshot, v?: number): Field { return { n: 'owner_id', label: 'Owner', type: 'chips', options: (d) => ownersFor(s, Number(d.business_id)).map((o) => ({ v: String(o.id), t: o.name })), value: v ? String(v) : '', required: true, need: 'Choose the owner' }; }
export const GROUPS = [...new Set(Object.values(KINDS).map((k) => k.group))].map((g) => [g, Object.keys(KINDS).filter((k) => KINDS[k].group === g)] as const);

/** The forms people mix up sit side by side, so the right one is a tap away. */
const SIDES = [[['expense', 'Expense'], ['purchase', 'Buy products'], ['asset_buy', 'Equipment']], [['sale', 'Product sale'], ['subscription', 'Subscription'], ['income', 'Other income']]] as const;
export function switchFor(kind: string) {
  const side = SIDES.find((l) => l.some(([k]) => k === kind)); if (!side) return null;
  const items = side.filter(([k]) => k !== 'subscription' || kind === k || getSnap().businesses.some((b) => b.active && b.subscriptions));
  return <div className="mb-5 grid *:flex [&_button]:flex-1 [&_button]:px-2"><Seg label="Kind of entry" value={kind} onChange={(k) => { if (k !== kind) leave(() => openEntry(k)); }} items={items} /></div>;
}
function EntryForm({ kind, preset }: { kind: string; preset: Preset }) {
  const s = getSnap(), here = useScope(), k = KINDS[kind], wide = here === headOffice(s) ? null : here, scope = kind.startsWith('salary') || k.account ? wide : here; // the head office can pay the staff and dues of any business
  const plainPanel = (body: React.ReactNode) => <Panel title={k.title} close={hide} back={preset.back}>{body}</Panel>;
  const all = k.account ? standing(s, k.account, preset.pick ? null : scope) : [];
  if (k.account && !all.length) return plainPanel(<Empty icon={k.icon}>{k.none}</Empty>);
  if (kind.startsWith('salary') && !staffOptions(s, scope).length) return plainPanel(<Empty icon={k.icon} action={<button className="btn btn-primary" onClick={() => editStaff(null, preset.back)}>Add staff member</button>}>Add a staff member first.</Empty>);
  if (kind === 'investor_payout' && !s.parties.some((p) => p.type === 'Investor')) return plainPanel(<Empty icon={k.icon}>There is no investor yet.</Empty>);
  return (
    <FormPanel title={k.title} fields={k.build(s, preset, preset.pick ? null : scope)} action="entry" done={`${k.title}: saved`} back={preset.back} extraLabel={k.extraLabel || 'Add a note'} note={!preset.back && switchFor(kind)}
      change={(n, v, d) => { if (kind === 'salary' && n === 'employee_id') return { amount: lined(s.employees.find((e) => String(e.id) === v)?.salary || 0), advance_cut: '' }; if (kind === 'loan_repay' && (n === 'pick' || n === 'month')) return planned(s, d.pick, d.month || s.today.slice(0, 7)); }}
      shape={(p) => { const out = { ...p, kind }; if (typeof p.pick === 'string') { const [party_id, business_id] = p.pick.split('|'); Object.assign(out, { party_id, business_id }); } remember(out); return kind === 'investment_in' ? { ...out, deal: 'Loan' } : out; }} />
  );
}
export function openEntry(kind: string, preset: Preset = {}) {
  show(kind === 'subscription' ? <SubscriptionForm preset={preset} /> : kind === 'sale' || kind === 'purchase' ? <ItemsForm kind={kind} preset={preset} /> : <EntryForm kind={kind} preset={preset} />);
}
