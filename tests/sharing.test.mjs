// Head office and its businesses: owners per business, money sent, months shared, loans, and the step up from the version before.
import test, { before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fresh, connect, BASE, ONBOARD } from './db.mjs';

let db, H, snap;
const P = (x) => Math.round(x * 100), no = (promise, re) => assert.rejects(promise, re);
const w = async (name, p) => { const r = await db.write(H, name, p); snap = r.data; return r.result; };
const e = (kind, p) => w('entry', { kind, day: '2026-12-10', business_id: 2, money: 1000, ...p });
const bal = (acc, biz) => snap.balances.filter((b) => b[1] === acc && (!biz || b[0] === biz)).reduce((s, b) => s + b[2], 0);
const sharesOf = (b) => snap.shares.filter((x) => x.business_id === b).map((x) => [x.from, x.owner_id, x.share, x.salary]);
const net = (m, b) => snap.profits.filter((x) => x[0] === m && x[1] === b).reduce((s, x) => s + x[2], 0);

before(async () => {
  db = await fresh('sharing'); H = await db.user('hayat@example.com');
  await db.q(`select books.add_member('hayat@example.com', 'HAYAT')`); await w('onboard', ONBOARD);
});
after(() => db.end());
afterEach(async () => { assert.deepEqual(await db.read(H, 'check'), []); });

test('a new company: the owners hold the head office, the head office holds the businesses', async () => {
  assert.deepEqual(sharesOf(1), [['2000-01', 1, 50, 0], ['2000-01', 2, 50, 0]]); assert.deepEqual(sharesOf(3), [['2000-01', null, 100, 0]]);
  const id = (await w('business_save', { name: 'Tea Room', code: 'TR' })).id; assert.deepEqual(sharesOf(id), [['2000-01', null, 100, 0]]);
});

test('owners of one business, from the start and from a month on', async () => {
  await w('shares_save', { business_id: 2, from: '', rows: [{ head: true, share: '70' }, { name: 'Rakib', share: '30', salary: '5' }] });
  const r = snap.owners.find((o) => o.name === 'Rakib'); assert.equal(r.share, 0); assert.deepEqual(sharesOf(2), [['2000-01', null, 70, 0], ['2000-01', r.id, 30, 5]]);
  await w('shares_save', { business_id: 2, from: '2026-12', rows: [{ head: true, share: '60' }, { owner_id: r.id, name: 'Rakib Hasan', share: '40', salary: '5' }] });
  assert.equal(sharesOf(2).length, 4); assert.equal(snap.owners.find((o) => o.id === r.id).name, 'Rakib Hasan');
  assert.deepEqual(snap.owners.filter((o) => o.share).map((o) => o.share), [50, 50]);
  const bad = (rows, re, b = 2) => no(w('shares_save', { business_id: b, rows }), re);
  await bad([{ head: true, share: '70' }], /add up/); await bad([{ head: true, share: '50' }, { name: 'HAYAT', share: '50' }], /cannot own itself/, 1);
  await bad([{ name: 'A', share: '50' }, { name: 'a', share: '50' }], /same name/); await bad([{ name: 'A', share: '101' }], /between 0 and 100/); await bad([], /at least one/);
  await bad([{ name: 'A', share: '50', salary: '60' }, { name: 'B', share: '50', salary: '60' }], /more than 100/);
  await no(w('shares_save', { business_id: 2, from: '2027-01', rows: [{ head: true, share: '100' }] }), /not started/);
  assert.equal(sharesOf(2).length, 4); assert.equal(snap.owners.some((o) => o.name === 'A'), false);
});

test('head office funds a business, and part of it comes back', async () => {
  await e('owner_add', { business_id: 1, owner_id: 1, amount: P(200000) });
  await e('business_transfer', { business_id: 1, to_business_id: 2, from: 1000, to: 1020, amount: P(80000) });
  await e('business_transfer', { business_id: 2, to_business_id: 1, from: 1020, to: 1000, amount: P(10000) });
  assert.equal(bal(1000, 1), P(130000)); assert.equal(bal(1020, 2), P(70000));
  assert.deepEqual(snap.funds.sort(), [[1, 2, P(70000)], [2, 1, -P(70000)]]); assert.equal(bal(1600) + bal(2200), 0);
});

