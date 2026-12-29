'use client';
// Side panels and questions, opened from anywhere. The phone's Back button closes them like an app.
// A form can step aside while its entry is being saved: it stays alive, and comes back as it was if the save fails.
import { useRouter } from 'next/navigation';
import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { Confirm, Place, type Ask, type Where } from './ui';

type Item = { id: number; node: ReactNode; where: Where; failed?: boolean };
type State = { items: Item[]; ask: Ask | null };
let state: State = { items: [], ask: null }, count = 0;
const NONE = state, listeners = new Set<() => void>(), OUT = 210;
const set = (s: Partial<State>) => { state = { ...state, ...s }; listeners.forEach((f) => f()); };
const put = (id: number, next: Partial<Item>) => set({ items: state.items.map((i) => (i.id === id ? { ...i, ...next } : i)) });
const remove = (id: number) => set({ items: state.items.filter((i) => i.id !== id) });
const current = () => state.items.find((i) => i.where === 'open');
let dirty = false, inHistory = false;
export const setDirty = (v: boolean) => { dirty = v; };
const enter = () => { if (!inHistory) { inHistory = true; window.history.pushState(null, '', window.location.href); } };

export function show(panel: ReactNode) {
  dirty = false; enter();
  set({ items: [...state.items.filter((i) => i.where === 'aside'), { id: ++count, node: panel, where: 'open' }] });
}
function drop() {
  const now = current(); dirty = false;
  if (now) { put(now.id, { where: 'leaving' }); setTimeout(() => remove(now.id), OUT); }
  if (state.ask) set({ ask: null });
  const back = state.items.find((i) => i.failed);
  if (back) setTimeout(() => { if (!current()) bring(back.id); }, OUT + 60);
}
function bring(id: number) { enter(); dirty = true; put(id, { where: 'open', failed: false }); }
/** Closes without asking, after a save. */
export function hide() { drop(); if (inHistory) { inHistory = false; window.history.back(); } }
/** Closes from the X, the backdrop or Escape. Asks first when something was typed. */
export function leave(then: () => void = hide) {
  if (!dirty) return then();
  askFirst({ text: 'Leave without saving what you typed?', yes: 'Leave', no: 'Keep typing', run: () => { dirty = false; setTimeout(then); } });
}
/** Puts the open form out of sight while it saves, so the next thing can start at once. */
export function stepAside() {
  const now = current(), page = window.location.href;
  if (!now) return { done: () => {}, failed: () => {} };
  dirty = false; put(now.id, { where: 'aside' });
  return {
    done: () => { remove(now.id); if (inHistory && !current()) { inHistory = false; if (window.location.href === page) window.history.back(); } },
    failed: () => { if (current()) put(now.id, { failed: true }); else bring(now.id); },
  };
}
export const askFirst = (ask: Ask) => set({ ask });
export const isOpen = () => !!current();

/** Moves to another page. An open panel's place in the history is reused, so Back works as expected. */
export function useGo() {
  const router = useRouter();
  return (path: string) => {
    if (inHistory) { inHistory = false; drop(); router.replace(path); } else router.push(path);
  };
}
export function Panels() {
  const s = useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => state, () => NONE);
  useEffect(() => {
    const pop = () => {
      if (!inHistory) return;
      if (dirty) { window.history.pushState(null, '', window.location.href); return leave(); }
      inHistory = false; drop();
    };
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);
  return <>{s.items.map((i) => <Place.Provider key={i.id} value={i.where}>{i.node}</Place.Provider>)}{s.ask && <Confirm ask={s.ask} close={() => set({ ask: null })} />}</>;
}
