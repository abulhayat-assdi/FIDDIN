'use client';
// One form engine for every entry and edit screen: fields are described as data, money is typed as text
// and leaves as exact paisa, and one request id per form makes a double tap harmless.
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { CircleAlert, Plus } from 'lucide-react';
import { getScope, getSnap, newId, problem, save, toast, useSnap } from '@/lib/store';
import { uploadReceipt, type Receipt } from '@/lib/api';
import { group, shiftDay, style, toPaisa, toQty } from '@/lib/format';
import type { Payload } from '@/lib/types';
import { cx, Panel, Spin, useColour } from './ui';
import { ReceiptBox } from './receipt';
import { leave, setDirty, stepAside } from './panels';
import { SWATCHES } from '@/lib/colour';

export type Values = Record<string, string>;
export type Option = { v: string; t: string; note?: string; business?: number };
type Rule = (d: Values) => boolean;
export type Field = {
  n: string; label: string; type?: 'text' | 'amount' | 'money' | 'qty' | 'chips' | 'select' | 'day' | 'date' | 'month' | 'long' | 'party' | 'tel' | 'email' | 'file' | 'colour';
  value?: string; options?: Option[] | ((d: Values) => Option[]); hint?: ReactNode | ((d: Values, set: (n: string, v: string) => void) => ReactNode); required?: boolean | Rule; need?: string; when?: Rule; extra?: boolean; half?: boolean; focus?: boolean; /** Shows this many choices first. */ fold?: number;
};

const opts = (f: Field, d: Values) => (typeof f.options === 'function' ? f.options(d) : f.options) || [];
export const visible = (f: Field, d: Values) => !f.when || f.when(d);

export function MoneyInput({ id, value, onChange, big, invalid, focus, label }: { id?: string; value: string; onChange: (v: string) => void; big?: boolean; invalid?: boolean; focus?: boolean; label?: string }) {
  // Shows 1,00,000 while typing, keeps what was typed after the point.
  const change = (el: HTMLInputElement) => {
    const right = el.value.length - (el.selectionStart ?? 0), raw = el.value.replace(/[^\d.০-৯]/g, '').replace(/[০-৯]/g, (c) => String(c.charCodeAt(0) - 0x09e6));
    const [w, ...rest] = raw.split('.'), whole = w.replace(/^0+(?=\d)/, '');
    const text = group(whole.slice(0, 13)) + (rest.length ? '.' + rest.join('').slice(0, 2) : '');
    onChange(text);
    requestAnimationFrame(() => { if (document.activeElement === el) { const at = Math.max(0, el.value.length - right); el.setSelectionRange(at, at); } });
  };
  const props = { id, value, inputMode: 'decimal' as const, autoComplete: 'off', 'aria-invalid': invalid || undefined, 'aria-label': label, 'data-focus': focus || undefined, onChange: (e: React.ChangeEvent<HTMLInputElement>) => change(e.target) };
  if (!big) return <span className="relative block"><span aria-hidden className="absolute top-1/2 left-3.5 -translate-y-1/2 text-faint">{style.currency}</span><input {...props} className="input num pl-8!" /></span>;
  return <span className={cx('flex items-baseline gap-1 border-b-2 focus-within:border-accent-text', invalid ? 'border-bad' : 'border-line')}><b aria-hidden className="text-4xl font-medium text-faint">{style.currency}</b><input {...props} placeholder="0" className="figure min-h-[62px] w-full min-w-0 bg-transparent text-5xl outline-none placeholder:text-fill-2" /></span>;
}