let staff, rakib;
test("salary paid next month is still last month's cost", async () => {
  staff = (await w('employee_save', { business_id: 2, name: 'Tania', salary: P(12000), profit_pct: '2' })).id; rakib = snap.owners.find((o) => o.name === 'Rakib Hasan').id;
  await e('income', { category: 4100, amount: P(60000), day: '2026-11-20', money: 1020 });
  const id = (await e('salary', { employee_id: staff, amount: P(12000), month: '2026-11', day: '2026-12-03', money: 1020 })).txn_id;
  assert.equal(net('2026-11', 2), P(48000)); assert.equal(net('2026-12', 2), 0); assert.equal(snap.employees[0].profit_pct, 2);
  const nov = await db.read(H, 'report', { business_id: 2, from: '2026-11-01', to: '2026-11-30' }), dec = await db.read(H, 'report', { business_id: 2, from: '2026-12-01', to: '2026-12-29' });
  assert.deepEqual(nov.period.sort(), [[4100, -P(60000)], [5200, P(12000)]]); assert.deepEqual(dec.period, []);
  assert.equal(nov.closing_money, P(60000)); assert.equal(dec.closing_money, bal(1020, 2)); assert.equal(dec.opening_money + dec.cash_flow.reduce((t, x) => t + x[1], 0), dec.closing_money);
  const cost = await db.read(H, 'expenses', { month: '2026-11', business_id: 2 }); assert.deepEqual(cost.map((x) => [x.id, x.cost, x.accounts]), [[id, P(12000), [5200]]]);
  assert.deepEqual(await db.read(H, 'expenses', { month: '2026-12' }), []); await no(db.read(H, 'expenses', {}), /Choose the month/);
});

test('sharing a month: salaries, profit and the head office part in one entry', async () => {
  const rows = [{ what: 'salary', owner_id: rakib, amount: P(2400) }, { what: 'salary', employee_id: staff, from_profit: true, amount: P(960) }, { what: 'profit', owner_id: rakib, amount: P(13000) }, { what: 'head', amount: P(30000) }];
  const before = bal(1020, 2), id = (await w('share_out', { day: '2026-12-05', business_id: 2, month: '2026-11', money: 1020, to: 1010, rows: undefined, items: rows })).txn_id;
  assert.equal(bal(1020, 2), before - P(46360)); assert.equal(bal(1010, 1), P(30000)); assert.equal(bal(3400), 0); assert.equal(bal(3400, 2), P(30000));
  assert.equal(net('2026-11', 2), P(48000 - 3360)); assert.equal(net('2026-12', 2), 0);
  const paid = snap.paid.filter((x) => x.month === '2026-11' && x.business_id === 2); assert.deepEqual(paid.map((x) => [x.account_id, x.owner_id, x.employee_id, x.amount]).sort(), [[3100, rakib, null, P(13000)], [3400, null, null, P(30000)], [5200, null, staff, P(12000)], [5250, null, staff, P(960)], [5250, rakib, null, P(2400)]]);
  assert.deepEqual(snap.stakes.find((x) => x[0] === rakib), [rakib, 2, 0, P(13000), P(2400)]);
  const row = snap.recent.find((x) => x.id === id); assert.equal(row.kind, 'profit_share'); assert.equal(row.amount, P(46360)); assert.ok(row.parts.includes('November 2026'));
  for (const business_id of [null, 1, 2]) { const r = await db.read(H, 'report', { business_id }), type = (x) => snap.accounts.find((a) => a.id === x).type, sum = (t) => r.balance.filter((b) => type(b[0]) === t).reduce((s, b) => s + b[1], 0); assert.equal(sum('Asset'), -sum('Liability') - sum('Equity') + r.earned_to_date); }
  await w('void', { txn_id: id }); assert.equal(bal(1020, 2), before); assert.equal(bal(1010, 1), 0); assert.equal(net('2026-11', 2), P(48000));
  const run = (await w('share_out', { day: '2026-12-05', business_id: 2, month: '2026-11', money: 1020, items: [{ what: 'salary', employee_id: staff, amount: P(100) }] })).txn_id; assert.equal(snap.recent.find((x) => x.id === run).kind, 'salary_run');
  const bad = (p, re) => no(w('share_out', { day: '2026-12-05', business_id: 2, month: '2026-11', money: 1020, items: [{ what: 'head', amount: 5 }], ...p }), re);
  await bad({ month: '' }, /Choose the month/); await bad({ month: '2027-02' }, /not started/); await bad({ business_id: 1 }, /cannot send to itself/); await bad({ items: [{ what: 'head', amount: 0 }] }, /at least one amount/);
  await bad({ items: [{ what: 'salary', employee_id: 999, amount: 5 }] }, /staff member/); await bad({ business_id: 3, items: [{ what: 'salary', employee_id: staff, amount: 5 }] }, /staff member/); await bad({ items: [{ what: 'gift', amount: 5 }] }, /who gets it/);
});

