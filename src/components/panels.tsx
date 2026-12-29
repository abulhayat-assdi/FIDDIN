'use client';
// Side panels and questions, opened from anywhere. The phone's Back button closes them like an app.
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { Confirm, type Ask } from './ui';

type State = { panel: ReactNode; id: number; ask: Ask | null };
let state: State = { panel: null, id: 0, ask: null };
const NONE = state, listeners = new Set<() => void>();
const set = (s: Partial<State>) => { state = { ...state, ...s }; listeners.forEach((f) => f()); };
let dirty = false, inHistory = false;
export const setDirty = (v: boolean) => { dirty = v; };

export function show(panel: ReactNode) {
  dirty = false;
  if (!inHistory) { inHistory = true; window.history.pushState(null, '', window.location.href); }
  set({ panel, id: state.id + 1 });
}
function drop() { dirty = false; set({ panel: null, ask: null }); }
/** Closes without asking, after a save. */
export function hide() { drop(); if (inHistory) { inHistory = false; window.history.back(); } }
/** Closes from the X, the backdrop or Escape. Asks first when something was typed. */
export function leave(then: () => void = hide) {
  if (!dirty) return then();
  askFirst({ text: 'Leave without saving what you typed?', yes: 'Leave', no: 'Keep typing', run: () => { dirty = false; setTimeout(then); } });
}
export const askFirst = (ask: Ask) => set({ ask });
export const isOpen = () => !!state.panel;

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
  return <><Fragment key={s.id}>{s.panel}</Fragment>{s.ask && <Confirm ask={s.ask} close={() => set({ ask: null })} />}</>;
}
