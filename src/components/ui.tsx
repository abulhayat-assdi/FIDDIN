'use client';
// Small building blocks shared by every screen.
import { createContext, useContext, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowDown, Check, ChevronRight, X, type LucideIcon } from 'lucide-react';
import { useStore } from '@/lib/store';
import { businessColour, paint, readable } from '@/lib/colour';
import { money } from '@/lib/format';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
export const PHONE = '(max-width: 820px)';

export function useColour() {
  const snap = useStore((s) => s.snap), dark = useStore((s) => s.dark), accent = snap?.settings.accent || '#006a4e';
  return { dark, accent, of: (id: number | null) => readable(businessColour(id === null ? undefined : snap?.businesses.find((b) => b.id === id), accent), 3, dark) };
}
export function Tile({ id, size = 'm' }: { id: number | null; size?: 's' | 'm' | 'l' | 'xl' }) {
  const c = useColour(), snap = useStore((s) => s.snap);
  const text = id === null ? (snap?.settings.company_name || 'B').slice(0, 1).toUpperCase() : (snap?.businesses.find((b) => b.id === id)?.code || '?').slice(0, 2);
  const look = { s: 'size-6 rounded-[7px] text-[10.5px]', m: 'size-[34px] rounded-[10px] text-sm', l: 'size-[46px] rounded-[14px] text-lg', xl: 'size-[72px] rounded-[22px] text-[32px]' }[size];
  return <span aria-hidden className={cx('grid flex-none place-items-center font-bold leading-none', look)} style={paint(c.of(id))}>{text}</span>;
}
export function Mark({ icon: Icon, tone }: { icon: LucideIcon; tone?: 'good' | 'warn' }) {
  return <span className={cx('grid size-[34px] flex-none place-items-center rounded-[10px]', tone === 'good' ? 'bg-good/12 text-good' : tone === 'warn' ? 'bg-warn/14 text-warn' : 'bg-fill text-mute')}><Icon size={18} strokeWidth={1.75} aria-hidden /></span>;
}
export function Money({ v, flow, className }: { v: number; flow?: 'in' | 'out' | 'none'; className?: string }) {
  return <span className={cx('num font-semibold', flow === 'in' && 'text-good', className)}>{flow === 'in' ? '+' : flow === 'out' ? '−' : ''}{money(v)}</span>;
}
export function Pill({ children, tone }: { children: ReactNode; tone?: 'good' | 'bad' | 'warn' }) {
  return <span className={cx('inline-flex items-center rounded-[7px] px-2 py-[3px] text-sm font-medium leading-tight whitespace-nowrap', tone === 'good' ? 'bg-good/13 text-good' : tone === 'bad' ? 'bg-bad/12 text-bad' : tone === 'warn' ? 'bg-warn/15 text-warn' : 'bg-fill-2 text-mute')}>{children}</span>;
}
export function Seg<T extends string>({ value, onChange, items, label, small }: { value: T; onChange: (v: T) => void; items: (readonly [T, string])[]; label: string; small?: boolean }) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full overflow-x-auto rounded-xl bg-fill p-[3px] [scrollbar-width:none]">
      {items.map(([v, t]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}
          className={cx('rounded-[9px] px-3 text-[15px] whitespace-nowrap', small ? 'min-h-[32px]' : 'min-h-[38px]', v === value ? 'bg-raise font-semibold shadow-[0_1px_3px_rgb(15_28_24/.14)]' : 'font-medium text-mute hover:text-ink')}>{t}</button>
      ))}
    </div>
  );
}
/** One line of a list. A button when it can be opened. */
export function Row({ lead, title, sub, end, onClick, className, children }: { lead?: ReactNode; title: ReactNode; sub?: ReactNode; end?: ReactNode; onClick?: () => void; className?: string; children?: ReactNode }) {
  const inner = <>{lead}<span className="min-w-0 flex-1"><span className="block truncate font-medium">{title}</span>{sub && <span className="mt-px block truncate text-sm text-mute">{sub}</span>}</span>{end && <span className="flex-none text-right">{end}</span>}</>;
  const look = '-mx-2.5 flex min-h-[58px] min-w-0 flex-1 items-center gap-3 rounded-xl px-2.5 py-2 text-left leading-[1.3]';
  return (
    <li className={cx('flex flex-wrap items-center gap-x-3 border-b border-line last:border-0', className)}>
      {onClick ? <button type="button" onClick={onClick} className={cx(look, 'hover:bg-fill')}>{inner}</button> : <span className={look}>{inner}</span>}
      {children}
    </li>
  );
}
export function Empty({ icon: Icon, children, action }: { icon: LucideIcon; children: ReactNode; action?: ReactNode }) {
  return <div className="rounded-2xl bg-fill px-5 py-11 text-center text-mute"><Icon className="mx-auto mb-2.5 text-faint" size={28} strokeWidth={1.6} aria-hidden /><p className="mx-auto max-w-[38ch]">{children}</p>{action && <div className="mt-4">{action}</div>}</div>;
}
export const Waiting = ({ rows = 4 }: { rows?: number }) => <div aria-label="Loading" role="status">{Array.from({ length: rows }, (_, i) => <div key={i} className="mb-3.5 h-[58px] animate-wait rounded-2xl bg-fill" />)}</div>;
export function Failed({ text, again }: { text: string; again: () => void }) { return <div className="rounded-2xl bg-fill px-5 py-9 text-center"><p>{text}</p><button className="btn mt-4 bg-raise" onClick={again}>Try again</button></div>; }
export const Meter = ({ part, color, className }: { part: number; color?: string; className?: string }) => <span className={cx('block h-1.5 overflow-hidden rounded-full bg-fill-2', className)}><i className="block h-full rounded-full" style={{ width: `${Math.max(0, Math.min(1, part)) * 100}%`, background: color || 'var(--out)' }} /></span>;
export const Spin = () => <span className="size-[17px] animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden />;
export function Head({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) { return <div className={cx('mb-2 flex min-h-[36px] items-center justify-between gap-3', className)}><h3>{children}</h3>{action}</div>; }
export const Toolbar = ({ children }: { children: ReactNode }) => <div className="noprint mb-[18px] flex flex-wrap items-center gap-2.5">{children}</div>;
export const Lead = ({ children }: { children: ReactNode }) => <p className="w-full max-w-[62ch] text-mute md:w-auto">{children}</p>;
export const Next = () => <ChevronRight size={18} className="text-faint" aria-hidden />;

export type Column<T> = { label: string; right?: boolean; wide?: boolean; sort: (x: T) => string | number; cell: (x: T) => ReactNode };
export function Table<T extends { id: number }>({ rows, cols, open, dim }: { rows: T[]; cols: Column<T>[]; open: (x: T) => void; dim?: (x: T) => boolean }) {
  const [by, setBy] = useState<{ i: number; down: boolean } | null>(null);
  const list = by ? [...rows].sort((a, b) => { const x = cols[by.i].sort(a), y = cols[by.i].sort(b); return (x < y ? -1 : x > y ? 1 : 0) * (by.down ? -1 : 1); }) : rows;
  return (
    <table className="w-full border-collapse">
      <thead><tr>{cols.map((c, i) => (
        <th key={c.label} aria-sort={by?.i === i ? (by.down ? 'descending' : 'ascending') : undefined} className={cx('border-b border-line pr-3 pb-1.5 text-[15px] font-medium whitespace-nowrap text-mute last:pr-0', c.right ? 'text-right' : 'text-left', c.wide && 'max-md:hidden')}>
          <button type="button" className={cx('inline-flex min-h-[30px] items-center gap-1 hover:text-ink', c.right && 'flex-row-reverse', by?.i === i && 'text-ink')} onClick={() => setBy(by?.i === i ? { i, down: !by.down } : { i, down: !!c.right })}>{c.label}<ArrowDown size={14} aria-hidden className={cx(by?.i !== i && 'opacity-0', by && !by.down && 'rotate-180')} /></button>
        </th>))}</tr></thead>
      <tbody>{list.map((x) => (
        <tr key={x.id} tabIndex={0} onClick={() => open(x)} onKeyDown={(e) => { if (e.key === 'Enter') open(x); }} className={cx('cursor-pointer hover:bg-fill', dim?.(x) && 'opacity-60')}>
          {cols.map((c) => <td key={c.label} className={cx('border-b border-line py-3 pr-3 align-middle last:pr-0', c.right && 'text-right', c.wide && 'max-md:hidden')}>{c.cell(x)}</td>)}
        </tr>))}</tbody>
    </table>
  );
}

/** A number that counts to its new value when it changes. */
export function Roll({ v: exact, whole, className, style }: { v: number; whole?: boolean; className?: string; style?: CSSProperties }) {
  const v = whole ? Math.round(exact / 100) * 100 : exact;
  const ref = useRef<HTMLSpanElement>(null), from = useRef(v);
  useEffect(() => {
    const el = ref.current, a = from.current; from.current = v;
    if (!el || a === v || matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) return;
    let id = 0; const t0 = performance.now();
    const step = (t: number) => { const k = Math.min(1, (t - t0) / 380), e = 1 - Math.pow(1 - k, 3); el.textContent = money(k < 1 ? Math.round((a + (v - a) * e) / 100) * 100 : v); if (k < 1) id = requestAnimationFrame(step); };
    id = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(id); el.textContent = money(v); };
  }, [v]);
  return <span ref={ref} className={cx('figure', className)} style={style}>{money(v)}</span>;
}

