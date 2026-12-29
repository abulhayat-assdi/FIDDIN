'use client';
// What the screens show. One snapshot for the whole app, plus a small cache for the lists.
// Every save raises the version number, so a cached list with the same version is known to be fresh
// and needs no request at all.
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ApiError, auth, read, write, type Saved } from './api';
import { keep, load, wipe } from './disk';
import { shiftMonth, style } from './format';
import type { Payload, Snapshot } from './types';

type Phase = 'start' | 'login' | 'recovery' | 'ready' | 'denied' | 'failed';
export type Look = 'auto' | 'light' | 'dark';
type State = { phase: Phase; snap: Snapshot | null; error: string; stale: boolean; scope: number | null | undefined; dark: boolean; look: Look; month: string; toast: { id: number; text: string; bad: boolean; busy?: boolean } | null };
let state: State = { phase: 'start', snap: null, error: '', stale: false, scope: undefined, dark: false, look: 'auto', month: '', toast: null };
const listeners = new Set<() => void>();
const START = state;
export const getScope = () => state.scope ?? null;
function set(next: Partial<State>) { state = { ...state, ...next }; listeners.forEach((f) => f()); }
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const useStore = <T,>(pick: (s: State) => T): T => useSyncExternalStore(subscribe, () => pick(state), () => pick(START));
export const useSnap = () => useStore((s) => s.snap)!;
/** The business on screen. Null is all of them; the head office comes first when the app opens. */
export const useScope = () => useStore((s) => s.scope ?? null);
/** Pages about goods and sales: the head office trades in nothing itself, so there it sees every business. */
export const useTradeScope = () => useStore((s) => (s.scope == null || (s.snap?.businesses.find((b) => b.id === s.scope)?.head_office && !s.snap.products.some((p) => p.business_id === s.scope)) ? null : s.scope));
export const getSnap = () => state.snap!;

function accept(snap: Snapshot, fresh: boolean) {
  // The copy kept on the phone may be from an older version of the app.
  snap.subscriptions ??= []; snap.shares ??= []; snap.stakes ??= []; snap.profits ??= []; snap.funds ??= []; snap.paid ??= []; snap.loan_paid ??= [];
  for (const a of snap.agreements) { a.charge_pct ??= 0; a.back_pct ??= 0; } for (const e of snap.employees) e.profit_pct ??= 0;
  style.currency = snap.settings.currency; style.lakh = snap.settings.number_style === 'lakh';
  const scope = state.scope === null || snap.businesses.some((b) => b.id === state.scope && b.active) ? state.scope : snap.businesses.find((b) => b.head_office)?.id ?? null;
  set({ snap, phase: 'ready', error: '', stale: !fresh, scope });
  if (fresh) keep('snapshot', snap);
}

export function setScope(id: number | null) { set({ scope: id }); try { sessionStorage.setItem('scope', String(id ?? 'all')); } catch {} }
/** The month on screen, the same on every page that shows one. */
export const useMonth = () => { const s = useSnap(), m = useStore((x) => x.month), now = s.today.slice(0, 7); return m && m >= shiftMonth(now, -11) && m <= now ? m : now; };
export const setMonth = (month: string) => set({ month });
const night = () => matchMedia('(prefers-color-scheme: dark)');
/** Light, dark, or whatever the phone is set to. */
export function setLook(look: Look, save = true) {
  const dark = look === 'auto' ? night().matches : look === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  if (save) try { if (look === 'auto') localStorage.removeItem('theme'); else localStorage.setItem('theme', look); } catch {}
  set({ dark, look });
}

let toastId = 0;
/** "busy" stays until the next message takes its place. */
export function toast(text: string, bad = false, busy = false) {
  const id = ++toastId; set({ toast: { id, text, bad, busy } });
  if (busy) return;
  setTimeout(() => { if (state.toast?.id === id) set({ toast: null }); }, bad ? 6500 : 2800);
}
export const problem = (e: unknown) => (e instanceof Error ? e.message : String(e));

