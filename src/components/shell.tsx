'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Check, ChevronsUpDown, CloudOff, Ellipsis, Moon, Plus, Search, Sun, X } from 'lucide-react';
import { refresh, setLook, setScope, type Look, signOut, start, useScope, useSnap, useStore, warm } from '@/lib/store';
import { businessColour, pair, readable } from '@/lib/colour';
import { configured } from '@/lib/api';
import { cashOf, duesOf } from '@/lib/derive';
import { money } from '@/lib/format';
import { cx, Seg, Tile, Toast, Waiting } from './ui';
import { isOpen, Panels } from './panels';
import { openFinder } from './search';
import { PAGES, pagesFor } from './nav';
import { Login, NewPassword } from './login';
import { FirstRun } from './first-run';

/** Puts the company's and the business's colours on the page. */
function Colours() {
  const accent = useStore((s) => s.snap?.settings.accent) || '#006a4e', scope = useScope(), dark = useStore((s) => s.dark), b = useStore((s) => s.snap?.businesses.find((x) => x.id === s.scope));
  useEffect(() => {
    const css = document.documentElement.style, [bg, ink] = pair(accent);
    css.setProperty('--accent', bg); css.setProperty('--accent-ink', ink); css.setProperty('--accent-text', readable(accent, 4.6, dark));
    css.setProperty('--hue', readable(scope === null ? accent : businessColour(b, accent), 3, dark));
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(document.body).backgroundColor);
    try { localStorage.setItem('accent', accent); } catch {}
  }, [accent, scope, dark, b]);
  return null;
}

function Switcher({ compact }: { compact?: boolean }) {
  const s = useSnap(), scope = useScope(), [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), current = s.businesses.find((b) => b.id === scope);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }, key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', key);
    (box.current?.querySelector('[aria-checked=true]') as HTMLElement)?.focus();
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key); };
  }, [open]);
  const item = (id: number | null, name: string) => (
    <button key={id ?? 'all'} type="button" role="menuitemradio" aria-checked={scope === id} onClick={() => { setScope(id); setOpen(false); }} className="flex min-h-[52px] w-full items-center gap-3 rounded-xl px-2.5 py-1.5 text-left leading-tight hover:bg-fill"
      onKeyDown={(e) => { const el = e.currentTarget, to = e.key === 'ArrowDown' ? el.nextElementSibling : e.key === 'ArrowUp' ? el.previousElementSibling : null; if (to) { e.preventDefault(); (to as HTMLElement).focus(); } }}>
      <Tile id={id} /><span className="min-w-0 flex-1"><strong className="block truncate font-semibold">{name}</strong><small className="num block text-sm text-mute">{money(cashOf(s, id))} in hand</small></span>{scope === id && <Check size={18} className="text-accent-text" aria-hidden />}
    </button>);
  return (
    <div ref={box} className={cx('relative', compact ? 'min-w-0 flex-1' : '')}>
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} className={cx('flex min-h-[50px] items-center gap-2.5 rounded-xl py-1.5 pr-2 pl-1.5 text-left hover:bg-hue/12 aria-expanded:bg-hue/12', compact ? 'max-w-full' : 'w-full')}>
        <Tile id={scope} /><span className="min-w-0 flex-1"><strong className="block truncate text-[17px] leading-[1.15] font-semibold">{current?.name || s.settings.company_name}</strong><small className="mt-0.5 block truncate text-[13.5px] leading-tight text-mute">{current ? s.settings.company_name : 'All businesses'}</small></span><ChevronsUpDown size={16} className="flex-none text-mute" aria-hidden />
      </button>
      {open && <div role="menu" aria-label="Choose a business" className="absolute top-full left-0 z-60 mt-1 max-h-[70vh] w-[308px] max-w-[calc(100vw-24px)] animate-drop overflow-y-auto rounded-2xl bg-raise p-[7px] shadow-float">{item(null, 'All businesses')}{s.businesses.filter((b) => b.active).sort((a, b) => Number(b.head_office) - Number(a.head_office) || a.id - b.id).map((b) => item(b.id, b.name))}</div>}
    </div>
  );
}
function ThemeButton({ className }: { className?: string }) { const dark = useStore((s) => s.dark), Icon = dark ? Sun : Moon; return <button type="button" className={cx('btn btn-ghost btn-icon', className)} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => setLook(dark ? 'light' : 'dark')}><Icon size={20} aria-hidden /></button>; }
/** Light, dark, or the same as the phone. */
export function LookChoice() { const look = useStore((s) => s.look); return <div className="flex min-h-[58px] flex-wrap items-center justify-between gap-x-3 gap-y-1.5"><span className="font-medium">Light or dark</span><Seg<Look> label="Light or dark" value={look} onChange={setLook} items={[['light', 'Light'], ['dark', 'Dark'], ['auto', 'Like phone']]} /></div>; }

