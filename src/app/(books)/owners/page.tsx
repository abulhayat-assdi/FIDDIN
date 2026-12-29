'use client';
import { Pencil } from 'lucide-react';
import { setScope, useScope, useSnap } from '@/lib/store';
import { headOffice, sharesIn, standings } from '@/lib/derive';
import { money } from '@/lib/format';
import { Head, Lead, Row, Tile, Toolbar } from '@/components/ui';
import { editShares } from '@/components/editors';
import { OwnerCards } from '@/components/owner-cards';

export default function Owners() {
  const s = useSnap(), scope = useScope(), ho = headOffice(s), list = standings(s, scope), name = s.businesses.find((b) => b.id === scope)?.name, now = s.today.slice(0, 7);
  const two = list.length === 2 && list[0].share === list[1].share && scope === ho, gap = two ? list[0].balance - list[1].balance : 0;
  const words = scope === null ? 'What each person has in the company, every business together.' : two ? (Math.abs(gap) <= 1 ? `${list[0].name} and ${list[1].name} are even.` : `${list[gap > 0 ? 0 : 1].name} has ${money(Math.abs(gap))} more in the head office than ${list[gap > 0 ? 1 : 0].name}.`) : `Who owns ${name}, and what each has in it.`;
  const who = (id: number) => sharesIn(s, id, now).map((x) => `${x.owner_id === null ? 'Head office' : s.owners.find((o) => o.id === x.owner_id)?.name} ${x.share}%`).join(', ');
  return <><Toolbar><Lead>{words}</Lead>{scope !== null && <button className="btn md:ml-auto" onClick={() => editShares(scope)}><Pencil size={17} aria-hidden />Change owners or shares</button>}</Toolbar><OwnerCards owners={list} buttons={scope !== null} business={scope !== null && scope !== ho ? scope : undefined} />
    {(scope === null || scope === ho) && <section className="mt-9"><Head>Who owns each business</Head><ul>{s.businesses.filter((b) => b.active).map((b) => <Row key={b.id} lead={<Tile id={b.id} />} title={b.name} sub={who(b.id)} onClick={() => setScope(b.id)}><button className="btn btn-sm" aria-label={`Change the owners of ${b.name}`} onClick={() => editShares(b.id)}>Change</button></Row>)}</ul></section>}</>;
}
