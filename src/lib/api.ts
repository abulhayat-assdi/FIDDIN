// The only file that talks to Supabase: sign in, the two database functions, and receipt photos.
import { AuthClient } from '@supabase/auth-js';
import type { Payload, Snapshot } from './types';

export const URL_ = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
const KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY || '';
export const configured = !!(URL_ && KEY);

export const auth = new AuthClient({ url: `${URL_}/auth/v1`, headers: { apikey: KEY }, storageKey: 'books-login', autoRefreshToken: true, persistSession: true, detectSessionInUrl: true, flowType: 'implicit' });

export class ApiError extends Error {
  constructor(message: string, public code = '', public offline = false) { super(message); }
}
const OFFLINE = 'No connection. Check the internet and try again.';

async function token(force = false): Promise<string> {
  const { data, error } = force ? await auth.refreshSession() : await auth.getSession();
  if (error && /fetch|network/i.test(error.message)) throw new ApiError(OFFLINE, '', true);
  if (!data.session) throw new ApiError('Please sign in again.', 'signed-out');
  return data.session.access_token;
}
async function send(path: string, init: RequestInit & { json?: unknown }, retry = true): Promise<Response> {
  const headers: Record<string, string> = { apikey: KEY, Authorization: `Bearer ${await token()}`, ...(init.headers as Record<string, string>) };
  if (init.json !== undefined) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(URL_ + path, { ...init, headers, body: init.json !== undefined ? JSON.stringify(init.json) : init.body, signal: AbortSignal.timeout(25000) });
  } catch { throw new ApiError(OFFLINE, '', true); }
  if (res.status === 401 && retry) { await token(true); return send(path, init, false); }
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    if (res.status >= 500 && !e.code) throw new ApiError('The server did not answer. Try again in a moment.', String(res.status), true);
    throw new ApiError(e.message || e.error || 'Something went wrong', e.code || String(res.status));
  }
  return res;
}
export const read = <T>(name: string, p: Payload = {}): Promise<T> => send('/rest/v1/rpc/book_read', { method: 'POST', json: { name, p } }).then((r) => r.json());

export type Saved<T> = { result: T; data: Snapshot };
/** Saves one form. The request id belongs to the form, so trying again can never save it twice. */
export async function write<T>(name: string, p: Payload, request: string): Promise<Saved<T>> {
  const go = () => send('/rest/v1/rpc/book_write', { method: 'POST', json: { name, p, request } }).then((r) => r.json());
  try { return await go(); } catch (e) {
    if (!(e instanceof ApiError) || !e.offline || !navigator.onLine) throw e;
    await new Promise((r) => setTimeout(r, 1200));
    return go();
  }
}

/** Photos are made smaller on the phone first, so they upload fast and the free storage lasts. */
export async function uploadReceipt(file: File): Promise<string> {
  let body: Blob = file, ext = 'pdf';
  if (file.type !== 'application/pdf') {
    const img = await createImageBitmap(file).catch(() => { throw new ApiError('This photo cannot be read. Use a JPG, PNG or PDF.'); });
    const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    body = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new ApiError('This photo cannot be read.'))), 'image/jpeg', 0.8));
    ext = 'jpg';
  }
  if (body.size > 5 * 1024 * 1024) throw new ApiError('The receipt is larger than 5 MB.');
  const path = `${new Date().getFullYear()}/${crypto.randomUUID()}.${ext}`;
  await send(`/storage/v1/object/receipts/${path}`, { method: 'POST', body, headers: { 'Content-Type': ext === 'pdf' ? 'application/pdf' : 'image/jpeg', 'Cache-Control': 'max-age=31536000' } });
  return path;
}
export async function receiptLink(path: string): Promise<string> {
  const r = await send(`/storage/v1/object/sign/receipts/${path}`, { method: 'POST', json: { expiresIn: 300 } }).then((x) => x.json());
  return `${URL_}/storage/v1${r.signedURL}`;
}