export function Chips({ name, options: all, value, onChange, label, fold = 99 }: { name: string; options: Option[]; value: string; onChange: (v: string) => void; label: string; fold?: number }) {
  const c = useColour(), [open, setOpen] = useState(false), folded = !open && all.length > fold + 1 && all.findIndex((o) => o.v === value) < fold, options = folded ? all.slice(0, fold) : all;
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <label key={o.v} className="relative">
          <input type="radio" name={name} value={o.v} checked={value === o.v} onChange={() => onChange(o.v)} className="peer absolute inset-0 cursor-pointer opacity-0" />
          <span className="flex min-h-[42px] items-center gap-2 rounded-xl bg-fill px-3.5 leading-tight peer-checked:bg-ink peer-checked:font-medium peer-checked:text-sheet peer-hover:bg-fill-2 peer-checked:peer-hover:bg-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent-text">
            {o.business !== undefined && <i aria-hidden className="size-[9px] flex-none rounded-[3px]" style={{ background: c.of(o.business) }} />}{o.t}{o.note && <small className="num text-sm opacity-70">{o.note}</small>}
          </span>
        </label>
      ))}
      {folded && <button type="button" className="btn text-mute" onClick={() => setOpen(true)}>More</button>}
    </div>
  );
}

function PartyInput({ id, value, onChange, invalid }: { id: string; value: string; onChange: (v: string) => void; invalid?: boolean }) {
  const { parties } = useSnap(), [open, setOpen] = useState(false), [at, setAt] = useState(-1), q = value.trim().toLowerCase();
  const hits = useMemo(() => parties.filter((p) => !q || p.name.toLowerCase().includes(q) || p.phone.includes(q)).slice(0, 6), [parties, q]);
  const list = open && hits.length > 0 && !(hits.length === 1 && hits[0].name.toLowerCase() === q);
  const pick = (n: string) => { onChange(n); setOpen(false); };
  return (
    <span className="relative block">
      <input id={id} className="input" value={value} autoComplete="off" role="combobox" aria-expanded={list} aria-controls={id + 'l'} aria-invalid={invalid || undefined} placeholder="Type a name, old or new"
        onChange={(e) => { onChange(e.target.value); setOpen(true); setAt(-1); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (!list) return;
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt((n) => (n + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length); }
          if (e.key === 'Enter' && at >= 0) { e.preventDefault(); pick(hits[at].name); }
          if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); }
        }} />
      {list && <ul id={id + 'l'} role="listbox" className="absolute inset-x-0 top-full z-10 mt-1 max-h-60 overflow-y-auto rounded-xl bg-raise p-1.5 shadow-float">
        {hits.map((p, i) => <li key={p.id} role="option" aria-selected={i === at}><button type="button" tabIndex={-1} onPointerDown={(e) => e.preventDefault()} onClick={() => pick(p.name)} className={cx('flex min-h-[42px] w-full items-center justify-between gap-3 rounded-lg px-2.5 text-left hover:bg-fill', i === at && 'bg-fill')}><span className="truncate">{p.name}</span><small className="flex-none text-sm text-mute">{p.type}</small></button></li>)}
      </ul>}
    </span>
  );
}

