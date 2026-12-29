'use client';
import Link from 'next/link';
import { LogOut } from 'lucide-react';
import { signOut, useSnap } from '@/lib/store';
import { Mark, Next } from '@/components/ui';
import { askFirst } from '@/components/panels';
import { ThemeButton } from '@/components/shell';
import { PAGES } from '@/components/nav';

export default function More() {
  const s = useSnap();
  return <><ul>{PAGES.filter((p) => !['/', '/records', '/invoices'].includes(p.path)).map((p) => <li key={p.path} className="border-b border-line last:border-0"><Link href={p.path} className="-mx-2.5 flex min-h-[58px] items-center gap-3 rounded-xl px-2.5 font-medium hover:bg-fill"><Mark icon={p.icon} /><span className="flex-1">{p.name}</span><Next /></Link></li>)}</ul>
    <div className="mt-5 grid gap-2.5"><ThemeButton long /><button className="btn" onClick={() => askFirst({ text: `Sign out ${s.user.email}? The saved copy on this device is removed.`, yes: 'Sign out', no: 'Stay', calm: true, run: signOut })}><LogOut size={18} aria-hidden />Sign out</button></div></>;
}
