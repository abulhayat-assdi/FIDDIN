'use client';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from 'lucide-react';
import { useScope, useSnap } from '@/lib/store';
import { headOffice } from '@/lib/derive';
import { dayName, kindName } from '@/lib/format';
import type { Entry } from '@/lib/types';
import { Mark, Money, Row, Tile } from './ui';
import { showEntry } from './editors';
export const flowOf = (e: Entry) => (e.cash > 0 ? 'in' : e.cash < 0 ? 'out' : 'none');
export function EntryRow({ e, day }: { e: Entry; day?: boolean }) {
  const s = useSnap(), scope = useScope(), flow = flowOf(e);
  return <Row onClick={() => showEntry(e)} className={e.void ? 'line-through opacity-60' : ''} lead={<Mark icon={flow === 'in' ? ArrowDownLeft : flow === 'out' ? ArrowUpRight : ArrowLeftRight} tone={flow === 'in' ? 'good' : undefined} />} title={kindName(e.kind)} sub={[day && dayName(e.day, s.today), ...e.parts.slice(0, 3), e.note].filter(Boolean).join(', ')}
    end={<span className="flex items-center gap-2.5"><Money v={e.amount} flow={e.void ? undefined : flow} />{(scope === null || scope === headOffice(s)) && e.businesses.map((b) => <Tile key={b} id={b} size="s" />)}</span>} />;
}