export function FieldBox({ f, d, set, error, file, setFile }: { f: Field; d: Values; set: (n: string, v: string) => void; error?: string; file?: Receipt | null; setFile?: (f: Receipt | null) => void }) {
  const id = useId(), { today } = useSnap(), v = d[f.n] ?? '', on = (x: string) => set(f.n, x);
  const hint = typeof f.hint === 'function' ? f.hint(d, set) : f.hint, inline = f.type === 'chips' || f.type === 'colour' || f.type === 'file';
  let box: ReactNode;
  const base = { id, value: v, 'aria-invalid': error ? true : undefined, className: 'input', 'data-focus': f.focus || undefined, onChange: (e: { target: { value: string } }) => on(e.target.value) } as const;
  switch (f.type) {
    case 'amount': box = <MoneyInput id={id} value={v} onChange={on} big invalid={!!error} focus={f.focus} />; break;
    case 'money': box = <MoneyInput id={id} value={v} onChange={on} invalid={!!error} />; break;
    case 'qty': box = <input {...base} inputMode="decimal" autoComplete="off" />; break;
    case 'chips': box = <Chips name={id} label={f.label} options={opts(f, d)} value={v} onChange={on} fold={f.fold} />; break;
    case 'select': box = <select {...base}>{opts(f, d).map((o) => <option key={o.v} value={o.v}>{o.t}{o.note ? `, ${o.note}` : ''}</option>)}</select>; break;
    case 'long': box = <textarea {...base} rows={2} />; break;
    case 'party': box = <PartyInput id={id} value={v} onChange={on} invalid={!!error} />; break;
    case 'date': box = <input {...base} type="date" />; break;
    case 'month': box = <input {...base} type="month" max={today.slice(0, 7)} />; break;
    case 'day': { const y = shiftDay(today, -1); box = <span className="flex gap-2">{([[today, 'Today'], [y, 'Yesterday']] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={v === k} onClick={() => on(k)} className={cx('btn min-h-[46px] px-3', v === k && 'bg-ink! text-sheet')}>{t}</button>)}<input {...base} type="date" max={today} className="input min-w-0 flex-1" /></span>; break; }
    case 'file': box = <ReceiptBox value={file || null} onChange={(x) => setFile?.(x)} />; break;
    case 'colour': box = <div className="flex flex-wrap items-center gap-2.5">{SWATCHES.map((c) => <button key={c} type="button" aria-pressed={v === c} aria-label={`Colour ${c}`} onClick={() => on(c)} className={cx('size-10 rounded-[13px]', v === c && 'outline-[2.5px] outline-offset-[3px] outline-ink outline-solid')} style={{ background: c }} />)}<input type="color" aria-label="Any other colour" value={v || '#006a4e'} onChange={(e) => on(e.target.value)} className="h-10 w-14 rounded-xl border border-field bg-sheet p-1" /></div>; break;
    default: box = <input {...base} type={f.type || 'text'} autoComplete="off" />;
  }
  return (
    <div className={cx('mb-5 min-w-0', !f.half && 'col-span-full')} data-field={f.n}>
      {inline ? <span className="mb-1.5 block leading-tight font-medium">{f.label}</span> : <label htmlFor={id} className="mb-1.5 block leading-tight font-medium">{f.label}</label>}
      {box}
      {error ? <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-bad"><CircleAlert size={15} aria-hidden />{error}</p> : hint && <div className="mt-1 text-sm text-mute">{hint}</div>}
    </div>
  );
}

export function starting(fields: Field[], today: string): Values {
  const d: Values = {};
  for (const f of fields) d[f.n] = f.value ?? (f.type === 'day' ? today : '');
  for (const f of fields) if (f.value === undefined && (f.type === 'chips' || f.type === 'select') && !f.need) d[f.n] = opts(f, d)[0]?.v ?? '';
  return d;
}
/** Checks what is shown and turns it into what the database wants. */
export function collect(fields: Field[], d: Values): { p: Payload; errors: Values } {
  const p: Payload = {}, errors: Values = {};
  for (const f of fields) {
    if (!visible(f, d) || f.type === 'file') continue;
    const v = (d[f.n] ?? '').trim(), must = typeof f.required === 'function' ? f.required(d) : f.required;
    if (f.type === 'amount' || f.type === 'money') {
      const n = toPaisa(v);
      if (n === null) errors[f.n] = 'Enter an amount like 1250 or 1250.50'; else if (must && !n) errors[f.n] = f.need || 'Enter an amount'; else p[f.n] = n;
    } else if (f.type === 'qty') {
      const n = v ? toQty(v) : 0;
      if (n === null) errors[f.n] = 'Enter a number, with at most 3 decimals'; else if (must && !n) errors[f.n] = f.need || 'Enter a number'; else p[f.n] = String(n);
    } else if (must && !v) errors[f.n] = f.need || `${f.label.replace(/ \(optional\)$/, '')} is needed`;
    else p[f.n] = v;
  }
  return { p, errors };
}
export const focusError = (root: HTMLElement | null, errors: Values) => {
  const el = root?.querySelector<HTMLElement>(`[data-field="${Object.keys(errors)[0]}"]`);
  el?.scrollIntoView({ block: 'center', behavior: 'smooth' }); el?.querySelector<HTMLElement>('input,select,textarea')?.focus({ preventScroll: true });
};
export const SaveBar = ({ busy, children }: { busy: boolean; children: ReactNode }) => (
  <div className="sticky -bottom-5 z-[3] -mx-5 mt-2.5 -mb-5 border-t border-line bg-sheet px-5 pt-3.5 pb-[calc(14px+env(safe-area-inset-bottom))] md:-mx-6 md:px-6"><button type="submit" disabled={busy} className="btn btn-primary min-h-[50px] w-full text-[17px]">{busy && <Spin />}{children}</button></div>
);

/** " in Amar Ghor", for something saved in another business than the one on screen. */
function elsewhere(id: unknown) { const s = getSnap(), here = getScope(), b = s.businesses.find((x) => String(x.id) === String(id)); return b && here !== null && b.id !== here ? ` in ${b.name}` : ''; }
export type FormProps = {
  title: string; fields: Field[]; action?: string; label?: string; done?: string; note?: ReactNode; back?: () => void; extraLabel?: string;
  change?: (n: string, v: string, d: Values) => Values | void; shape?: (p: Payload, d: Values) => Payload; submit?: (p: Payload, request: string) => Promise<unknown>; after?: (result: never) => void;
};
export function FormPanel(props: FormProps) {
  const { title, fields, action = '', label = 'Save', done, note, back, extraLabel = 'Add a note' } = props;
  const { today } = useSnap(), [d, setD] = useState(() => starting(fields, today)), [errors, setErrors] = useState<Values>({}), [busy, setBusy] = useState(false), [more, setMore] = useState(() => fields.some((f) => f.extra && f.value)), [file, setFile] = useState<Receipt | null>(null);
  const request = useRef(''), form = useRef<HTMLFormElement>(null), sent = useRef<string | null>(null);
  useEffect(() => { request.current = newId(); }, []);
  const set = (n: string, v: string) => { setDirty(true); setErrors((e) => (e[n] ? { ...e, [n]: '' } : e)); setD((old) => { const next = { ...old, [n]: v }; return { ...next, ...(props.change?.(n, v, next) || {}) }; }); };
  const shown = fields.filter((f) => visible(f, d));
  const submit = async () => {
    if (busy) return;
    const { p, errors: bad } = collect(fields, d);
    setErrors(bad);
    if (Object.keys(bad).length) { if (fields.some((f) => f.extra && bad[f.n])) setMore(true); return focusError(form.current, bad); }
    setBusy(true);
    // Most forms close at once and save behind. One that leads somewhere waits for the answer.
    const aside = props.after ? null : stepAside();
    if (aside) toast(file ? 'Saving with the receipt' : 'Saving', false, true);
    try {
      if (file) p.receipt = sent.current ??= await uploadReceipt(file);
      const body = props.shape ? props.shape(p, d) : p;
      const r = props.submit ? await props.submit(body, request.current) : await save(action, body, request.current);
      if (aside) { toast((done || 'Saved') + elsewhere(body.business_id)); aside.done(); } else { setDirty(false); if (done) toast(done); props.after!(r as never); }
    } catch (e) { aside?.failed(); toast(problem(e), true); setBusy(false); }
  };
  const grid = (list: Field[]) => <div className="grid grid-cols-1 gap-x-3.5 xs:grid-cols-2">{list.map((f) => <FieldBox key={f.n} f={f} d={d} set={set} error={errors[f.n]} file={file} setFile={(x) => { sent.current = null; setFile(x); setDirty(true); }} />)}</div>;
  const extras = shown.filter((f) => f.extra);
  return (
    <Panel title={title} close={() => leave()} back={back && (() => leave(back))}>
      <form ref={form} noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {note && <div className="mb-5 text-mute has-[[role=group]]:mb-0">{note}</div>}
        {grid(shown.filter((f) => !f.extra))}
        {extras.length > 0 && !more && <button type="button" className="mb-4 flex min-h-[42px] items-center gap-2 font-medium text-accent-text" onClick={() => setMore(true)}><Plus size={18} aria-hidden />{extraLabel}</button>}
        {more && grid(extras)}
        <SaveBar busy={busy}>{label}</SaveBar>
      </form>
    </Panel>
  );
}
