'use client';
import Link from 'next/link';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { ArrowDownLeft, Banknote, ChartPie, Check, ChevronLeft, ChevronRight, CircleAlert, Download, Ellipsis, Landmark, List, Package, PackageOpen, Send } from 'lucide-react';
import { setMonth, setScope, useMonth, useScope, useSnap } from '@/lib/store';
import { alerts, balanceOf, cashOf, duesOf, headOffice, inScope, isLow, leftOf, monthly, monthSheet, monthsOf, sentTo, spending, standings, subscriptionMonths, tally, type Alert } from '@/lib/derive';
import { longMonth, money, MONTHS, niceDay, qty } from '@/lib/format';
import { pair } from '@/lib/colour';
import { cx, Empty, Head, Mark, Meter, PHONE, Roll, Row, Tile, useColour } from '@/components/ui';
import { FlowChart } from '@/components/chart';
import { EntryRow } from '@/components/entry-row';
import { KINDS, openEntry } from '@/components/entries';
import { editProduct, showProduct } from '@/components/editors';
import { openShareOut } from '@/components/share-out';
import { openFinder } from '@/components/search';
import { useGo } from '@/components/panels';
import { ExcelButton } from '@/components/excel';

const watchPhone = (f: () => void) => { const m = matchMedia(PHONE); m.addEventListener('change', f); return () => m.removeEventListener('change', f); };

const Fact = ({ to, label, v, note, bad }: { to: string; label: string; v: number; note?: string; bad?: boolean }) => <li><Link href={to} className="-mx-2.5 flex min-h-[52px] items-center gap-3 rounded-xl px-2.5 py-2 leading-tight hover:bg-fill"><span className="flex-1">{label}{note && <small className={cx('block text-sm', bad ? 'text-bad' : 'text-mute')}>{note}</small>}</span><span className="num font-semibold">{money(v)}</span></Link></li>;

