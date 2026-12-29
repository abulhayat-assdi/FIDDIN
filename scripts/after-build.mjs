// Runs after "next build": locks every page to its own scripts, and writes the service worker
// that keeps the app on the phone so it opens at once.
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import nextEnv from '@next/env';
nextEnv.loadEnvConfig(process.cwd());
const out = 'out', files = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : [join(d, e.name)])), all = files(out);
const api = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : '';
if (!api) console.warn('! NEXT_PUBLIC_SUPABASE_URL is empty: the app will open but only say that it needs a database.');
if (api && !/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)/.test(api)) throw new Error('NEXT_PUBLIC_SUPABASE_URL must start with https://');
if (/^(eyJ|sb_secret_)/.test(process.env.NEXT_PUBLIC_SUPABASE_KEY || '')) {
  const k = process.env.NEXT_PUBLIC_SUPABASE_KEY, role = k.startsWith('eyJ') ? JSON.parse(Buffer.from(k.split('.')[1], 'base64url')).role : 'secret';
  if (role !== 'anon') throw new Error('NEXT_PUBLIC_SUPABASE_KEY holds a secret key. Use the publishable key: this one would be visible to everyone.');
}
for (const f of all.filter((f) => f.endsWith('.html'))) {
  const html = readFileSync(f, 'utf8'), hashes = new Set([...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`));
  const csp = `default-src 'none'; script-src 'self' ${[...hashes].join(' ')}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' ${api}; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'`;
  if (!html.includes('<meta charSet="utf-8"/>')) throw new Error(`No place for the security rule in ${f}`);
  writeFileSync(f, html.replace('<meta charSet="utf-8"/>', `<meta charSet="utf-8"/><meta http-equiv="Content-Security-Policy" content="${csp}"/>`));
}
// Lets the Android app open the site without a browser bar. Both values come from the signed app.
if (process.env.ANDROID_PACKAGE && process.env.ANDROID_CERT) {
  mkdirSync(join(out, '.well-known'), { recursive: true });
  const target = { namespace: 'android_app', package_name: process.env.ANDROID_PACKAGE, sha256_cert_fingerprints: process.env.ANDROID_CERT.split(',').map((x) => x.trim()) };
  writeFileSync(join(out, '.well-known/assetlinks.json'), JSON.stringify([{ relation: ['delegate_permission/common.handle_all_urls'], target }]));
}
const path = (f) => '/' + relative(out, f).split('\\').join('/');
const pages = all.filter((f) => f.endsWith('.html') && !/404|_not-found/.test(f)).map((f) => path(f).replace(/\.html$/, '').replace(/^\/index$/, '/'));
const shell = all.filter((f) => /\/_next\/static\/.*\.(js|css|woff2)$/.test(path(f)) || (f.endsWith('.txt') && !/_not-found/.test(f))).filter((f) => !/anek-bengali/.test(f)).map(path);
const version = createHash('sha256').update(all.filter((f) => !f.endsWith('sw.js')).sort().map((f) => path(f) + createHash('sha256').update(readFileSync(f)).digest('hex')).join()).digest('hex').slice(0, 12);
writeFileSync(join(out, 'sw.js'), `// Made by scripts/after-build.mjs
const NAME = 'app-${version}', PAGES = ${JSON.stringify(pages)}, SHELL = ${JSON.stringify(shell)};
self.addEventListener('install', (e) => e.waitUntil(caches.open(NAME).then((c) => c.addAll([...PAGES, ...SHELL].map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
// The version before this one stays, for a page that is still open on it.
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('app-') && n !== NAME).slice(0, -1).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (u.origin !== location.origin) return;
  // Next asks "does this page exist?" before it prepares a link. The copy on the phone can answer that.
  if (r.method === 'HEAD') { if (PAGES.includes(u.pathname)) e.respondWith(caches.open(NAME).then((c) => c.match(u.pathname)).then((hit) => (hit ? new Response(null, { status: 200, headers: { 'Content-Type': 'text/html' } }) : fetch(r)))); return; }
  if (r.method !== 'GET') return;
  if (r.mode === 'navigate') {
    const p = u.pathname.replace(/\\/$/, '') || '/';
    if (PAGES.includes(p)) e.respondWith(caches.open(NAME).then((c) => c.match(p)).then((hit) => hit || fetch(r)));
    return;
  }
  if (u.pathname.startsWith('/_next/static/')) e.respondWith(caches.match(u.pathname).then((hit) => hit || fetch(r).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(NAME).then((c) => c.put(u.pathname, copy)); } return res; })));
  else if (u.pathname.endsWith('.txt')) e.respondWith(caches.open(NAME).then((c) => c.match(u.pathname)).then((hit) => hit || fetch(r)));
});
`);
console.log(`Locked ${pages.length} pages, version ${version}, ${existsSync(join(out, 'sw.js')) ? 'service worker ready' : ''}`);