const SOON: Record<string, () => void> = {
  '/records': () => {}, '/invoices': () => warm('invoices', {}),
};
function Books({ children }: { children: ReactNode }) {
  const s = useSnap(), path = usePathname().replace(/\/$/, '') || '/', scope = useScope(), stale = useStore((x) => x.stale), late = duesOf(s, scope, 1100).concat(duesOf(s, scope, 2000)).filter((d) => d.overdue).length;
  const page = PAGES.find((p) => p.path === path), sheet = useRef<HTMLDivElement>(null), one = s.businesses.find((b) => b.id === scope), title = path === '/invoice' ? 'Invoice' : path === '/more' ? 'More' : page?.name || '';
  useEffect(() => { sheet.current?.scrollTo(0, 0); window.scrollTo(0, 0); }, [path, scope]);
  useEffect(() => { document.title = `${title === 'Home' ? '' : title + ', '}${s.settings.company_name}`; }, [title, s.settings.company_name]);
  useEffect(() => {
    const id = setTimeout(() => warm('invoices', {}), 1500);
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!isOpen()) openFinder(true); }
      if (e.key === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey && !isOpen() && !/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) { e.preventDefault(); openFinder(); }
    };
    window.addEventListener('keydown', key);
    return () => { clearTimeout(id); window.removeEventListener('keydown', key); };
  }, []);
  const tab = (to: string, text: string, Icon: typeof Plus, on: boolean) => <Link href={to} aria-current={on ? 'page' : undefined} className={cx('flex min-h-[56px] flex-col items-center justify-center gap-[3px] rounded-[18px] text-[13px] transition-transform duration-100 active:scale-95', on ? 'bg-wash font-semibold' : 'font-medium text-mute')}><Icon size={21} strokeWidth={1.75} aria-hidden />{text}</Link>;
  const tabs = ['/', '/records', '/profit'];
  return (
    <div className="md:flex">
      <a href="#main" className="fixed -top-16 left-3 z-[99] rounded-xl bg-ink px-4 py-3 text-sheet focus:top-3">Skip to the page</a>
      <aside className="noprint sticky top-0 flex h-dvh w-[246px] flex-none flex-col gap-1.5 py-3 pr-3 pl-3.5 max-md:hidden">
        <Switcher />
        <button type="button" onClick={() => openFinder(true)} className="flex min-h-[40px] items-center gap-2.5 rounded-xl bg-sheet/60 px-2.5 text-mute hover:bg-sheet"><Search size={18} aria-hidden />Search<kbd className="ml-auto font-sans text-[12.5px] text-faint">Ctrl K</kbd></button>
        <nav aria-label="Pages" className="-mx-1 mt-1 flex-1 overflow-y-auto px-1 [scrollbar-width:thin]">
          {pagesFor(s, scope).map((p, i, l) => <Link key={p.path} href={p.path} onPointerEnter={SOON[p.path]} aria-current={p.path === path ? 'page' : undefined} className={cx('flex min-h-[35px] items-center gap-[11px] rounded-[10px] px-2.5 whitespace-nowrap', i > 0 && l[i - 1].group !== p.group && 'mt-2.5', p.path === path ? 'bg-sheet font-semibold shadow-[0_1px_2px_rgb(15_28_24/.14)]' : 'hover:bg-hue/11')}><p.icon size={18} strokeWidth={1.75} aria-hidden className={cx('flex-none', p.path === path ? 'text-accent-text' : 'text-mute')} />{p.name}{p.path === '/dues' && late > 0 && <span className="ml-auto grid h-[21px] min-w-[21px] place-items-center rounded-full bg-bad/14 px-1.5 text-[13px] font-semibold text-bad" aria-label={`${late} overdue`}>{late}</span>}</Link>)}
        </nav>
        <div className="flex items-center gap-2 pl-2.5"><span className="min-w-0 flex-1 truncate text-sm text-mute">{s.user.name || s.user.email}</span><ThemeButton /></div>
      </aside>
      <div ref={sheet} className="sheet-body min-w-0 flex-1 max-md:bg-transparent! md:sticky md:top-2.5 md:my-2.5 md:mr-2.5 md:h-[calc(100dvh-20px)] md:overflow-y-auto md:rounded-[22px] md:[scrollbar-width:thin]">
        <header className="noprint sticky top-0 z-25 flex items-center gap-1 bg-frame px-3 pt-[calc(8px+env(safe-area-inset-top))] pb-2 md:z-20 md:gap-3 md:bg-sheet md:px-[30px] md:pt-4 md:pb-3">
          <div className="min-w-0 flex-1 md:hidden"><Switcher compact /></div>
          <h1 className="whitespace-nowrap max-md:sr-only">{title}</h1>
          {one && page?.scoped && <button type="button" onClick={() => setScope(null)} className="flex min-h-[34px] items-center gap-[7px] rounded-full bg-wash pr-2 pl-[5px] text-[15px] font-medium max-md:hidden"><Tile id={one.id} size="s" />{one.name}<span className="sr-only">, show all businesses</span><X size={15} className="text-mute" aria-hidden /></button>}
          <span className="flex-1 max-md:hidden" />
          {stale && <button type="button" className="btn btn-sm btn-ghost text-warn" onClick={() => refresh()}><CloudOff size={17} aria-hidden /><span className="max-xs:sr-only">Not up to date</span></button>}
          <button type="button" className="btn btn-ghost btn-icon md:hidden" aria-label="Search" onClick={() => openFinder(true)}><Search size={21} aria-hidden /></button><ThemeButton className="md:hidden" />
          <button type="button" className="btn btn-primary max-md:hidden" onClick={() => openFinder()}><Plus size={18} aria-hidden />New entry</button>
        </header>
        <main id="main" tabIndex={-1} className="min-h-[calc(100dvh-68px)] rounded-t-[22px] bg-sheet px-[18px] pt-5 pb-[calc(118px+env(safe-area-inset-bottom))] outline-none md:min-h-0 md:max-w-[1680px] md:rounded-none md:px-[30px] md:pt-2 md:pb-14">
          {path !== '/' && path !== '/invoice' && <h1 aria-hidden className="mb-4 md:hidden">{title}</h1>}
          <div key={path + (scope ?? 'all')} className="animate-page">{children}</div>
        </main>
      </div>
      <nav aria-label="Main" className="noprint fixed inset-x-3 bottom-[calc(10px+env(safe-area-inset-bottom))] z-30 grid grid-cols-5 rounded-3xl bg-raise p-1.5 shadow-float md:hidden">
        {tab('/', 'Home', PAGES[0].icon, path === '/')}{tab('/records', 'Records', PAGES[1].icon, path === '/records')}
        <button type="button" aria-label="New entry" onClick={() => openFinder()} className="mx-1 grid place-items-center rounded-[18px] bg-accent text-accent-ink active:scale-[.97]"><Plus size={26} aria-hidden /></button>
        {tab('/profit', 'Profit', PAGES[2].icon, path === '/profit')}{tab('/more', 'More', Ellipsis, !tabs.includes(path))}
      </nav>
    </div>
  );
}