let busy: Promise<void> | null = null;
export function refresh(): Promise<void> {
  return (busy ??= read<Snapshot>('snapshot').then((s) => { if (!state.snap || s.version >= state.snap.version) accept(s, true); }, (e) => {
    if (e instanceof ApiError && e.code === '42501') { wipe(); set({ phase: 'denied', snap: null, error: e.message }); }
    else if (e instanceof ApiError && e.code === 'signed-out') set({ phase: 'login' });
    else if (state.snap) set({ stale: true }); else set({ phase: 'failed', error: problem(e) });
  }).finally(() => { busy = null; }));
}
let looked = 0;
/** Cheap check for something saved on another phone or computer. */
async function look() {
  if (state.phase !== 'ready' || document.hidden || Date.now() - looked < 4000) return;
  looked = Date.now();
  try {
    const v = await read<number>('version');
    if (v !== state.snap?.version || state.stale) await refresh();
  } catch { if (!state.stale) set({ stale: true }); }
}

let started = false;
export function start() {
  if (started) return;
  started = true;
  let theme = ''; try { theme = localStorage.getItem('theme') || ''; const sc = sessionStorage.getItem('scope'); if (sc) set({ scope: sc === 'all' ? null : Number(sc) }); } catch {}
  setLook(theme === 'dark' || theme === 'light' ? theme : 'auto', false);
  night().addEventListener('change', () => { if (state.look === 'auto') setLook('auto', false); });
  auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') return set({ phase: 'recovery' });
    if (event === 'SIGNED_OUT') { cache.clear(); wipe(); return set({ phase: 'login', snap: null, scope: undefined }); }
    if (event === 'INITIAL_SESSION' && !session) return set({ phase: 'login' });
    if ((event === 'INITIAL_SESSION' || event === 'SIGNED_IN') && session && state.phase !== 'recovery' && !state.snap) {
      // The saved copy goes on screen first; the live numbers replace it a moment later.
      load<Snapshot>('snapshot').then((old) => { if (!state.snap && old?.user.id === session.user.id) accept(old, false); });
      setTimeout(refresh, 0);
    }
  });
  document.addEventListener('visibilitychange', look); window.addEventListener('focus', look); window.addEventListener('online', look);
  setInterval(look, 45000);
}
export async function signOut() { await auth.signOut({ scope: 'local' }); cache.clear(); await wipe(); set({ phase: 'login', snap: null, scope: undefined }); }
export const enter = () => { set({ phase: 'start' }); return refresh(); };

export const newId = () => crypto.randomUUID();
let saving = 0;
/** Asks before the page closes on an entry that is still on its way. */
const wait = (e: BeforeUnloadEvent) => e.preventDefault();
export async function save<T = Record<string, never>>(name: string, p: Payload, request: string): Promise<T> {
  if (!saving++) window.addEventListener('beforeunload', wait);
  try {
    const r: Saved<T> = await write<T>(name, p, request);
    if (!state.snap || r.data.version >= state.snap.version) accept(r.data, true);
    return r.result;
  } finally { if (!--saving) window.removeEventListener('beforeunload', wait); }
}

type Cached = { data: unknown; version: number; day: string };
const cache = new Map<string, Cached>();
/** Reads a list. Shows what is known at once and asks again only when something was saved since. */
export function useRead<T>(name: string, p: Payload, options: { skip?: boolean; first?: T } = {}) {
  const version = useStore((s) => s.snap?.version ?? 0), today = useStore((s) => s.snap?.today ?? '');
  const key = name + JSON.stringify(p), params = useMemo(() => JSON.parse(key.slice(name.length)) as Payload, [key, name]);
  const [, redraw] = useState(0), [failed, setFailed] = useState<{ key: string; text: string } | null>(null);
  const hit = cache.get(key);
  const fetchIt = useCallback(() => {
    let live = true;
    read<T>(name, params).then((data) => {
      if (cache.size > 60) cache.delete(cache.keys().next().value!);
      cache.set(key, { data, version, day: today });
      if (live) { setFailed(null); redraw((n) => n + 1); }
    }, (e) => { if (live) setFailed({ key, text: problem(e) }); });
    return () => { live = false; };
  }, [name, params, key, version, today]);
  useEffect(() => {
    if (options.skip) return;
    const c = cache.get(key);
    if (c && c.version === version && c.day === today) return;
    return fetchIt();
  }, [key, version, today, fetchIt, options.skip]);
  return { data: (hit?.data as T | undefined) ?? options.first, error: failed?.key === key ? failed.text : '', fresh: hit?.version === version, again: fetchIt };
}
/** Fills the cache before a screen is opened. */
export function warm(name: string, p: Payload) {
  const key = name + JSON.stringify(p), s = state.snap;
  if (!s || cache.get(key)?.version === s.version) return;
  read(name, p).then((data) => cache.set(key, { data, version: s.version, day: s.today })).catch(() => {});
}
