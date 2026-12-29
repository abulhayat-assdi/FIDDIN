'use client';
// Shown once, for a copy whose company has no name yet.
import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { newId, problem, save, toast } from '@/lib/store';
import { paint, SWATCHES } from '@/lib/colour';
import { Chips } from './form';
import { cx, Spin } from './ui';
import { ownerRow, OwnerRows } from './editors';

export function FirstRun() {
  const [step, setStep] = useState(0), [name, setName] = useState(''), [accent, setAccent] = useState(SWATCHES[0]), [currency, setCurrency] = useState('৳'), [lakh, setLakh] = useState('lakh'), [owners, setOwners] = useState(() => [ownerRow(undefined, '', '100')]), [biz, setBiz] = useState([{ k: 0, name: '', code: '' }]), [busy, setBusy] = useState(false);
  const request = useRef(''); useEffect(() => { request.current = newId(); }, []);
  const next = async () => {
    if (step === 0 && !name.trim()) return toast('Enter the company name', true);
    if (step === 1 && (owners.some((o) => !o.name.trim()) || Math.round(owners.reduce((t, o) => t + Number(o.share), 0) * 1000) !== 100000)) return toast('Name every owner and make the shares add up to 100', true);
    if (step < 2) return setStep(step + 1);
    setBusy(true);
    try { await save('onboard', { company_name: name, accent, currency, number_style: lakh, owners: owners.map((o) => ({ name: o.name, share: o.share })), businesses: biz.filter((b) => b.name.trim()).map((b) => ({ name: b.name, code: b.code || b.name })) }, request.current); } catch (e) { toast(problem(e), true); setBusy(false); }
  };
  return (
    <div className="grid min-h-dvh md:grid-cols-[5fr_7fr] md:gap-2.5 md:p-2.5">
      <div className="flex items-center gap-4 p-6 md:flex-col md:items-start md:justify-center md:p-11"><span className="grid size-[52px] flex-none place-items-center rounded-2xl text-2xl font-bold md:size-[84px] md:rounded-[26px] md:text-[38px]" style={paint(accent)}>{(name || 'B').slice(0, 1).toUpperCase()}</span><h1 className="text-2xl break-words md:mt-4 md:text-5xl">{name || 'Your company'}</h1></div>
      <div className="rounded-t-[26px] bg-sheet p-7 md:rounded-[22px] md:p-14"><form className="max-w-[520px]" onSubmit={(e) => { e.preventDefault(); if (!busy) next(); }}>
        <div className="mb-9 flex gap-1.5" aria-label={`Step ${step + 1} of 3`}>{[0, 1, 2].map((i) => <i key={i} className={cx('h-[5px] flex-1 rounded-full', i <= step ? 'bg-hue' : 'bg-fill-2')} />)}</div>
        {step === 0 && <><h2 className="mb-2 text-[28px]">Name your company</h2><p className="mb-7 text-mute">This is what everyone sees, on screen and on invoices.</p><label className="mb-5 block font-medium">Company name<input className="input mt-1.5 font-normal" autoFocus value={name} onChange={(e) => setName(e.target.value)} /></label>
          <p className="mb-1.5 font-medium">Company colour</p><div className="mb-6 flex flex-wrap gap-2.5">{SWATCHES.map((c) => <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={c === accent} onClick={() => setAccent(c)} className={cx('size-10 rounded-[13px]', c === accent && 'outline-[2.5px] outline-offset-[3px] outline-ink outline-solid')} style={{ background: c }} />)}</div>
          <label className="mb-5 block font-medium">Currency sign<input className="input mt-1.5 max-w-32 font-normal" maxLength={4} value={currency} onChange={(e) => setCurrency(e.target.value)} /></label><p className="mb-1.5 font-medium">Number style</p><Chips name="style" label="Number style" value={lakh} onChange={setLakh} options={[{ v: 'lakh', t: '1,00,000' }, { v: 'thousand', t: '100,000' }]} /></>}
        {step === 1 && <><h2 className="mb-2 text-[28px]">Who owns it?</h2><p className="mb-7 text-mute">Profit is split by these shares. They must add up to 100.</p><OwnerRows rows={owners} change={setOwners} /></>}
        {step === 2 && <><h2 className="mb-2 text-[28px]">Which businesses do you run?</h2><p className="mb-7 text-mute">Give each a short code for its invoices. You can add more any time.</p>{biz.map((b) => <div key={b.k} className="mb-2.5 grid grid-cols-[1fr_92px_42px] gap-2"><input className="input" placeholder="Business name" aria-label="Business name" value={b.name} onChange={(e) => setBiz(biz.map((x) => (x.k === b.k ? { ...x, name: e.target.value } : x)))} /><input className="input" placeholder="Code" aria-label="Short code" maxLength={5} value={b.code} onChange={(e) => setBiz(biz.map((x) => (x.k === b.k ? { ...x, code: e.target.value } : x)))} /><button type="button" className="btn btn-ghost btn-icon" aria-label="Remove business" onClick={() => setBiz(biz.filter((x) => x.k !== b.k))}><Trash2 size={18} aria-hidden /></button></div>)}<button type="button" className="btn" onClick={() => setBiz([...biz, { k: Date.now(), name: '', code: '' }])}><Plus size={18} aria-hidden />Add business</button></>}
        <div className="mt-8 flex justify-between gap-2">{step > 0 ? <button type="button" className="btn btn-ghost" onClick={() => setStep(step - 1)}>Back</button> : <span />}<button className="btn btn-primary min-w-[140px]" disabled={busy}>{busy && <Spin />}{step === 2 ? 'Open my books' : 'Continue'}</button></div>
      </form></div>
    </div>
  );
}
