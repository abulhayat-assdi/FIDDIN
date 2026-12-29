// Pictures of every page with made-up data: node tests/shots.mjs FOLDER [desk|phone|dark] [page,page]
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
import { api, site } from './server.mjs';
const [out = 'shots', want = 'desk,phone', only = '', db = 'demo'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const a = await api(db), w = await site(), b = await launch();
const id = (await a.db.q(`select max(id) as id from books.invoices`))[0].id;
const pages = only ? only.split(',') : ['', 'records', 'invoices', `invoice?id=${id}`, 'dues', 'products', 'businesses', 'staff', 'equipment', 'owners', 'loans', 'reports', 'contacts', 'settings', 'more'];
await Promise.all(want.split(',').map(async (kind) => {
  const phone = /phone/.test(kind), c = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 768 }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone, colorScheme: /dark/.test(kind) ? 'dark' : 'light', serviceWorkers: 'block' }), p = await c.newPage();
  p.on('pageerror', (e) => console.log(kind, 'ERROR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log(kind, 'console', m.text()); });
  await p.goto('http://localhost:3000/'); await p.fill('[type=email]', 'hayat@example.com'); await p.fill('[type=password]', 'sample-only-1'); if (!only) await p.screenshot({ path: `${out}/${kind}-login.png` }); await p.click('form button:not([type=button])'); await p.waitForSelector('#main');
  for (const x of pages) { await p.goto('http://localhost:3000/' + x); await p.waitForSelector('#main'); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${kind}-${x.replace(/\W.*/, '') || 'home'}.png`, fullPage: phone }); }
}));
await b.close(); w.close(); await a.close();
