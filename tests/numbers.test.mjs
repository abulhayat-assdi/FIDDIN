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
import { splitProfit, periodDates } from '../src/lib/derive.ts';
test('profit split always adds up', () => {
  for (const t of [1, 3, 101, -101, 12345677, 0]) for (const s of [[50, 50], [33.333, 33.333, 33.334], [100], [60, 40, 0]]) assert.equal(splitProfit(t, s).reduce((a, b) => a + b, 0), t);
});
test('periods', () => { assert.deepEqual(periodDates('year', '2026-12-29', 7), ['2026-07-01', '2026-12-29']); assert.deepEqual(periodDates('year', '2027-02-01', 7), ['2026-07-01', '2027-02-01']); assert.deepEqual(periodDates('last', '2027-01-15', 7), ['2026-12-01', '2026-12-31']); });
