'use client';
// Money in above the line, money out below it, profit as the line. Tap a month to open it.
import { useEffect, useRef, useState } from 'react';
import { brief, longMonth, money, MONTHS } from '@/lib/format';
import type { Month } from '@/lib/derive';
import { cx } from './ui';

function nice(v: number) { if (!v) return 0; const m = Math.pow(10, Math.floor(Math.log10(v))); return ([1, 1.5, 2, 3, 4, 5, 6, 8, 10].find((k) => k * m >= v * 0.999) || 10) * m; }
export function FlowChart({ series, chosen, pick }: { series: Month[]; chosen: number; pick: (i: number) => void }) {
  const box = useRef<HTMLDivElement>(null), [W, setW] = useState(640), [tip, setTip] = useState<number | null>(null), H = 232;
  useEffect(() => { const o = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width)))); o.observe(box.current!); return () => o.disconnect(); }, []);
  const left = 44, bottom = 26, top = 8;
  let hi = nice(Math.max(...series.map((s) => Math.max(s.income, s.profit, 0)))), lo = nice(Math.max(...series.map((s) => Math.max(s.expense, -s.profit, 0))));
  const none = !hi && !lo; if (none) hi = lo = 1;
  const h = H - top - bottom, y = (v: number) => top + (h * (hi - v)) / (hi + lo), zero = y(0), slot = (W - left) / series.length, bw = Math.min(24, slot * 0.42), mid = (i: number) => left + slot * i + slot / 2;
  const bar = (x: number, from: number, to: number) => { const len = Math.abs(to - from); if (len < 1.5) return ''; const r = Math.min(5, len), d = to < from ? 1 : -1; return `M${x} ${from}V${to + d * r}Q${x} ${to} ${x + r} ${to}H${x + bw - r}Q${x + bw} ${to} ${x + bw} ${to + d * r}V${from}z`; };
  const pts = series.map((s, i) => ({ s, x: mid(i), y: y(s.profit) })).filter((p) => p.s.income || p.s.expense), t = tip === null ? null : series[tip];
  return (
    <div ref={box} className="relative h-[232px]">
      <svg viewBox={`0 0 ${W} ${H}`} className="block size-full" role="group" aria-label="Earned, spent and profit by month. Choose a month to see it.">
        <rect x={left + slot * chosen + 3} width={slot - 6} height={H} rx={10} fill="var(--wash)" />
        {!none && [hi, -lo].map((v) => v !== 0 && Math.abs(y(v) - zero) > 16 && <g key={v}><line x1={left} x2={W} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x={left - 10} y={y(v) + 5} textAnchor="end" fill="var(--mute)" fontSize={13.5}>{brief(Math.abs(v))}</text></g>)}
        <line x1={left} x2={W} y1={zero} y2={zero} stroke="var(--field)" /><text x={left - 10} y={zero + 5} textAnchor="end" fill="var(--mute)" fontSize={13.5}>0</text>
        {series.map((s, i) => <g key={s.month}><path d={bar(mid(i) - bw / 2, zero - 1, y(s.income))} fill="var(--hue)" /><path d={bar(mid(i) - bw / 2, zero + 1, y(-s.expense))} fill="var(--out)" /><text x={mid(i)} y={H - 8} textAnchor="middle" fontSize={13.5} fill={i === chosen ? 'var(--ink)' : 'var(--mute)'} fontWeight={i === chosen ? 650 : 400}>{MONTHS[Number(s.month.slice(5)) - 1].slice(0, 3)}</text></g>)}
        {pts.length > 1 && <path d={'M' + pts.map((p) => `${p.x} ${p.y}`).join('L')} fill="none" stroke="var(--ink)" strokeWidth={2} strokeLinejoin="round" />}
        {pts.map((p) => <circle key={p.s.month} cx={p.x} cy={p.y} r={4.5} fill="var(--ink)" stroke="var(--sheet)" strokeWidth={2} />)}
        {series.map((s, i) => <rect key={s.month} x={left + slot * i + 3} width={slot - 6} height={H} rx={10} fill="transparent" className="cursor-pointer hover:fill-ink/4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-text" role="button" tabIndex={0} aria-pressed={i === chosen} aria-label={`${longMonth(s.month)}: earned ${money(s.income)}, spent ${money(s.expense)}, profit ${money(s.profit)}`}
          onClick={() => pick(i)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(i); } }} onPointerEnter={(e) => { if (e.pointerType !== 'touch') setTip(i); }} onPointerLeave={() => setTip(null)} />)}
      </svg>
      {t && tip !== null && <div className={cx('pointer-events-none absolute top-2 z-10 min-w-[180px] rounded-xl bg-ink px-3.5 py-2.5 text-[15px] text-sheet shadow-float')} style={mid(tip) > W / 2 ? { right: W - (mid(tip) - slot / 2) + 4 } : { left: mid(tip) + slot / 2 + 4 }}><strong>{longMonth(t.month)}</strong>{([['Earned', t.income], ['Spent', t.expense], ['Profit', t.profit]] as const).map(([k, v]) => <div key={k} className="mt-[3px] flex justify-between gap-5"><span>{k}</span><b className="num">{money(v)}</b></div>)}</div>}
    </div>
  );
}
