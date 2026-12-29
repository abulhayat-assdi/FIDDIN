'use client';
import { Laptop, Plus } from 'lucide-react';
import { useScope, useSnap } from '@/lib/store';
import { inScope } from '@/lib/derive';
import { money, niceDay } from '@/lib/format';
import { cx, Empty, Lead, Row, Tile, Toolbar } from '@/components/ui';
import { editAsset } from '@/components/editors';
import { openEntry } from '@/components/entries';

export default function Equipment() {
  const s = useSnap(), scope = useScope(), list = s.assets.filter(inScope(scope));
  return <>
    <Toolbar><Lead>Computers, furniture, machines and other things the company owns.</Lead><button className="btn md:ml-auto" onClick={() => openEntry('asset_buy')}><Plus size={18} aria-hidden />Add equipment</button></Toolbar>
    {list.length ? <ul>{list.map((a) => <Row key={a.id} className={a.status === 'Gone' ? 'opacity-60' : ''} onClick={() => editAsset(a)} lead={<Tile id={a.business_id} />} title={a.name} sub={[a.category, a.keeper, a.place].filter(Boolean).join(', ') || niceDay(a.bought_on)} end={<><span className="num font-semibold">{money(a.cost)}</span><small className={cx('block text-sm', a.status === 'Damaged' ? 'text-bad' : 'text-mute')}>{a.status}</small></>} />)}</ul> : <Empty icon={Laptop}>Nothing added yet.</Empty>}
  </>;
}
