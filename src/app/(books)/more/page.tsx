'use client';
import Link from 'next/link';
import { FileSpreadsheet, LogOut } from 'lucide-react';
import { signOut, useScope, useSnap } from '@/lib/store';
import { askFirst } from '@/components/panels';
import { LookChoice } from '@/components/shell';
import { pagesFor } from '@/components/nav';
import { openExcel } from '@/components/excel';

export default function More() {
  const s = useSnap(), scope = useScope();
  const pages = pagesFor(s, scope).filter((p) => !['/', '/records', '/profit'].includes(p.path)), groups = [...new Set(pages.map((p) => p.group))];
  return <>{groups.map((g) => <section key={g} className="mb-6"><h2 className="mb-2 text-[15px] font-medium tracking-normal text-mute">{g}</h2><div className="grid grid-cols-3 gap-2 xs:grid-cols-4 md:grid-cols-6">{pages.filter((p) => p.group === g).map((p) => <Link key={p.path} href={p.path} className="flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-2xl bg-fill px-1.5 text-center text-[15px] leading-tight font-medium transition-transform duration-100 hover:bg-fill-2 active:scale-95"><p.icon size={22} strokeWidth={1.75} className="text-accent-text" aria-hidden />{p.name}</Link>)}{g === 'Company' && <button type="button" onClick={() => openExcel(scope)} className="flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-2xl bg-fill px-1.5 text-center text-[15px] leading-tight font-medium transition-transform duration-100 hover:bg-fill-2 active:scale-95"><FileSpreadsheet size={22} strokeWidth={1.75} className="text-accent-text" aria-hidden />Excel file</button>}</div></section>)}    <div className="mt-5 grid gap-2.5"><LookChoice /><button className="btn" onClick={() => askFirst({ text: `Sign out ${s.user.email}? The saved copy on this device is removed.`, yes: 'Sign out', no: 'Stay', calm: true, run: signOut })}><LogOut size={18} aria-hidden />Sign out</button></div></>;
}
