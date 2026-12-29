'use client';
import { useSnap } from '@/lib/store';
import { ownersNow } from '@/lib/derive';
import { money } from '@/lib/format';
import { Lead, Toolbar } from '@/components/ui';
import { editOwners } from '@/components/editors';
import { OwnerCards } from '@/components/owner-cards';

export default function Owners() {
  const s = useSnap(), o = ownersNow(s), gap = o.length === 2 && o[0].share === o[1].share ? o[0].balance - o[1].balance : null;
  const words = gap === null ? 'What each owner has in the company, all businesses together.' : Math.abs(gap) <= 1 ? `${o[0].name} and ${o[1].name} are even.` : `${o[gap > 0 ? 0 : 1].name} has ${money(Math.abs(gap))} more in the company than ${o[gap > 0 ? 1 : 0].name}.`;
  return <><Toolbar><Lead>{words}</Lead><button className="btn md:ml-auto" onClick={editOwners}>Change owners or shares</button></Toolbar><OwnerCards owners={o} buttons /></>;
}
