// A stand-in for Supabase on this computer, over the real migrations: sign in, the two functions, receipts.
// It also serves the built app the way Netlify does. For tests and trying things out only.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, extname, normalize } from 'node:path';
import { connect } from './db.mjs';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const body = (q) => new Promise((ok) => { const c = []; q.on('data', (d) => c.push(d)); q.on('end', () => ok(Buffer.concat(c))); });
export async function api(dbName, port = 54321, opts = { delay: 0, life: 3600 }) {
  const db = await connect(dbName), files = new Map(), log = [];
  const session = (u) => { const exp = Math.floor(Date.now() / 1000) + opts.life; return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, role: 'authenticated', email: u.email, exp })}.x`, token_type: 'bearer', expires_in: opts.life, expires_at: exp, refresh_token: u.id, user: { id: u.id, email: u.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } }; };
  const server = createServer(async (q, s) => {
    const u = new URL(q.url, 'http://x'), raw = await body(q), json = () => JSON.parse(raw.toString() || '{}');
    const send = (code, o) => { const z = gzipSync(JSON.stringify(o ?? null)); s.writeHead(code, { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip', 'Content-Length': z.length, 'Access-Control-Allow-Origin': '*' }); s.end(z); };
    if (q.method === 'OPTIONS') { s.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*, authorization, apikey, content-type, x-client-info, x-supabase-api-version, cache-control', 'Access-Control-Allow-Methods': '*', 'Access-Control-Max-Age': '3600' }); return s.end(); }
    if (opts.delay) await new Promise((r) => setTimeout(r, opts.delay));
    log.push(u.pathname + (u.pathname.includes('rpc') ? ':' + json().name : ''));
    const jwt = (q.headers.authorization || '').split('.')[1], claim = jwt ? JSON.parse(Buffer.from(jwt, 'base64url')) : null, live = claim && claim.exp > Date.now() / 1000;
    try {
      if (opts.fail?.(u.pathname, log)) return q.socket.destroy();
      if (u.pathname === '/auth/v1/token') { const p = json(), r = u.searchParams.get('grant_type') === 'password' ? await db.q('select * from auth.users where email = $1 and password = $2', [p.email, p.password]) : await db.q('select * from auth.users where id = $1', [p.refresh_token]); return r[0] ? send(200, session(r[0])) : send(400, { code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials' }); }
      if (u.pathname === '/auth/v1/logout' || u.pathname === '/auth/v1/recover') return send(200, {});
      if (!live) return send(401, { code: 'PGRST303', message: 'JWT expired' });
      if (u.pathname === '/auth/v1/user') { if (q.method === 'PUT') await db.q('update auth.users set password = $2 where id = $1', [claim.sub, json().password]); return send(200, session((await db.q('select * from auth.users where id = $1', [claim.sub]))[0]).user); }
      if (u.pathname.startsWith('/rest/v1/rpc/')) { const p = json(); const r = u.pathname.endsWith('book_read') ? await db.read(claim.sub, p.name, p.p) : await db.write(claim.sub, p.name, p.p, p.request); if (opts.lose?.(p.name, log)) return q.socket.destroy(); return send(200, r); }
      const path = u.pathname.replace('/storage/v1/object/', '');
      if (path.startsWith('sign/')) return files.has(path.slice(5)) ? send(200, { signedURL: `/object/${path}?token=x` }) : send(400, { message: 'Object not found' });
      if (q.method === 'POST') { await db.as(claim.sub, 'authenticated', (c) => c.query('insert into storage.objects (bucket_id, name) values ($1, $2)', ['receipts', path.slice(9)])); files.set(path, raw); return send(200, { Key: path }); }
      send(404, {});
    } catch (e) { send(e.code === '42501' ? 403 : 400, { code: e.code, message: e.message }); }
  });
  await new Promise((ok) => server.listen(port, ok));
  return { db, log, files, opts, close: async () => { server.closeAllConnections(); server.close(); await db.end(); } };
}
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
export async function site(port = 3000, apiPort = 54321, dir = 'out') {
  const log = [];
  const server = createServer((q, s) => {
    const p = decodeURIComponent(new URL(q.url, 'http://x').pathname); let f = join(dir, normalize(p)); log.push(p);
    if (!existsSync(f) || statSync(f).isDirectory()) f = p === '/' ? join(dir, 'index.html') : existsSync(f.replace(/\/$/, '') + '.html') ? f.replace(/\/$/, '') + '.html' : join(dir, '404.html');
    let raw = readFileSync(f);
    if (apiPort !== 54321 && /\.(js|html)$/.test(f)) raw = raw.toString().replaceAll('localhost:54321', `localhost:${apiPort}`); // so several tests can run side by side
    const z = gzipSync(raw); s.writeHead(f.endsWith('404.html') ? 404 : 200, { 'Content-Type': TYPE[extname(f)] || 'application/octet-stream', 'Content-Encoding': 'gzip', 'Content-Length': z.length, 'Cache-Control': p.startsWith('/_next/static/') ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate' }); s.end(z);
  });
  await new Promise((ok) => server.listen(port, ok));
  return { log, close: () => { server.closeAllConnections(); server.close(); } };
}
if (import.meta.url === `file://${process.argv[1]}`) { await api(process.argv[2] || 'demo'); await site(); console.log('http://localhost:3000  sign in: hayat@example.com / sample-only-1'); }