test('a loan with a monthly plan', async () => {
  await e('investment_in', { deal: 'Loan', party_name: 'City Bank', amount: P(100000), day: '2026-11-02', charge_pct: '1.5', back_pct: '10' });
  const a = snap.agreements[0]; assert.deepEqual([a.charge_pct, a.back_pct], [1.5, 10]);
  await w('agreement_save', { id: a.id, charge_pct: '2', back_pct: '5', terms: 'On the 5th' }); assert.deepEqual([snap.agreements[0].charge_pct, snap.agreements[0].terms, snap.agreements[0].closed], [2, 'On the 5th', false]);
  await no(w('agreement_save', { id: a.id, charge_pct: '200' }), /between 0 and 100/);
  await e('loan_repay', { party_id: a.party_id, principal: P(5000), interest: P(2000), month: '2026-11', day: '2026-12-04' });
  assert.deepEqual(snap.loan_paid, [['2026-11', 2, a.party_id, P(5000), P(2000)]]); assert.equal(snap.positions[0].amount, P(95000));
  await e('opening', { what: 'loan', party_name: 'Old lender', amount: P(900) }); assert.equal(snap.agreements.length, 2);
});

test('purchases of a month with their items', async () => {
  await w('purchase', { day: '2026-12-11', business_id: 3, money: 1000, paid: P(100), party_name: 'Factory', items: [{ name: 'Mug', qty: '10', cost: P(30) }, { name: 'Lid', qty: '4', cost: P(5) }] });
  const [x] = await db.read(H, 'purchases', { month: '2026-12' }); assert.deepEqual([x.supplier, x.amount, x.open, x.items.map((i) => [i.name, i.qty, i.value])], ['Factory', P(320), P(220), [['Mug', 10, P(300)], ['Lid', 4, P(20)]]]);
  assert.ok(x.parts.includes('10 Mug, 4 Lid')); assert.deepEqual(await db.read(H, 'purchases', { month: '2026-11' }), []); assert.deepEqual(await db.read(H, 'purchases', { month: '2026-12', business_id: 2 }), []);
});

test('stepping up from the version before changes no figure', async () => {
  const name = 'stepup', url = `${BASE}/${name}`, sql = (...a) => execFileSync('psql', ['-q', '-v', 'ON_ERROR_STOP=1', ...a], { stdio: ['ignore', 'pipe', 'pipe'] }).toString();
  sql(`${BASE}/postgres`, '-c', `drop database if exists "${name}"`, '-c', `create database "${name}"`);
  const files = readdirSync('supabase/migrations').sort().map((f) => 'supabase/migrations/' + f), old = files.filter((f) => f < 'supabase/migrations/20261229000005');
  for (const f of ['tests/supabase-stub.sql', ...old]) sql('-1', url, '-f', f);
  const o = await connect(name), h = await o.user('hayat@example.com'); await o.q(`select books.add_member('hayat@example.com', 'HAYAT')`);
  const go = async (n, p) => (await o.write(h, n, p)).data; await go('onboard', ONBOARD);
  await go('entry', { kind: 'owner_add', day: '2026-12-01', business_id: 1, owner_id: 1, amount: 5000000, money: 1000 }); await go('entry', { kind: 'expense', day: '2026-12-02', business_id: 4, category: 5800, amount: 259600, paid_by: '1010' });
  await go('purchase', { day: '2026-12-02', business_id: 4, money: 1000, paid: 556000, items: [{ name: 'Lamp', qty: '10', cost: 55600 }] }); await go('employee_save', { business_id: 2, name: 'Tania', salary: 5 }); await go('entry', { kind: 'opening', what: 'loan', party_name: 'Bank', amount: 77, day: '2026-12-01', business_id: 2 });
  await go('entry', { kind: 'salary', day: '2026-12-03', employee_id: 1, amount: 700, month: '2026-11', money: 1000 });
  const was = await o.read(h, 'snapshot'); for (const f of files.filter((f) => !old.includes(f))) sql('-1', url, '-f', f); const now = await o.read(h, 'snapshot');
  const sort = (x) => x.map(String).sort(); assert.deepEqual(sort(now.balances), sort(was.balances)); assert.deepEqual(now.owners, was.owners); assert.deepEqual(now.products, was.products);
  assert.deepEqual(await o.read(h, 'check'), []); assert.equal(now.shares.length, 5); assert.equal(now.agreements.length, 1);
  await go('owners_save', { owners: [{ id: 1, name: 'HAYAT', share: '60' }, { id: 2, name: 'SUMON', share: '40' }] }); assert.deepEqual((await o.read(h, 'snapshot')).owners.map((x) => x.share), [60, 40]); await o.end(); // an app from before the update still works
});
