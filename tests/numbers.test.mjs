import test from 'node:test';
import assert from 'node:assert/strict';
import * as f from '../src/lib/format.ts';
test('typed amounts become exact paisa', () => {
  for (const [t, p] of [['1,250.50', 125050], ['0.1', 10], ['.05', 5], ['১২৩.৪৫', 12345], ['1,00,000', 10000000], ['', 0], ['4.35', 435], ['1.005', null], ['-5', null], ['abc', null], ['1e5', null], ['.', null], ['9999999999999.99', 999999999999999]]) assert.equal(f.toPaisa(t), p, t);
  for (let i = 0; i < 20000; i++) assert.equal(f.toPaisa(f.plain(i)), i);
});
test('quantity times price rounds like the database', () => { assert.equal(f.times(333, 3), 999); assert.equal(f.times(101, 0.5), 51); assert.equal(f.times(100000000000, 1.005), 100500000000); });
test('lakh and thousand grouping', () => {
  assert.equal(f.money(71773050), '৳7,17,730.50'); assert.equal(f.money(-100), '−৳1'); assert.equal(f.money(1000000000000), '৳10,00,00,00,000'); assert.equal(f.brief(15000000), '1.5L');
  f.style.lakh = false; assert.equal(f.money(71773050), '৳717,730.50'); f.style.lakh = true;
});
test('days', () => { assert.equal(f.shiftDay('2026-03-01', -1), '2026-02-28'); assert.equal(f.shiftMonth('2027-01', -1), '2026-12'); assert.equal(f.shiftMonth('2026-12', 1), '2027-01'); assert.equal(f.dayName('2026-12-28', '2026-12-29'), 'Yesterday'); });
import { splitProfit, periodDates, loansIn, monthSheet, monthsOf, sharesIn, standings } from '../src/lib/derive.ts';
test('profit split always adds up', () => {
  for (const t of [1, 3, 101, -101, 12345677, 0]) for (const s of [[50, 50], [33.333, 33.333, 33.334], [100], [60, 40, 0]]) assert.equal(splitProfit(t, s).reduce((a, b) => a + b, 0), t);
});
test('periods', () => { assert.deepEqual(periodDates('year', '2026-12-29', 7), ['2026-07-01', '2026-12-29']); assert.deepEqual(periodDates('year', '2027-02-01', 7), ['2026-07-01', '2027-02-01']); assert.deepEqual(periodDates('last', '2027-01-15', 7), ['2026-12-01', '2026-12-31']); });

// Head office 1, business 2 with an investor from December on, business 3 that lost money.
const snap = (x = {}) => ({ today: '2026-12-29', businesses: [{ id: 1, name: 'HO', head_office: true, active: true }, { id: 2, name: 'AG', active: true }, { id: 3, name: 'SP', active: true }], accounts: [[1000, 'Cash', 'Asset', 'money'], [2100, 'Loans', 'Liability'], [3300, 'x', 'Equity'], [3400, 'x', 'Equity'], [4100, 'Service', 'Income'], [5000, 'Goods', 'Expense'], [5200, 'Salaries', 'Expense'], [5250, 'From profit', 'Expense'], [5300, 'Rent', 'Expense']].map(([id, name, type, kind]) => ({ id, name, type, kind: kind || 'system', active: true })),
  owners: [{ id: 1, name: 'H' }, { id: 2, name: 'S' }, { id: 9, name: 'R' }], employees: [{ id: 5, business_id: 2, name: 'T', active: true, salary: 1000, profit_pct: 10, join_date: null }], parties: [{ id: 7, name: 'Bank' }], products: [], dues: [], agreements: [], positions: [], recent: [], balances: [], stakes: [], funds: [], paid: [], loan_paid: [], profits: [], months: [],
  shares: [[1, '2000-01', 1, 50, 0], [1, '2000-01', 2, 50, 20], [2, '2000-01', null, 100, 0], [2, '2026-12', null, 70, 0], [2, '2026-12', 9, 30, 10], [3, '2000-01', null, 100, 0]].map(([business_id, from, owner_id, share, salary]) => ({ business_id, from, owner_id, share, salary })), ...x });
test('a month is shared: costs, loan, salaries, then ownership', () => {
  const s = snap({ months: [['2026-12', 2, 4100, -100000], ['2026-12', 2, 5000, 20000], ['2026-12', 2, 5300, 10000], ['2026-12', 3, 5300, 5000], ['2026-12', 1, 5300, 3000]],
    agreements: [{ id: 1, direction: 'In', kind: 'Loan', party_id: 7, business_id: 2, amount: 100000, charge_pct: 2, back_pct: 5, closed: false, day: '2026-10-05' }], positions: [{ account_id: 2100, party_id: 7, business_id: 2, amount: 95000 }], loan_paid: [['2026-12', 2, 7, 5000, 0]] });
  const m = monthSheet(s, 2, '2026-12'); assert.equal(m.profit, 70000);
  assert.deepEqual(m.loans.map((l) => [l.owed, l.charge, l.back, l.leftCharge, l.leftBack]), [[100000, 2000, 5000, 2000, 0]]); assert.equal(m.pool, 63000);
  assert.deepEqual(m.salaries.map((p) => [p.name, p.amount]), [['R', 6300], ['T', 6300]]); assert.equal(m.divide, 50400); assert.deepEqual(m.parts.map((p) => [p.what, p.amount]), [['head', 35280], ['profit', 15120]]);
  const h = monthSheet(s, 1, '2026-12'); assert.deepEqual(h.from.map((x) => x.amount), [35280, -5000]); assert.equal(h.pool, 27280); assert.deepEqual([...h.salaries, ...h.parts].map((p) => [p.name, p.amount]), [['S', 5456], ['H', 10912], ['S', 10912]]);
  assert.equal(monthsOf(s, 1, 1)[0].profit, h.profit); assert.equal(monthSheet(s, 3, '2026-12').parts[0].amount, -5000); assert.equal(monthSheet(s, 2, '2026-11').pool, -7000);
  assert.deepEqual(loansIn(s, null, '2026-10').map((l) => [l.owed, l.charge]), [[0, 0]]); assert.equal(loansIn(s, null, '2026-11')[0].charge, 2000);
});
test('shares count from their month on, and what everyone has adds up to the whole', () => {
  const s = snap({ profits: [['2026-11', 2, 1001], ['2026-12', 2, 2000], ['2026-12', 3, -700], ['2026-12', 1, -300]], stakes: [[1, 1, 5000, 100, 0], [9, 2, 800, 50, 60]] });
  assert.deepEqual(sharesIn(s, 2, '2026-11').map((x) => x.share), [100]); assert.deepEqual(sharesIn(s, 2, '2027-03').map((x) => x.share), [70, 30]);
  const all = standings(s, null), by = Object.fromEntries(all.map((x) => [x.name, x])); assert.equal(by.R.profit, 600); assert.equal(by.H.profit + by.S.profit, 1001 + 1400 - 700 - 300);
  assert.equal(all.reduce((t, x) => t + x.balance, 0), 1001 + 2000 - 700 - 300 + 5800 - 150); assert.deepEqual(standings(s, 2).map((x) => [x.name, x.profit]), [['HO', 2401], ['R', 600]]);
});
