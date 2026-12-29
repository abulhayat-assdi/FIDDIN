// Fills a clean local database with a year of made-up entries. node tests/demo.mjs [name] [empty]
import { fresh, ONBOARD } from './db.mjs';
export async function demo(name = 'demo', empty = false) {
  const db = await fresh(name), H = await db.user('hayat@example.com'), S = await db.user('sumon@example.com');
  await db.q(`update auth.users set password = 'sample-only-1'`);
  await db.q(`select books.add_member('hayat@example.com', 'HAYAT'), books.add_member('sumon@example.com', 'SUMON')`);
  let snap = (await db.write(H, 'onboard', ONBOARD)).data;
  if (empty) { await db.end(); return; }
  const T = snap.today, P = (x) => Math.round(x * 100), w = async (n, p, who = H) => { const r = await db.write(who, n, p); snap = r.data; return r.result; }, e = (kind, p, who) => w('entry', { kind, ...p, amount: p.amount && P(p.amount) }, who);
  const m = (i) => { const d = new Date(Date.UTC(+T.slice(0, 4), +T.slice(5, 7) - 1 - i, 1)); return d.toISOString().slice(0, 7); }, day = (i, d) => { const x = `${m(i)}-${String(d).padStart(2, '0')}`; return x > T ? T : x; };
  const [HO, AG, SH, SP] = snap.businesses.map((b) => b.id), [h, s] = snap.owners.map((o) => o.id), last = 10;
  await w('settings_save', { invoice_address: 'House 12, Road 5, Dhaka', invoice_phone: '01700-000000' });
  await e('owner_add', { day: day(last, 2), business_id: AG, owner_id: h, amount: 300000, money: 1010 }); await e('owner_add', { day: day(last, 2), business_id: SH, owner_id: s, amount: 240000, money: 1010 }, S);
  await e('transfer', { day: day(last, 3), business_id: AG, from: 1010, to: 1000, amount: 90000 }); await e('transfer', { day: day(last, 3), business_id: SH, from: 1010, to: 1020, amount: 60000 });
  await e('owner_add', { day: day(last, 4), business_id: SP, owner_id: s, amount: 80000, money: 1020 }, S); await e('owner_add', { day: day(last, 4), business_id: HO, owner_id: h, amount: 120000, money: 1000 });
  const g = async (business_id, name, price, low, sku) => (await w('product_save', { business_id, name, sale_price: P(price), reorder_level: String(low), sku })).id;
  const jar = await g(AG, 'Glass spice jar set', 850, 20, 'AG-01'), rack = await g(AG, 'Bamboo dish rack', 1250, 10, 'AG-02'), lamp = await g(SP, 'Clip desk lamp', 990, 15, 'SP-01'), bag = await g(SH, 'Jute tote, printed', 420, 100, 'SH-01');
  const buy = (i, d, business_id, product_id, qty, cost, money) => w('purchase', { day: day(i, d), business_id, party_name: 'Karim Traders', items: [{ product_id, qty, cost: P(cost) }], paid: P(cost) * qty, money });
  await buy(last, 5, AG, jar, 160, 420, 1000); await buy(last, 5, AG, rack, 60, 700, 1010); await buy(last - 1, 5, SP, lamp, 110, 450, 1020); await buy(last, 6, SH, bag, 500, 190, 1010);
  const names = ['Rahim Store', 'Nadia Akter', 'Dhaka Home Mart', 'Bashundhara Gifts', 'Farhan', 'Green Leaf Cafe'], vol = [12, 18, 14, 22, 27, 18, 26, 22, 34, 30, 21];
  const sale = (i, d, business_id, product_id, qty, price, money, n, short = 0) => w('sale', { day: day(i, d), business_id, party_name: names[n % 6], items: [{ product_id, qty, price: P(price) }], delivery: P(60), paid: P(qty * price + 60 - short), money, due_date: short ? `${m(0)}-20` : '' });
  for (let i = last; i >= 0; i--) {
    const q = vol[last - i];
    if (i === 6) { await buy(i, 4, AG, jar, 200, 425, 1020); await buy(i, 5, SH, bag, 600, 188, 1010); await buy(i, 5, AG, rack, 60, 690, 1010); await buy(i, 6, SP, lamp, 120, 455, 1030); }
    await sale(i, 8, AG, jar, q, 850, 1020, i); await sale(i, 14, AG, rack, Math.round(q / 3), 1250, 1000, i + 1);
    if (i < last) await sale(i, 11, SP, lamp, Math.round(q * 0.7), 990, 1030, i + 2); await sale(i, 17, SH, bag, q * 3, 420, 1010, i + 3, i === 0 ? 6520 : 0);
    await e('expense', { day: day(i, 3), business_id: HO, category: 5300, amount: 9000, paid_by: '1000', party_name: 'Landlord' }); await e('expense', { day: day(i, 9), business_id: AG, category: 5100, channel: 'Facebook', amount: 4200 + q * 160, paid_by: '1020' }, S);
    await e('expense', { day: day(i, 12), business_id: SH, category: 5500, amount: 2400 + i * 130, paid_by: '1010', note: 'Courier' }); await e('expense', { day: day(i, 15), business_id: SP, category: 5100, channel: 'TikTok', amount: i === 3 ? 16500 : 2900, paid_by: '1030' });
  }
  await e('expense', { day: day(0, 4), business_id: AG, category: 5600, amount: 3200, paid_by: 'credit', party_name: 'Box House', due_date: `${m(0)}-10` });
  // Amar Ghor also sells a monthly plan.
  const ag = snap.businesses.find((b) => b.id === AG); await w('business_save', { ...ag, subscriptions: 'true' });
  for (let i = 6; i >= 0; i--) await w('subscription', { day: day(i, 7), business_id: AG, money: 1020, month: m(i), items: [{ plan: 'Basic', users: String(18 + (6 - i) * 4), price: P(300) }, { plan: 'Pro', users: String(3 + (6 - i)), price: P(750) }] });
  const tania = (await w('employee_save', { name: 'Tania', designation: 'Packing', business_id: AG, salary: P(12000), join_date: day(4, 1) })).id, imran = (await w('employee_save', { name: 'Imran', designation: 'Delivery', business_id: SH, salary: P(14000), join_date: day(4, 1) })).id;
  await e('salary', { day: day(1, 28), employee_id: tania, amount: 12000, money: 1000, month: m(1) }); await e('salary_advance', { day: day(0, 6), employee_id: imran, amount: 3000, money: 1010 });
  await e('investment_in', { day: day(3, 2), business_id: SH, deal: 'Loan', party_name: 'City Bank', amount: 100000, money: 1010, end_date: T }); await e('investment_out', { day: day(2, 2), business_id: HO, party_name: 'Meghna Foods', amount: 15000, money: 1000 });
  await w('agreement_save', { id: snap.agreements.find((a) => a.kind === 'Loan').id, charge_pct: '1.5', back_pct: '5', end_date: T, terms: 'On the 5th of every month' });
  // An investor holds a fifth of Amar Ghor, and Single Products runs on money from the head office. Last month is not shared yet.
  await w('shares_save', { business_id: AG, from: m(4), rows: [{ head: true, share: '80' }, { name: 'Rakib', share: '20', salary: '5' }] });
  await e('business_transfer', { day: day(1, 2), business_id: HO, to_business_id: SP, from: 1000, to: 1020, amount: 12000 });
  await w('share_out', { day: day(1, 5), business_id: AG, month: m(2), money: 1020, to: 1000, items: [{ what: 'head', amount: P(9000) }, { what: 'profit', owner_id: snap.owners.find((o) => o.name === 'Rakib').id, amount: P(2250) }] });
  await e('asset_buy', { day: day(2, 20), business_id: HO, asset_name: 'Laptop', asset_category: 'Computer', amount: 48000, paid_by: `owner:${h}`, keeper: 'SUMON', place: 'Office' });
  await e('owner_take', { day: day(0, 18), business_id: AG, owner_id: h, amount: 15000, money: 1000 }); await e('owner_take', { day: T, business_id: SH, owner_id: s, amount: 10000, money: 1010 }, S);
  await w('party_save', { id: snap.parties.find((p) => p.name === 'Bashundhara Gifts').id, name: 'Bashundhara Gifts', type: 'Customer', phone: '01700-000001' });
  await db.write(H, 'backup_done', {}); await db.end();
}
if (import.meta.url === `file://${process.argv[1]}`) await demo(process.argv[2], process.argv[3] === 'empty');
