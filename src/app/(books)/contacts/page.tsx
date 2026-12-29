'use client';
import { useState } from 'react';
import { ContactRound, Plus, Search } from 'lucide-react';
import { useSnap } from '@/lib/store';
import { money } from '@/lib/format';
import { Empty, Pill, Row, Seg, Toolbar } from '@/components/ui';
import { editContact, showContact } from '@/components/editors';

export default function Contacts() {
  const s = useSnap(), [q, setQ] = useState(''), [type, setType] = useState(''), [show, setShow] = useState(100), k = q.trim().toLowerCase();
  const due = new Map<number, number>(); for (const d of s.dues) due.set(d.party_id, (due.get(d.party_id) || 0) + (d.account_id === 1100 ? d.amount : -d.amount));
  const list = s.parties.filter((p) => (!type || p.type === type) && `${p.name} ${p.phone} ${p.note}`.toLowerCase().includes(k));
  return <>
    <Toolbar><div className="relative w-full md:order-2 md:max-w-[420px] md:flex-1"><Search size={18} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-faint" aria-hidden /><input type="search" className="input quiet pl-10!" aria-label="Search contacts" placeholder="Search a name or phone" value={q} onChange={(e) => setQ(e.target.value)} /></div><Seg label="Show" value={type} onChange={setType} items={[['', 'All'], ['Customer', 'Customers'], ['Supplier', 'Suppliers']]} /><button className="btn max-md:flex-1 md:order-3 md:ml-auto" onClick={() => editContact(null)}><Plus size={18} aria-hidden />Add</button></Toolbar>
    {list.length ? <ul>{list.slice(0, show).map((p) => { const d = due.get(p.id) || 0; return <Row key={p.id} onClick={() => showContact(p.id)} lead={<span aria-hidden className="grid size-[34px] flex-none place-items-center rounded-[10px] bg-fill font-semibold text-mute">{p.name.slice(0, 1).toUpperCase()}</span>} title={p.name} sub={[p.phone, p.note].filter(Boolean).join(', ') || 'No phone yet'} end={d ? <><span className="num font-semibold">{money(Math.abs(d))}</span><small className="block text-sm text-mute">{d > 0 ? 'owes you' : 'you owe'}</small></> : <Pill>{p.type}</Pill>} />; })}</ul> : <Empty icon={ContactRound}>{s.parties.length ? 'No contact matches.' : 'Customers and suppliers appear here once you use their name in an entry.'}</Empty>}
    {list.length > show && <button className="btn mt-5 w-full" onClick={() => setShow(show + 200)}>Show more</button>}
  </>;
}
