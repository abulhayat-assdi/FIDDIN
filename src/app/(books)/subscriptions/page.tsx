'use client';
import { Plus, Repeat } from 'lucide-react';
import { useTradeScope, useSnap } from '@/lib/store';
import { subscriptionMonths } from '@/lib/derive';
import { longMonth, money, qty } from '@/lib/format';
import { cx, Empty, Meter, Row, Tile, Toolbar, useColour } from '@/components/ui';
import { openEntry } from '@/components/entries';
import { useGo } from '@/components/panels';

export default function Subscriptions() {
  const s = useSnap(), scope = useTradeScope(), c = useColour(), go = useGo(), months = subscriptionMonths(s, scope), now = months[0], before = months[1], most = Math.max(1, ...months.map((m) => m.users));
  const each = (amount: number, users: number) => money(Math.round(amount / users)), diff = now && before ? now.users - before.users : 0;
  const add = <button className="btn btn-primary max-md:w-full" onClick={() => openEntry('subscription')}><Plus size={18} aria-hidden />Add subscription income</button>;
  if (!now) return <Empty icon={Repeat} action={add}>For a business that people pay every month. Enter how many users paid and how much each, and the total is worked out for you.</Empty>;
  return <>
    <Toolbar>{add}</Toolbar>
    <h2 className="text-lg">{longMonth(now.month)}</h2>
    <dl className="mt-3 mb-9 grid grid-cols-3 gap-x-3 md:flex md:gap-x-14">{([['Users', qty(now.users), diff ? `${qty(Math.abs(diff))} ${diff > 0 ? 'more' : 'fewer'} than ${longMonth(before.month).split(' ')[0]}` : ''], ['Each pays', each(now.amount, now.users), now.plans.length > 1 ? 'on average' : ''], ['Came in', money(now.amount), '']] as const).map(([k, v, note]) => <div key={k}><dt className="text-[15px] text-mute">{k}</dt><dd className="mt-1"><span className="figure text-[clamp(18px,6vw,32px)]">{v}</span>{note && <small className="mt-1 block text-sm leading-tight text-mute">{note}</small>}</dd></div>)}</dl>
    <h3 className="mb-1">Every month</h3>
    <ul>{months.map((m) => <Row key={m.month} onClick={() => go('/records?account=4050')} lead={scope === null && m.businesses.length === 1 ? <Tile id={m.businesses[0]} /> : undefined} title={longMonth(m.month)}
      sub={m.plans.map((p) => `${p.plan ? p.plan + ' ' : ''}${qty(p.users)} at ${each(p.amount, p.users)}`).join(', ')} end={<><span className="num font-semibold">{money(m.amount)}</span><small className="block text-sm text-mute">{qty(m.users)} {m.users === 1 ? 'user' : 'users'}</small></>}><Meter className={cx('mb-2 w-full')} part={m.users / most} color={c.of(m.businesses.length === 1 ? m.businesses[0] : scope)} /></Row>)}</ul>
  </>;
}
