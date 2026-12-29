'use client';
import type { OwnerStanding } from '@/lib/derive';
import { money } from '@/lib/format';
import { cx, Pill } from './ui';
import { openEntry } from './entries';
export function OwnerCards({ owners, buttons }: { owners: OwnerStanding[]; buttons?: boolean }) {
  return <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,290px),1fr))] gap-[18px]">{owners.map((o) => <section key={o.id} className="keep rounded-[18px] bg-fill p-6">
    <div className="mb-4 flex items-center justify-between"><h2>{o.name}</h2><Pill>{o.share}% share</Pill></div>
    <dl className="grid grid-cols-[1fr_auto] gap-y-2.5">{([['Put in', o.put_in], ['Share of profit', o.profit], ['Took out', -o.took]] as const).map(([k, v]) => <div key={k} className="contents"><dt className="text-mute">{k}</dt><dd className="num text-right font-medium">{money(v)}</dd></div>)}<dt className="mt-1 border-t-[1.5px] border-ink pt-3 font-semibold">Has in the company</dt><dd className={cx('figure mt-1 border-t-[1.5px] border-ink pt-3 text-right text-2xl', o.balance < 0 && 'text-bad')}>{money(o.balance)}</dd></dl>
    {buttons && <div className="noprint mt-5 flex gap-2"><button className="btn btn-sm bg-raise" onClick={() => openEntry('owner_add', { owner: o.id })}>Added money</button><button className="btn btn-sm bg-raise" onClick={() => openEntry('owner_take', { owner: o.id })}>Took money</button></div>}
  </section>)}</div>;
}
