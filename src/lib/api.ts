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

export type Receipt = { body: Blob; ext: 'webp' | 'jpg' | 'pdf'; name: string; was: number };
const SMALL = 200 * 1024;
/** Makes a photo small enough to upload in a moment, about 200 KB at most and still easy to read, so the free storage lasts for years. */
export async function shrink(file: File): Promise<Receipt> {
  if (file.type === 'application/pdf') {
    if (file.size > 2 * 1024 * 1024) throw new ApiError('This PDF is larger than 2 MB. Add a photo of it instead.');
    return { body: file, ext: 'pdf', name: file.name, was: file.size };
  }
  const img = await createImageBitmap(file).catch(() => { throw new ApiError('This photo cannot be read. Use a JPG, PNG or PDF.'); });
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  let best: Blob | null = null;
  for (const [side, quality] of [[1500, 0.7], [1500, 0.5], [1200, 0.5], [1000, 0.4]] as const) {
    const k = Math.min(1, side / Math.max(img.width, img.height));
    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    const draw = (type: string) => new Promise<Blob | null>((ok) => c.toBlob(ok, type, quality));
    // WebP is about a third smaller. A browser that cannot write it hands back another type.
    best = await draw('image/webp'); if (best?.type !== 'image/webp') best = await draw('image/jpeg');
    if (best && best.size <= SMALL) break;
  }
  img.close(); c.width = c.height = 0;
  if (!best) throw new ApiError('This photo cannot be read.');
  return { body: best, ext: best.type === 'image/webp' ? 'webp' : 'jpg', name: file.name || 'Receipt photo', was: file.size };
}
export async function uploadReceipt({ body, ext }: Receipt): Promise<string> {
  const path = `${new Date().getFullYear()}/${crypto.randomUUID()}.${ext}`;
  await send(`/storage/v1/object/receipts/${path}`, { method: 'POST', body, headers: { 'Content-Type': ext === 'pdf' ? 'application/pdf' : `image/${ext === 'jpg' ? 'jpeg' : 'webp'}`, 'Cache-Control': 'max-age=31536000' } });
  return path;
}
export async function receiptLink(path: string): Promise<string> {
  const r = await send(`/storage/v1/object/sign/receipts/${path}`, { method: 'POST', json: { expiresIn: 300 } }).then((x) => x.json());
  return `${URL_}/storage/v1${r.signedURL}`;
}