const Middle = ({ children, style }: { children: ReactNode; style?: CSSProperties }) => <div className="grid min-h-dvh place-items-center p-3" style={style}><div className="w-full max-w-[420px] rounded-[26px] bg-sheet p-8 shadow-float">{children}</div></div>;
export function Shell({ children }: { children: ReactNode }) {
  const phase = useStore((s) => s.phase), error = useStore((s) => s.error), first = useStore((s) => s.phase === 'ready' && !s.snap!.settings.company_name);
  useEffect(() => {
    if (configured) start();
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);
  let view: ReactNode;
  if (!configured) view = <Middle><h2>Connect the database</h2><p className="mt-2 text-mute">This copy has no Supabase address yet. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_KEY, then build again. The steps are in README.md.</p></Middle>;
  else if (phase === 'login') view = <Login />;
  else if (phase === 'recovery') view = <NewPassword />;
  else if (phase === 'denied') view = <Middle><h2>No access</h2><p className="mt-2 mb-5 text-mute">{error}</p><button className="btn btn-primary w-full" onClick={() => signOut()}>Sign in with another login</button></Middle>;
  else if (phase === 'failed') view = <Middle><h2>The books did not open</h2><p className="mt-2 mb-5 text-mute">{error}</p><button className="btn btn-primary w-full" onClick={() => refresh()}>Try again</button></Middle>;
  else if (first) view = <FirstRun />;
  else if (phase === 'ready') view = <Books>{children}</Books>;
  else view = <div className="md:flex"><div className="w-[246px] flex-none max-md:hidden" /><div className="mt-[68px] min-h-[calc(100dvh-68px)] flex-1 rounded-t-[22px] bg-sheet p-6 md:m-2.5 md:ml-0 md:min-h-[calc(100dvh-20px)] md:rounded-[22px]"><Waiting rows={5} /></div></div>;
  return <><Colours />{view}<Panels /><Toast /></>;
}