export default function Home() {
  const s = useSnap(), scope = useScope(), go = useGo(), small = useSyncExternalStore(watchPhone, () => matchMedia(PHONE).matches, () => false);
  const ho = headOffice(s), isHead = scope !== null && scope === ho, month = useMonth(), months = useMemo(() => monthsOf(s, scope, small ? 6 : 12), [s, scope, small]);
  const at = Math.max(0, months.findIndex((m) => m.month === month) < 0 ? months.length - 1 : months.findIndex((m) => m.month === month)), now = months[at], before = months[at - 1];
  const pick = (i: number) => setMonth(months[i].month);
  const owe = duesOf(s, scope, 1100), pay = duesOf(s, scope, 2000), sum = (l: { amount: number }[]) => l.reduce((t, d) => t + d.amount, 0), late = (l: { overdue: number }[]) => l.reduce((t, d) => t + d.overdue, 0);
  const goods = s.products.filter(inScope(scope)), low = goods.filter(isLow).length, need = alerts(s, scope).slice(0, 8), recent = s.recent.filter((e) => scope === null || isHead || e.businesses.includes(scope)).slice(0, 7);
  const owners = standings(s, scope), spent = spending(s, scope, now.month), name = longMonth(now.month).split(' ')[0], live = s.businesses.filter((b) => b.active);
  const subs = subscriptionMonths(s, scope)[0], software = live.filter((b) => b.subscriptions), only = scope !== null && software.some((b) => b.id === scope);
  // What a business needs most comes first: users for a software, products for a shop.
  const held = ([['/dues', 'Customers owe you', sum(owe), late(owe) ? `${money(late(owe))} overdue` : ''], ['/dues', 'You owe suppliers', sum(pay), late(pay) ? `${money(late(pay))} overdue` : ''], ['/products', 'Stock at cost', goods.reduce((t, p) => t + p.value, 0), low ? `${low} running low` : ''], ['/loans', 'Loans to repay', -balanceOf(s, scope, 2100), ''], ['/loans', 'Invested elsewhere', balanceOf(s, scope, 1400), '']] as [string, string, number, string][]).filter((x) => x[2]);
  const quick: [string, string][] = isHead ? [['send', 'Send money'], ['owner_add', 'Add money'], ['expense', 'Expense'], ['/profit', 'Share profit'], ['/salary', 'Pay salary'], ['investment_in', 'Loan'], ['owner_take', 'Take money'], ['', 'More']]
    : only ? [['subscription', 'Subscription'], ['expense', 'Expense'], ['income', 'Income'], ['sale', 'New sale'], ['fund', 'Get money'], ['/salary', 'Pay salary'], ['/profit', 'Share profit'], ['', 'More']]
    : [['sale', 'New sale'], ['expense', 'Expense'], ['purchase', 'Buy products'], ['product', 'Add product'], ...(scope === null && software.length ? [['subscription', 'Subscription'] as [string, string]] : [['receive_due', 'Due received'] as [string, string]]), ['income', 'Income'], ...(scope === null ? [['send', 'Send money'] as [string, string]] : [['fund', 'Get money'] as [string, string]]), ['', 'More']];
  const press = (k: string) => (k === 'product' ? editProduct(null) : k === 'send' ? openEntry('business_transfer', { business: ho ?? undefined }) : k === 'fund' ? openEntry('business_transfer', { to: scope! }) : k.startsWith('/') ? go(k) : k ? openEntry(k) : openFinder());
  const face = (k: string) => (k === 'product' ? PackageOpen : k === 'send' ? Send : k === 'fund' ? ArrowDownLeft : k === '/profit' ? ChartPie : k === '/salary' ? Banknote : k ? KINDS[k].icon : Ellipsis);
  const alertRow = (a: Alert, i: number) => {
    const t = a.kind === 'collect' ? [`Collect from ${a.name}`, `Was due ${niceDay(a.date)}`] : a.kind === 'pay' ? [`Pay ${a.name}`, `Was due ${niceDay(a.date)}`] : a.kind === 'stock' ? [`${a.name} is running low`, `${a.left} left`] : a.kind === 'short' ? [`${a.name} spent more than it has`, 'Send it money from the head office'] : a.kind === 'loan' ? [`Pay ${a.name} for ${longMonth(a.month!).split(' ')[0]}`, 'This month\'s loan payment'] : a.kind === 'share' ? [`Share ${longMonth(a.month!).split(' ')[0]}'s profit`, a.name] : a.kind === 'backup' ? ['Download a backup', a.date ? `Last one ${niceDay(a.date)}` : 'None made yet'] : [`Agreement with ${a.name}`, `Ends ${niceDay(a.date)}`];
    const run = () => (a.kind === 'collect' || a.kind === 'pay' ? openEntry(a.kind === 'collect' ? 'receive_due' : 'pay_due', { pick: `${a.party_id}|${a.business_id}` }) : a.kind === 'short' ? openEntry('business_transfer', { to: a.business_id, amount: a.amount }) : a.kind === 'loan' ? openEntry('loan_repay', { pick: `${a.party_id}|${a.business_id}`, month: a.month }) : a.kind === 'share' ? openShareOut(a.business_id!, a.month!) : a.kind === 'stock' ? showProduct(a.id!) : go(a.kind === 'backup' ? '/settings?tab=books' : '/loans'));
    return <Row key={i} onClick={run} lead={<Mark tone={a.kind === 'backup' || a.kind === 'share' ? undefined : 'warn'} icon={a.kind === 'short' ? Send : a.kind === 'share' ? ChartPie : a.kind === 'loan' ? Landmark : a.kind === 'stock' ? Package : a.kind === 'agreement' ? Landmark : a.kind === 'backup' ? Download : CircleAlert} />} title={t[0]} sub={t[1]} end={a.amount ? <span className="num font-semibold">{money(a.amount)}</span> : undefined} />;
  };
  return (
    <div className="flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_268px] lg:gap-x-8 xl:grid-cols-[minmax(0,1fr)_304px] xl:gap-x-11">
      <div className="min-w-0 max-lg:contents">
        <Start />
        <Hand key={scope ?? 'all'} />
        {isHead && live.length > 1 && <section className="order-3 mb-9"><Head action={<Link href="/profit" className="btn btn-ghost btn-sm">Profit</Link>}>Your businesses</Head><ul>{live.filter((b) => b.id !== ho).map((b) => { const have = cashOf(s, b.id), sent = sentTo(s, b.id), part = monthSheet(s, b.id, now.month).parts.find((p) => p.what === 'head'), due = part ? leftOf(part) : 0; return <Row key={b.id} onClick={() => setScope(b.id)} lead={<Tile id={b.id} />} title={b.name} sub={due ? `${money(Math.round(due / 100) * 100)} profit to collect` : sent > 0 ? `${money(sent)} sent to it` : 'No money sent yet'} end={<><span className={cx('num font-semibold', have < 0 && 'text-bad')}>{money(have)}</span><small className="block text-sm text-mute">in hand</small></>}><button className="btn btn-sm" aria-label={`Send money to ${b.name}`} onClick={() => openEntry('business_transfer', { business: ho!, to: b.id })}>Send</button></Row>; })}</ul></section>}
        <section className="order-3 mb-9">
          <div className="mb-3 -ml-2.5 flex items-center"><button className="btn btn-ghost btn-icon disabled:opacity-30!" aria-label="Month before" disabled={!at} onClick={() => pick(at - 1)}><ChevronLeft size={18} aria-hidden /></button><h2 className="min-w-[150px] text-center text-lg" aria-live="polite">{longMonth(now.month)}</h2><button className="btn btn-ghost btn-icon disabled:opacity-30!" aria-label="Month after" disabled={at === months.length - 1} onClick={() => pick(at + 1)}><ChevronRight size={18} aria-hidden /></button></div>
          <dl className="mb-4 grid grid-cols-3 gap-x-2.5 md:flex md:gap-x-12">
            {([['Earned', now.income, 'size-[11px] rounded bg-hue'], ['Spent', now.expense, 'size-[11px] rounded bg-out'], ['Profit', now.profit, 'w-3.5 border-t-[2.5px] border-ink']] as const).map(([k, v, look]) => <div key={k}><dt className="flex items-center gap-2 text-[15px] text-mute"><i className={look} aria-hidden />{k}</dt><dd className="mt-0.5"><Roll whole v={v} className={cx('text-[clamp(17px,5.4vw,24px)] md:text-2xl', k === 'Profit' && v < 0 && 'text-bad')} />{k === 'Profit' && before && (before.income !== 0 || before.expense !== 0) && <small className="mt-1 block text-sm leading-tight text-mute">{v === before.profit ? 'Same as ' : `${money(Math.round(Math.abs(v - before.profit) / 100) * 100)} ${v > before.profit ? 'more' : 'less'} than `}{MONTHS[Number(before.month.slice(5)) - 1].slice(0, 3)}</small>}</dd></div>)}
          </dl>
          <FlowChart series={months} chosen={at} pick={pick} />
        </section>
        <section className="order-6 mb-9 grid gap-x-11 gap-y-9 lg:grid-cols-2">
          {scope === null && live.length > 1 && <div className="min-w-0"><Head>Businesses in {name}</Head><ul>{live.map((b) => { const m = monthly(s, b.id, 12).find((x) => x.month === now.month)!; return <Row key={b.id} onClick={() => setScope(b.id)} lead={<Tile id={b.id} />} title={b.name} sub={m.income || m.expense ? `${money(m.income)} in, ${money(m.expense)} out` : 'No activity'} end={<><span className={cx('num font-semibold', m.profit < 0 && 'text-bad')}>{money(m.profit)}</span><small className="block text-sm text-mute">{m.profit < 0 ? 'loss' : 'profit'}</small></>} />; })}</ul></div>}
          <div className="min-w-0"><Head>Where money went in {name}</Head>{spent.length ? <ul>{spent.slice(0, 7).map((x) => <li key={x.id} className="py-2"><Link href={`/records?account=${x.id}`} className="block rounded-lg"><span className="mb-1.5 flex justify-between gap-3"><span className="truncate">{x.name}</span><span className="num font-semibold">{money(x.amount)}</span></span><Meter part={x.amount / spent[0].amount} /></Link></li>)}</ul> : <p className="text-mute">Nothing spent in {name}.</p>}</div>
        </section>
        <section className="order-9 mb-9"><Head action={recent.length > 0 && <Link href="/records" className="btn btn-ghost btn-sm">All records</Link>}>Latest entries</Head>{recent.length ? <ul>{recent.map((e) => <EntryRow key={e.id} e={e} day />)}</ul> : <Empty icon={List}>Your entries will be listed here.</Empty>}</section>
      </div>
      <div className="min-w-0 max-lg:contents lg:border-l lg:border-line lg:pl-6 xl:pl-8">
        <section className="order-2 mb-9"><h3 className="mb-2.5 max-lg:sr-only">Make an entry</h3>
          <div className="grid grid-cols-4 gap-1 lg:-mx-2.5 lg:grid-cols-1 xl:grid-cols-2">{quick.map(([k, t]) => { const Icon = face(k); return <button key={t} type="button" onClick={() => press(k)} className="group flex min-h-[46px] items-center gap-2.5 rounded-xl px-2.5 text-left font-medium hover:bg-fill max-lg:flex-col max-lg:gap-1.5 max-lg:px-0.5 max-lg:py-2 max-lg:text-center max-lg:text-sm max-lg:leading-[1.15]"><i className="grid size-[50px] flex-none place-items-center rounded-[17px] bg-wash transition-transform duration-100 group-active:scale-90 lg:size-8 lg:rounded-[10px]"><Icon className="size-[21px] lg:size-[17px]" strokeWidth={1.75} aria-hidden /></i>{t}</button>; })}</div></section>
        {subs && <section className="order-3 mb-9"><h3 className="mb-1.5">Subscriptions</h3><ul><Fact to="/subscriptions" label={longMonth(subs.month)} v={subs.amount} note={`${qty(subs.users)} ${subs.users === 1 ? 'user' : 'users'}, ${money(Math.round(subs.amount / subs.users))} each${subs.plans.length > 1 ? ' on average' : ''}`} /></ul></section>}
        <section className="order-4 mb-9"><h3 className="mb-1.5">Needs attention</h3>{need.length ? <ul>{need.map(alertRow)}</ul> : <p className="text-mute">Nothing is overdue or running low.</p>}</section>
        {held.length > 0 && <section className="order-5 mb-9"><h3 className="mb-1.5">Owed and held</h3><ul>{held.map(([to, label, v, note]) => <Fact key={label} to={to} label={label} v={v} note={note} bad />)}</ul></section>}
        {owners.length > 0 && <section className="order-9 mb-9"><h3 className="mb-1.5">Owners</h3><ul>{owners.map((o) => <Fact key={o.owner_id ?? 'head'} to="/owners" label={o.name} v={o.balance} note={o.share ? `${o.share}% share` : 'No share'} />)}</ul></section>}
      </div>
    </div>
  );
}

