'use client';
import { useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { auth } from '@/lib/api';
import { enter, toast } from '@/lib/store';
import { cx, Spin } from './ui';

const words = (m: string) => (/invalid login/i.test(m) ? 'The email or password is wrong.' : /fetch|network/i.test(m) ? 'No connection. Check the internet and try again.' : /rate|too many/i.test(m) ? 'Too many tries. Wait a few minutes.' : m);
function PasswordField({ label, value, change, fresh }: { label: string; value: string; change: (v: string) => void; fresh?: boolean }) {
  const [see, setSee] = useState(false);
  return <label className="mb-5 block font-medium">{label}<span className="relative mt-1.5 block"><input className="input pr-12 font-normal" type={see ? 'text' : 'password'} autoComplete={fresh ? 'new-password' : 'current-password'} required minLength={fresh ? 10 : undefined} value={value} onChange={(e) => change(e.target.value)} /><button type="button" className="absolute inset-y-0 right-0 grid w-12 place-items-center text-mute" aria-label={see ? 'Hide password' : 'Show password'} onClick={() => setSee(!see)}>{see ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}</button></span></label>;
}
function Frame({ title, text, children, onSubmit }: { title: string; text: string; children: React.ReactNode; onSubmit: (e: FormEvent) => void }) {
  return (
    <div className="grid min-h-dvh md:grid-cols-[5fr_7fr] md:gap-2.5 md:p-2.5">
      <div className="flex flex-col justify-between p-7 max-md:pb-6 md:p-11"><p className="figure text-2xl">{process.env.NEXT_PUBLIC_APP_NAME || 'Business books'}</p><p className="figure mt-10 text-[clamp(34px,5vw,58px)] leading-[1.02]! whitespace-normal!">Every business, one set of books.</p></div>
      <div className="grid items-center rounded-t-[26px] bg-sheet p-7 md:rounded-[22px] md:p-14"><form className="mx-auto w-full max-w-[400px] self-start md:self-center" onSubmit={onSubmit}><h1 className="mb-1.5 text-[28px]">{title}</h1><p className="mb-7 text-mute">{text}</p>{children}</form></div>
    </div>
  );
}
export function Login() {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), [forgot, setForgot] = useState(false), [sent, setSent] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return; setBusy(true); setError('');
    const r = forgot ? await auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin }) : await auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (r.error) return setError(words(r.error.message));
    if (forgot) setSent(true); else enter();
  };
  return (
    <Frame title={forgot ? 'Choose a new password' : 'Sign in'} text={forgot ? 'We send a link to your email. Open it on this device.' : 'Only the owners have a login.'} onSubmit={submit}>
      <label className="mb-5 block font-medium">Email<input className="input mt-1.5 font-normal" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      {!forgot && <PasswordField label="Password" value={password} change={setPassword} />}
      {error && <p role="alert" className="mb-4 font-medium text-bad">{error}</p>}{sent && <p role="status" className="mb-4 font-medium text-good">If this email has a login, the link is on its way.</p>}
      <button className="btn btn-primary min-h-[50px] w-full text-[17px]" disabled={busy}>{busy && <Spin />}{forgot ? 'Send the link' : 'Sign in'}</button>
      <button type="button" className="btn btn-ghost mt-3 w-full text-mute" onClick={() => { setForgot(!forgot); setError(''); setSent(false); }}>{forgot ? 'Back to sign in' : 'I forgot my password'}</button>
    </Frame>
  );
}
export function PasswordForm({ done, className }: { done: () => void; className?: string }) {
  const [password, setPassword] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  return <form className={cx(className)} onSubmit={async (e) => { e.preventDefault(); if (busy) return; setBusy(true); const r = await auth.updateUser({ password }); setBusy(false); if (r.error) return setError(words(r.error.message)); setPassword(''); setError(''); toast('Password changed'); done(); }}>
    <PasswordField label="New password, at least 10 characters" fresh value={password} change={setPassword} />{error && <p role="alert" className="mb-4 font-medium text-bad">{error}</p>}<button className="btn btn-primary" disabled={busy}>{busy && <Spin />}Save password</button></form>;
}
export const NewPassword = () => <div className="grid min-h-dvh place-items-center p-3"><div className="w-full max-w-[420px] rounded-[26px] bg-sheet p-8 shadow-float"><h2 className="mb-5">Choose a new password</h2><PasswordForm done={enter} /></div></div>;
