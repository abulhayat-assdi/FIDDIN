'use client';
import { Plus, Users } from 'lucide-react';
import { useScope, useSnap } from '@/lib/store';
import { inScope } from '@/lib/derive';
import { money } from '@/lib/format';
import { cx, Empty, Lead, Row, Tile, Toolbar } from '@/components/ui';
import { editStaff } from '@/components/editors';
import { openEntry } from '@/components/entries';

export default function Staff() {
  const s = useSnap(), scope = useScope(), list = s.employees.filter(inScope(scope)), on = list.filter((e) => e.active), name = (id: number) => s.businesses.find((b) => b.id === id)?.name || '';
  return <>
    <Toolbar><Lead>{on.length ? `${on.length} ${on.length === 1 ? 'person' : 'people'}, ${money(on.reduce((t, e) => t + e.salary, 0))} in salaries each month.` : 'People you pay a salary to.'}</Lead><button className="btn md:ml-auto" onClick={() => editStaff(null)}><Plus size={18} aria-hidden />Add staff member</button></Toolbar>
    {list.length ? <ul>{list.map((e) => <Row key={e.id} className="py-1.5" onClick={() => editStaff(e)} lead={<Tile id={e.business_id} />} title={e.name} sub={[e.designation, name(e.business_id)].filter(Boolean).join(', ')} end={<><span className="num font-semibold">{money(e.salary)}</span><small className={cx('block text-sm', e.advance ? 'text-warn' : 'text-mute')}>{!e.active ? 'left' : e.advance ? `${money(e.advance)} advance` : 'a month'}</small></>}>{e.active && <span className="flex gap-2 max-md:mb-1.5 max-md:w-full max-md:pl-[46px]"><button className="btn btn-sm" onClick={() => openEntry('salary', { staff: e.id })}>Pay salary</button><button className="btn btn-sm" onClick={() => openEntry('salary_advance', { staff: e.id })}>Advance</button></span>}</Row>)}</ul> : <Empty icon={Users}>No staff yet. Add someone to pay salaries and track advances.</Empty>}
  </>;
}