/** One total for every business. How an entry was paid does not split it. */
function Hand() {
  const s = useSnap(), scope = useScope(), c = useColour(), [hot, setHot] = useState<number | null>(null), live = s.businesses.filter((b) => b.active), have = cashOf(s, scope);
  const parts = scope === null && live.length > 1 ? live.map((b) => ({ id: b.id, name: b.name, v: cashOf(s, b.id), colour: pair(c.of(b.id))[0], run: () => setScope(b.id) })) : [], plus = parts.filter((p) => p.v > 0), total = plus.reduce((t, p) => t + p.v, 0), from = tally(s, scope);
  return (
    <section className="order-1 mb-9">
      <div className="flex min-h-[38px] items-center justify-between gap-3"><h2 className="text-lg">Money in hand</h2><ExcelButton short className="btn-sm" /></div>
      <Roll whole v={have} className={cx('mt-0.5 mb-4 block text-[clamp(40px,12.5vw,60px)] md:mb-5 md:text-[clamp(44px,5.4vw,68px)]', have < 0 && 'text-bad')} />
      {parts.length > 0 && <><div className={cx('flex h-[34px] gap-0.5', !plus.length && 'rounded-lg bg-fill')} aria-hidden>{plus.map((p) => { const pct = Math.min(plus.length > 1 ? 99 : 100, Math.round((p.v / total) * 100)), [bg, ink] = pair(p.colour); return <button key={p.id} type="button" tabIndex={-1} onClick={p.run} onPointerEnter={() => setHot(p.id)} onPointerLeave={() => setHot(null)} className={cx('min-w-[5px] overflow-hidden rounded-md text-left indent-2.5 text-sm font-semibold transition-opacity', hot !== null && hot !== p.id && 'opacity-35')} style={{ flex: `${p.v} 0 0`, background: bg, color: ink }}>{pct >= 9 && `${pct}%`}</button>; })}</div>
        <div className="mt-4 mb-5 flex flex-wrap gap-x-6 gap-y-2.5 md:gap-x-[30px]">{parts.map((p) => <button key={p.id} type="button" onClick={p.run} onPointerEnter={() => setHot(p.id)} onPointerLeave={() => setHot(null)} className="-mx-1.5 -my-1 flex min-h-[44px] gap-2.5 rounded-lg px-1.5 py-1 text-left hover:bg-fill"><i aria-hidden className="mt-1 size-[11px] rounded" style={{ background: p.colour }} /><span><small className="block text-sm text-mute">{p.name}</small><b className={cx('num mt-0.5 block text-[17px] font-semibold', p.v < 0 && 'text-bad')}>{money(p.v)}</b></span></button>)}</div></>}
      {from.length > 0 ? <dl aria-label="Where it comes from" className="grid grid-cols-2 gap-x-5 gap-y-3 rounded-[18px] bg-fill px-4 py-3.5 xs:grid-cols-3 md:flex md:flex-wrap md:gap-x-9">{from.map((x) => <div key={x.name} className="min-w-0"><dt className="text-sm leading-tight text-mute">{x.name}</dt><dd className={cx('num mt-0.5 text-[17px] font-semibold', x.v > 0 && 'text-good')}>{x.v > 0 && '+'}{money(x.v)}</dd></div>)}</dl> : <p className="text-mute">Money you add goes up here, and every expense comes off it.</p>}
    </section>
  );
}

