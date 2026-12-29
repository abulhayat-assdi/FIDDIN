'use client';
// A receipt photo or PDF. It is made small the moment it is picked, and goes up by itself with the save.
import { useEffect, useId, useState } from 'react';
import { Camera, FileText, ImagePlus, Trash2 } from 'lucide-react';
import { problem } from '@/lib/store';
import { shrink, type Receipt } from '@/lib/api';
import { cx, Spin } from './ui';

const size = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
export function ReceiptBox({ value, onChange }: { value: Receipt | null; onChange: (r: Receipt | null) => void }) {
  const id = useId(), [busy, setBusy] = useState(false), [error, setError] = useState(''), [url, setUrl] = useState('');
  useEffect(() => { if (!value || value.ext === 'pdf') return; const u = URL.createObjectURL(value.body); setUrl(u); return () => { URL.revokeObjectURL(u); setUrl(''); }; }, [value]); // eslint-disable-line react-hooks/set-state-in-effect
  const pick = async (el: HTMLInputElement) => {
    const file = el.files?.[0]; el.value = '';
    if (!file) return;
    setBusy(true); setError('');
    try { onChange(await shrink(file)); } catch (e) { setError(problem(e)); }
    setBusy(false);
  };
  const button = (key: string, text: string, Icon: typeof Camera, accept: string, camera?: boolean) => (
    <label key={key} className={cx('btn relative min-h-[50px] flex-1 cursor-pointer px-3 focus-within:outline-2 focus-within:outline-accent-text', camera && 'hidden! pointer-coarse:inline-flex!')}><Icon size={19} aria-hidden className="flex-none text-mute" />{text}
      <input id={id + key} type="file" accept={accept} capture={camera ? 'environment' : undefined} className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => pick(e.target)} /></label>);
  return (
    <div>
      {value ? <div className="flex items-center gap-3 rounded-xl bg-fill p-2.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url ? <img src={url} alt="The receipt you added" className="size-[58px] flex-none rounded-lg object-cover" /> : <span className="grid size-[58px] flex-none place-items-center rounded-lg bg-fill-2"><FileText size={24} strokeWidth={1.6} className="text-mute" aria-hidden /></span>}
        <span className="min-w-0 flex-1"><span className="block truncate font-medium">{value.name}</span><small className="block text-sm text-mute">{size(value.body.size)}{value.was > value.body.size * 1.1 && `, made smaller from ${size(value.was)}`}</small></span>
        <button type="button" className="btn btn-ghost btn-icon" aria-label="Remove the receipt" onClick={() => onChange(null)}><Trash2 size={18} aria-hidden /></button>
      </div> : busy ? <div role="status" className="flex min-h-[50px] items-center gap-3 rounded-xl bg-fill px-4 text-mute"><Spin />Making it smaller</div> : <div className="flex flex-wrap gap-2">{button('c', 'Take photo', Camera, 'image/*', true)}{button('f', 'Photo or PDF', ImagePlus, 'image/*,application/pdf')}</div>}
      {error && <p role="alert" className="mt-1.5 text-sm font-medium text-bad">{error}</p>}
    </div>
  );
}