/** Where a panel is: on screen, sliding away, or out of sight while its entry is saved. */
export type Where = 'open' | 'leaving' | 'aside';
export const Place = createContext<Where>('open');
/** Out of sight, but only after it slid away: until then it still takes the taps, so a second tap cannot land on what was behind it. */
function useAway(where: Where) {
  const [gone, setGone] = useState(false);
  useEffect(() => { const id = setTimeout(() => setGone(where === 'aside'), where === 'aside' ? 320 : 0); return () => clearTimeout(id); }, [where]);
  return gone && where === 'aside';
}
/** Keeps Tab inside an open panel and gives focus back when it closes. */
function useTrap(close: () => void, on = true) {
  const ref = useRef<HTMLDivElement>(null), done = useRef(close);
  useEffect(() => { done.current = close; });
  useEffect(() => {
    if (!on) return;
    const box = ref.current!, last = document.activeElement as HTMLElement | null;
    const wanted = box.querySelector<HTMLElement>('[data-focus]');
    (wanted || box).focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); done.current(); }
      if (e.key !== 'Tab') return;
      const f = [...box.querySelectorAll<HTMLElement>('button:not(:disabled),input:not([type=file]),select,textarea,a[href],[tabindex="0"]')].filter((x) => x.offsetParent);
      if (!f.length) return;
      if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === box)) { e.preventDefault(); f.at(-1)!.focus(); }
      else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
    };
    box.addEventListener('keydown', key);
    document.documentElement.style.overflow = 'hidden';
    return () => { box.removeEventListener('keydown', key); document.documentElement.style.overflow = ''; if (last?.isConnected) last.focus({ preventScroll: true }); };
  }, [on]);
  return ref;
}
export function Panel({ title, close, back, children, wide }: { title: string; close: () => void; back?: () => void; children: ReactNode; wide?: boolean }) {
  const where = useContext(Place), on = where === 'open', ref = useTrap(back || close, on), id = useId(), away = useAway(where);
  const drag = useRef({ y: 0, on: false });
  return (
    <div className="noprint fixed inset-0 z-50" hidden={away}>
      <div className={cx('absolute inset-0 bg-[rgb(9_16_14/.42)]', on ? 'animate-fade' : 'animate-fade-out')} onClick={on ? close : undefined} />
      <div ref={ref} inert={!on} role={on ? 'dialog' : undefined} aria-modal={on || undefined} aria-labelledby={on ? id : undefined} tabIndex={-1}
        className={cx('absolute flex flex-col overflow-hidden bg-sheet shadow-float outline-none max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[93dvh] max-md:rounded-t-[26px] md:inset-y-2.5 md:right-2.5 md:rounded-[22px]', on ? 'max-md:animate-up md:animate-panel' : 'max-md:animate-down md:animate-panel-out', wide ? 'md:w-[600px]' : 'md:w-[500px]')}>
        <header className="relative flex touch-none items-center gap-1.5 pt-5 pr-2.5 pb-1 pl-5 md:pt-3.5 md:pl-6"
          onPointerDown={(e) => { if (e.pointerType === 'touch') drag.current = { y: e.clientY, on: true }; }}
          onPointerMove={(e) => { if (drag.current.on) ref.current!.style.translate = `0 ${Math.max(0, e.clientY - drag.current.y)}px`; }}
          onPointerUp={(e) => { if (!drag.current.on) return; drag.current.on = false; if (e.clientY - drag.current.y > 90) close(); if (ref.current) ref.current.style.translate = ''; }}
          onPointerCancel={() => { drag.current.on = false; if (ref.current) ref.current.style.translate = ''; }}>
          <span className="absolute top-2 left-1/2 h-[5px] w-[42px] -translate-x-1/2 rounded bg-fill-2 md:hidden" aria-hidden />
          <h2 id={id} className="min-w-0 flex-1 truncate">{title}</h2>
          {back && <button type="button" className="btn btn-ghost btn-sm" onClick={back}>Back</button>}
          <button type="button" className="btn btn-ghost btn-icon" onClick={close} aria-label="Close"><X size={20} aria-hidden /></button>
        </header>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pt-2 pb-5 md:px-6">{children}</div>
      </div>
    </div>
  );
}
export function Command({ label, close, children }: { label: string; close: () => void; children: ReactNode }) {
  const on = useContext(Place) === 'open', ref = useTrap(close, on);
  return (
    <div className="noprint fixed inset-0 z-50">
      <div className={cx('absolute inset-0 bg-[rgb(9_16_14/.42)]', on ? 'animate-fade' : 'animate-fade-out')} onClick={on ? close : undefined} />
      <div ref={ref} inert={!on} role={on ? 'dialog' : undefined} aria-modal={on || undefined} aria-label={on ? label : undefined} tabIndex={-1} className={cx('absolute flex flex-col overflow-hidden bg-sheet shadow-float outline-none max-md:inset-x-0 max-md:bottom-0 max-md:h-[90dvh] max-md:rounded-t-[26px] md:top-[9vh] md:left-1/2 md:max-h-[78vh] md:w-[660px] md:-translate-x-1/2 md:rounded-[22px]', on ? 'max-md:animate-up md:animate-fade' : 'max-md:animate-down md:animate-fade-out')}>{children}</div>
    </div>
  );
}
export type Ask = { text: ReactNode; yes: string; run: () => Promise<unknown> | void; no?: string; calm?: boolean };
export function Confirm({ ask, close }: { ask: Ask; close: () => void }) {
  const ref = useTrap(close), [busy, setBusy] = useState(false);
  return (
    <div className="noprint fixed inset-0 z-[70] grid place-items-center p-5">
      <div className="absolute inset-0 animate-fade bg-[rgb(9_16_14/.42)]" onClick={close} />
      <div ref={ref} role="alertdialog" aria-modal="true" aria-label={ask.yes} tabIndex={-1} className="relative w-full max-w-[390px] animate-drop rounded-[20px] bg-raise p-6 shadow-float outline-none">
        <div className="mb-5 text-lg">{ask.text}</div>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" data-focus className="btn btn-ghost" onClick={close}>{ask.no || 'Keep it'}</button>
          <button type="button" disabled={busy} className={cx('btn', ask.calm ? 'btn-primary' : 'bg-[#a92f1a] text-white hover:bg-[#8c2614]')} onClick={async () => { setBusy(true); try { await ask.run(); } finally { setBusy(false); close(); } }}>{busy && <Spin />}{ask.yes}</button>
        </div>
      </div>
    </div>
  );
}
export function Toast() {
  const t = useStore((s) => s.toast);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(94px+env(safe-area-inset-bottom))] z-[90] flex justify-center px-3 md:bottom-6">
      {t && <div key={t.id} role={t.bad ? 'alert' : undefined} className={cx('flex max-w-[460px] animate-drop items-center gap-2.5 rounded-[14px] py-3 pr-[18px] pl-3.5 font-medium shadow-float', t.bad ? 'bg-[#8c2614] text-white' : 'bg-ink text-sheet')}>{t.busy ? <Spin /> : t.bad ? <X size={18} aria-hidden className="flex-none" /> : <Check size={18} aria-hidden className="flex-none" />}{t.text}</div>}
    </div>
  );
}