/** For books that are still empty: what to do first, ticked off from the real data. */
function Start() {
  const s = useSnap(), scope = useScope(), go = useGo(), [off, setOff] = useState(() => { try { return localStorage.getItem('steps') === 'off'; } catch { return false; } });
  const ho = headOffice(s), steps = [
    { done: s.balances.length > 0, t: 'Put in your opening balances', n: 'The money each business has today', b: 'Add balance', run: () => openEntry('opening') },
    { done: s.products.length > 0, t: 'Add what you sell', n: 'A name and a sale price are enough', b: 'Add product', run: () => editProduct(null) },
    { done: s.recent.some((e) => !e.kind.startsWith('opening')), t: 'Record the first sale or expense', n: 'After that, every number on this page fills in by itself', b: 'New entry', run: () => openFinder() },
    { done: !!(s.settings.invoice_phone || s.settings.invoice_address), t: 'Put your address and phone on invoices', n: 'Customers see it on every bill', b: 'Add details', run: () => go('/settings?tab=invoice') }], left = steps.filter((x) => !x.done).length;
  if (off || (scope !== null && scope !== ho) || !left) return null;
  return <section className="order-0 mb-8 rounded-[18px] bg-wash p-5 md:p-6"><div className="flex items-center justify-between"><h2>{left === 4 ? 'Set up your books' : `${left} of 4 steps left`}</h2><button className="btn btn-ghost btn-sm" onClick={() => { try { localStorage.setItem('steps', 'off'); } catch {} setOff(true); }}>Hide</button></div>
    <ol className="mt-3">{steps.map((x, i) => <li key={x.t} className="flex min-h-[58px] flex-wrap items-center gap-3.5 border-t border-hue/16 py-2"><i className={cx('grid size-[26px] flex-none place-items-center rounded-full text-sm font-semibold not-italic', x.done ? 'bg-accent text-accent-ink' : 'border-2 border-hue/55')}>{x.done ? <Check size={15} aria-label="Done" /> : i + 1}</i><span className={cx('min-w-[180px] flex-1', x.done && 'text-mute')}><span className="block font-medium">{x.t}</span>{!x.done && <small className="block text-sm text-mute">{x.n}</small>}</span>{!x.done && <button className="btn btn-sm bg-sheet" onClick={x.run}>{x.b}</button>}</li>)}</ol></section>;
}
