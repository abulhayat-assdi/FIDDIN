// The Excel files: made from the sample books and read back, so every total in them has to match the books.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { demo } from './demo.mjs';
import { connect } from './db.mjs';
import { build } from '../src/lib/workbook.ts';
import { workbook, serial } from '../src/lib/xlsx.ts';
import { cashOf, headOffice, tally } from '../src/lib/derive.ts';

async function books(name) { await demo(name); const db = await connect(name); return { db, H: (await db.q(`select user_id from books.members where email = 'hayat@example.com'`))[0].user_id }; }
/** Reads a sheet back as rows of plain values. */
function unzip(buf) { const out = {}; let at = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])); const n = buf.readUInt16LE(at + 10); let p = buf.readUInt32LE(at + 16); for (let i = 0; i < n; i++) { const way = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), full = buf.readUInt32LE(p + 24), l = buf.readUInt16LE(p + 28), h = buf.readUInt32LE(p + 42), name = buf.toString('utf8', p + 46, p + 46 + l), from = h + 30 + buf.readUInt16LE(h + 26), raw = buf.subarray(from, from + size), body = way ? inflateRawSync(raw) : raw; assert.equal(body.length, full); out[name] = body.toString('utf8'); p += 46 + l; } return out; }
const plain = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
function open(buf) {
  const f = unzip(buf), words = [...f['xl/sharedStrings.xml'].matchAll(/<t xml:space="preserve">([^]*?)<\/t>/g)].map((m) => plain(m[1])), names = [...f['xl/workbook.xml'].matchAll(/<sheet name="([^"]*)"/g)].map((m) => plain(m[1]));
  return Object.fromEntries(names.map((n, i) => [n, [...f[`xl/worksheets/sheet${i + 1}.xml`].matchAll(/<row [^>]*>([^]*?)<\/row>/g)].map((r) => [...r[1].matchAll(/<c r="([A-Z]+)\d+" s="\d+"(?: t="(s)")?(?:\/>|>(?:<f>[^<]*<\/f>)?<v>([^<]*)<\/v><\/c>)/g)].map((c) => (c[3] === undefined ? null : c[2] ? words[c[3]] : Number(c[3]))))]));
}
const cents = (n) => Math.round(n * 100);

test('the Excel file of every business, and of all of them, matches the books', async () => {
  const { db, H } = await books('excel'), read = (n, p = {}) => db.read(H, n, p), s = await read('snapshot'), ho = headOffice(s); mkdirSync('/tmp/excel', { recursive: true });
  for (const scope of [null, ...s.businesses.map((b) => b.id)]) for (const [from, to] of [['', s.today], [s.today.slice(0, 8) + '01', s.today]]) {
    const p = { business_id: scope, from, to }, report = await read('report', p), months = await read('sheet', { ...p, part: 'months' }), entries = await read('sheet', p), { title, sheets } = build(s, { scope, from, to, report, months, entries });
    const buf = Buffer.from(await (await workbook(sheets, { colour: '#1f4e8c', lakh: true, title, by: 'x' })).arrayBuffer()), x = open(buf), label = `${title} ${from}`; if (!from) writeFileSync(`/tmp/excel/${scope ?? 'all'}.xlsx`, buf);
    // money: the running total ends at the money of the report, and at the money in hand
    const all = x['All entries'], body = all.slice(3, -1), col = (n) => all.find((r) => r.includes('Date')).indexOf(n), last = body.at(-1); assert.equal(cents(last[col('Money in hand')]), report.closing_money, label); assert.equal(report.closing_money, cashOf(s, scope), label);
    assert.equal(cents(all.at(-1)[col('Money in')]) - cents(all.at(-1)[col('Money out')]), report.closing_money - report.opening_money, label);
    // earned, spent and profit by month are those of the report
    const net = report.period.reduce((t, [, n]) => t - n, 0), sheet = x['Month by month']; assert.equal(cents(sheet.at(-1).at(-1)), net, label); assert.equal(cents(sheet.at(-1).slice(1, -1).reduce((a, b) => a + b, 0)), net, label);
    const sum = x.Summary, value = (k) => sum.find((r) => r[0] === k)?.[1]; assert.equal(cents(value('Profit')), net, label); assert.equal(cents(value('Money in hand')), cashOf(s, scope), label);
    if (scope === null) { const rows = sum.slice(sum.findIndex((r) => r[0] === 'Businesses') + 1).slice(0, s.businesses.length); assert.deepEqual(rows.map((r) => r[0]), s.businesses.map((b) => b.name)); assert.equal(cents(rows.reduce((t, r) => t + r[2], 0)), cashOf(s, null)); assert.equal(cents(rows.reduce((t, r) => t + r[5], 0)), net, label); }
    if (x.Products) assert.equal(cents(x.Products.at(-1).at(-1)), s.products.filter((g) => scope === null || g.business_id === scope).reduce((t, g) => t + g.value, 0));
  }
  // where the money comes from always adds up to the money in hand
  for (const scope of [null, ...s.businesses.map((b) => b.id)]) assert.equal(tally(s, scope).reduce((t, r) => t + r.v, 0), cashOf(s, scope));
  assert.ok(tally(s, ho).some((r) => r.name === 'Sent to your businesses' && r.v < 0)); await db.end();
});
test('entries come in pages, voided ones stay out', async () => {
  const { db, H } = await books('excel_pages'), read = (p) => db.read(H, 'sheet', p), all = await read({}), mid = all[10], rest = await read({ after_day: mid.day, after_id: mid.id }); assert.deepEqual(rest, all.slice(11));
  const kill = all.find((e) => e.kind === 'expense'); await db.write(H, 'void', { txn_id: String(kill.id) }); assert.equal((await read({})).length, all.length - 1);
  await assert.rejects(db.read(null, 'sheet', {})); await db.end();
});
test('odd names and long texts make a sound file', async () => {
  const text = '=1+1 <b>&"আমার ঘর"\u0007 ৳', buf = Buffer.from(await (await workbook([{ name: 'a/b:c*?[x]', cols: [10], rows: [[text, { v: 1.5, look: 'money' }]] }, { name: 'A b c   x', cols: [10], rows: [['x'.repeat(3000)]] }], { colour: '#006a4e', lakh: false, title: '<T>', by: '&' })).arrayBuffer()), x = open(buf), names = Object.keys(x);
  assert.equal(new Set(names.map((n) => n.toLowerCase())).size, 2); assert.ok(names.every((n) => n.length <= 31 && !/[[\]:*?/\\]/.test(n))); assert.deepEqual(x[names[0]][0], [text.replace('\u0007', ''), 1.5]); assert.equal(serial('2026-12-30'), 46386);
});
