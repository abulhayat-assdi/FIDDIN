'use client';
import type { Standing } from '@/lib/derive';
import { money } from '@/lib/format';
import { cx, Pill } from './ui';
import { openEntry } from './entries';
export function OwnerCards({ owners, buttons, business }: { owners: Standing[]; buttons?: boolean; business?: number }) {
  return <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,290px),1fr))] gap-[18px]">{owners.map((o) => { const head = o.owner_id === null; return <section key={o.owner_id ?? 'head'} className="keep rounded-[18px] bg-fill p-6">
    <div className="mb-4 flex items-center justify-between gap-2"><h2 className="min-w-0 truncate">{o.name}</h2><Pill>{o.share ? `${o.share}% share` : 'No share'}</Pill></div>
    <dl className="grid grid-cols-[1fr_auto] gap-y-2.5">{([[head ? 'Sent to it' : 'Put in', o.put_in], ['Share of profit', o.profit], [head ? 'Got back as profit' : 'Took out', -o.took]] as const).map(([k, v]) => <div key={k} className="contents"><dt className="text-mute">{k}</dt><dd className="num text-right font-medium">{money(v)}</dd></div>)}<dt className="mt-1 border-t-[1.5px] border-ink pt-3 font-semibold">{business ? 'Has in it now' : 'Has in the company'}</dt><dd className={cx('figure mt-1 border-t-[1.5px] border-ink pt-3 text-right text-2xl', o.balance < 0 && 'text-bad')}>{money(o.balance)}</dd></dl>
    {(o.salary > 0 || o.paid > 0) && <p className="mt-3 text-sm text-mute">{o.salary > 0 && `${o.salary}% of profit as salary. `}{o.paid > 0 && `${money(o.paid)} paid as salary so far.`}</p>}
    {buttons && <div className="noprint mt-5 flex flex-wrap gap-2">{head ? <button className="btn btn-sm bg-raise" onClick={() => openEntry('business_transfer', { to: business })}>Send money</button> : <><button className="btn btn-sm bg-raise" onClick={() => openEntry('owner_add', { owner: o.owner_id! })}>Added money</button><button className="btn btn-sm bg-raise" onClick={() => openEntry('owner_take', { owner: o.owner_id! })}>Took money</button></>}</div>}
  </section>; })}</div>;
}
