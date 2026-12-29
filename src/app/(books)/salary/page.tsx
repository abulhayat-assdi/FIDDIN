'use client';
import { Banknote, Plus } from 'lucide-react';
import { useMonth, useScope, useSnap } from '@/lib/store';
import { headOffice, leftOf, monthSheet, payroll } from '@/lib/derive';
import { longMonth, money } from '@/lib/format';
import { cx, Empty, Head, Row, Tile } from '@/components/ui';
import { MonthNav } from '@/components/month';
import { lineKey, openShareOut } from '@/components/share-out';
import { editShares, editStaff } from '@/components/editors';
import { openEntry } from '@/components/entries';

export default function Salary() {
  const s = useSnap(), here = useScope(), scope = here === headOffice(s) ? null : here, month = useMonth(), name = longMonth(month).split(' ')[0], sum = (l: number[]) => l.reduce((a, b) => a + b, 0);
  const groups = s.businesses.filter((b) => b.active && (scope === null || b.id === scope)).map((b) => { const fixed = payroll(s, b.id, month), cut = monthSheet(s, b.id, month).salaries; return { b, fixed, cut, left: sum(fixed.map((x) => x.left)) + sum(cut.map(leftOf)), paid: sum(fixed.map((x) => x.paid)) + sum(cut.map((x) => x.paid)) }; }).filter((g) => scope !== null || g.fixed.length || g.cut.length);
  const left = sum(groups.map((g) => g.left)), paid = sum(groups.map((g) => g.paid)), none = groups.every((g) => !g.fixed.length && !g.cut.length);
  const end = (amount: number, done: number, rest: number) => <><span className="num font-semibold">{money(Math.max(amount, done))}</span><small className={cx('block text-sm', rest ? 'text-warn' : done ? 'text-good' : 'text-mute')}>{rest ? (done ? `${money(rest)} left` : 'Not paid yet') : done ? 'Paid' : 'Nothing this month'}</small></>;
  return <>
    <MonthNav>{scope !== null && left > 0 && <button className="btn btn-primary max-md:w-full md:ml-auto" onClick={() => openShareOut(scope, month, 'salary')}><Banknote size={18} aria-hidden />Pay everyone, <span className="num">{money(left)}</span></button>}</MonthNav>
    {none ? <Empty icon={Banknote} action={<span className="flex flex-wrap justify-center gap-2"><button className="btn btn-primary" onClick={() => editStaff(null)}><Plus size={18} aria-hidden />Add staff member</button>{here !== null && <button className="btn bg-raise" onClick={() => editShares(here)}>Give an owner a salary</button>}</span>}>Staff get a fixed salary, a percent of the profit, or both. Owners get a percent of the profit as salary, apart from their share.</Empty> : <>
      <dl className="mb-8 flex gap-x-10 md:gap-x-14">{([['Still to pay', left], ['Paid', paid]] as const).map(([k, v]) => <div key={k}><dt className="text-[15px] text-mute">{k} for {name}</dt><dd className="figure mt-1 text-[clamp(22px,7vw,32px)]">{money(v)}</dd></div>)}</dl>
      {groups.map((g) => <section key={g.b.id} className="mb-9">
        {scope === null && <Head action={g.left > 0 && <button className="btn btn-sm" onClick={() => openShareOut(g.b.id, month, 'salary')}>Pay <span className="num">{money(g.left)}</span></button>}><span className="flex items-center gap-2.5"><Tile id={g.b.id} size="s" />{g.b.name}</span></Head>}
        <ul>{g.fixed.map(({ e, paid: done, left: rest }) => <Row key={`f${e.id}`} onClick={() => editStaff(e)} title={e.name} sub={`Monthly salary${e.advance ? `, ${money(e.advance)} in advance` : ''}`} end={end(e.active ? e.salary : done, done, rest)}>{rest > 0 && <button className="btn btn-sm" aria-label={`Pay ${e.name}`} onClick={() => openEntry('salary', { staff: e.id, month, amount: rest })}>Pay</button>}</Row>)}
          {g.cut.map((p) => { const rest = leftOf(p); return <Row key={lineKey(p)} onClick={() => { const e = s.employees.find((x) => x.id === p.employee_id); if (e) editStaff(e); else editShares(g.b.id); }} title={p.name} sub={`${p.pct}% of the profit${p.owner_id ? ', owner' : ''}`} end={end(p.amount, p.paid, rest)}>{rest > 0 && <button className="btn btn-sm" aria-label={`Pay ${p.name} from profit`} onClick={() => openShareOut(g.b.id, month, 'salary', lineKey(p))}>Pay</button>}</Row>; })}</ul>
      </section>)}
      {here !== null && <div className="flex flex-wrap gap-2"><button className="btn" onClick={() => editStaff(null)}><Plus size={18} aria-hidden />Add staff member</button><button className="btn" onClick={() => editShares(here)}>Change percentages</button></div>}
      <p className="mt-5 max-w-[62ch] text-sm text-mute">A percent is counted on what {name} leaves to share, after every cost and the month&apos;s loan payment.</p></>}
  </>;
}
