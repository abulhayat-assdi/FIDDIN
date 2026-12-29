'use client';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { setMonth, useMonth, useSnap } from '@/lib/store';
import { longMonth, shiftMonth } from '@/lib/format';
/** Month before, month after. Every page that has it shows the same month. */
export function MonthNav({ children }: { children?: React.ReactNode }) {
  const s = useSnap(), month = useMonth(), now = s.today.slice(0, 7), first = shiftMonth(now, -11);
  return <div className="noprint mb-4 flex flex-wrap items-center gap-x-3 gap-y-2.5"><div className="-ml-2.5 flex items-center"><button className="btn btn-ghost btn-icon disabled:opacity-30!" aria-label="Month before" disabled={month <= first} onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={18} aria-hidden /></button><h2 className="min-w-[150px] text-center text-lg" aria-live="polite">{longMonth(month)}</h2><button className="btn btn-ghost btn-icon disabled:opacity-30!" aria-label="Month after" disabled={month >= now} onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={18} aria-hidden /></button></div>{children}</div>;
}
