import test, { before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { fresh, uuid, ONBOARD } from './db.mjs';

let db, H, S, snap;
const P = (x) => Math.round(x * 100);
const w = async (name, p, id) => { const r = await db.write(H, name, p, id); snap = r.data; return r.result; };
const e = (kind, p) => w('entry', { kind, day: '2026-12-10', business_id: 2, money: 1000, ...p });
const no = (promise, re) => assert.rejects(promise, re);
const bal = (acc, biz) => snap.balances.filter((b) => b[1] === acc && (!biz || b[0] === biz)).reduce((s, b) => s + b[2], 0);
const party = (n) => snap.parties.find((x) => x.name === n).id;
const good = (n) => snap.products.find((x) => x.name === n);
const due = (acc, n) => snap.dues.filter((d) => d.account_id === acc && d.party_id === party(n)).reduce((s, d) => s + d.amount, 0);

before(async () => {
  db = await fresh('rules');
  H = await db.user('hayat@example.com'); S = await db.user('sumon@example.com');
  await db.q(`select books.add_member('hayat@example.com', 'HAYAT'), books.add_member('sumon@example.com', 'SUMON')`);
  await w('onboard', ONBOARD);
});
after(() => db.end());
afterEach(async () => { assert.deepEqual(await db.read(H, 'check'), []); });

test('first run', async () => {
  assert.equal(snap.businesses.length, 4); assert.equal(snap.businesses[0].name, 'FIDDIN head office'); assert.equal(snap.owners[1].name, 'SUMON');
  await no(w('onboard', ONBOARD), /already set up/);
});

test('only members get in', async () => {
  const X = await db.user('stranger@example.com');
  await no(db.read(X, 'snapshot'), /no access/); await no(db.write(X, 'entry', {}), /no access/);
  await no(db.read(null, 'snapshot'), /no access/);
  await no(db.as(null, 'anon', (c) => c.query(`select public.book_read('snapshot')`)), /permission denied/);
  await no(db.as(null, 'anon', (c) => c.query(`select public.book_write('entry','{}',gen_random_uuid())`)), /permission denied/);
  await no(db.as(H, 'authenticated', (c) => c.query('select * from books.lines')), /permission denied/);
  await no(db.as(H, 'authenticated', (c) => c.query(`select books.add_member('stranger@example.com','x')`)), /permission denied/);
  const put = (u, bucket = 'receipts') => db.as(u, 'authenticated', (c) => c.query('insert into storage.objects (bucket_id, name) values ($1, $2)', [bucket, 'x']));
  await put(H); await no(put(X), /row-level security/); await no(put(H, 'other'), /row-level security/);
  assert.equal((await db.as(X, 'authenticated', (c) => c.query('select * from storage.objects'))).rows.length, 0);
  await no(w('member_add', { email: 'nobody@example.com' }), /no login/);
  await db.q(`insert into auth.users (email, email_confirmed_at) values ('half@example.com', null)`);
  await no(w('member_add', { email: 'half@example.com' }), /no login/);
  await w('member_add', { email: 'Stranger@example.com', name: 'New' }); await db.read(X, 'version');
  await w('member_remove', { user_id: X }); await no(db.read(X, 'version'), /no access/);
  await no(w('member_remove', { user_id: H }), /yourself/);
});

test('every table has row level security and no table grants', async () => {
  assert.equal((await db.q(`select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='books' and relkind='r' and not relrowsecurity`)).length, 0);
  assert.equal((await db.q(`select 1 from information_schema.role_table_grants where table_schema='books' and grantee in ('anon','authenticated','PUBLIC')`)).length, 0);
  assert.equal((await db.q(`select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='books' and has_function_privilege('authenticated', p.oid, 'execute')`)).length, 0);
});

test('money entries', async () => {
  await e('owner_add', { business_id: 1, owner_id: 1, amount: P(100000) });
  await e('owner_add', { business_id: 1, owner_id: 2, amount: P(100000), money: 1010 });
  await e('business_transfer', { business_id: 1, to_business_id: 2, from: 1000, to: 1000, amount: P(50000) });
  await e('expense', { category: 5100, channel: 'Facebook', paid_by: '1000', amount: 150050 });
  await e('expense', { category: 5300, paid_by: 'credit', party_name: 'Landlord', amount: P(8000), due_date: '2026-12-01' });
  await e('expense', { category: 5600, paid_by: 'owner:2', amount: P(700) });
  await e('income', { category: 4100, amount: P(2500), party_name: 'Karim' });
  await e('transfer', { from: 1000, to: 1020, amount: P(5000), fee: 925 });
  assert.equal(bal(1000, 2), P(50000) - 150050 + P(2500) - P(5000) - 925); assert.equal(bal(1020, 2), P(5000));
  assert.equal(snap.owners[1].put_in, P(100700));
  await no(e('transfer', { from: 1000, to: 1000, amount: 1 }), /two different/);
  await no(e('income', { category: 5100, amount: 5 }), /what it was for/); await no(e('income', { category: 4000, amount: 5 }), /what it was for/);
  for (const amount of ['-5', '1.5', 'x', '0', '']) await no(e('income', { category: 4100, amount }), /amount|more than 0/);
  await no(e('income', { category: 4100, amount: 5, day: '2027-01-15' }), /future/); await no(e('income', { category: 4100, amount: 5, day: '2026-02-30' }), /not valid/);
  await no(e('expense', { category: 5300, paid_by: 'credit', amount: 5 }), /who you will pay/);
  await no(e('nonsense', {}), /Unknown/);
});

test('dues: oldest first, never too much, void order', async () => {
  await no(e('pay_due', { party_id: party('Landlord'), amount: P(9000) }), /Only ৳8000/);
  const paid = (await e('pay_due', { party_id: party('Landlord'), amount: P(3000) })).txn_id;
  await e('expense', { category: 5300, paid_by: 'credit', party_name: 'landlord', amount: P(1000), day: '2026-12-11' });
  const d = snap.dues.find((x) => x.party_id === party('Landlord'));
  assert.equal(d.amount, P(6000)); assert.equal(d.overdue, P(5000)); assert.equal(d.next_due, '2026-12-01');
  const bill = (await db.read(H, 'records', { q: 'landlord', kinds: 'expense', to: '2026-12-10' }))[0].id;
  const more = (await e('pay_due', { party_id: party('Landlord'), amount: P(5000) })).txn_id;
  await no(w('void', { txn_id: bill }), /Cannot void: the supplier/);
  await w('void', { txn_id: more }); await w('void', { txn_id: paid }); await w('void', { txn_id: bill });
  assert.equal(due(2000, 'Landlord'), P(1000)); await no(w('void', { txn_id: bill }), /already void/);
});

test('the same form saves once, even at the same moment', async () => {
  const id = uuid(), p = { kind: 'income', day: '2026-12-10', business_id: 2, money: 1000, category: 4100, amount: 777 };
  const before = bal(1000, 2);
  const all = await Promise.all(Array.from({ length: 8 }, () => db.write(H, 'entry', p, id)));
  assert.equal(new Set(all.map((r) => r.result.txn_id)).size, 1); snap = all.at(-1).data;
  await w('party_save', { id: party('Karim'), name: 'Karim', phone: '017', type: 'Customer' });
  assert.equal(bal(1000, 2), before + 777); await no(db.write(S, 'entry', p, id), /already used/);
});

test('stock, sale, average cost to the paisa', async () => {
  await w('product_save', { business_id: 2, name: 'Jar', sale_price: P(250), reorder_level: '5' });
  await w('product_save', { business_id: 2, name: 'Lid', sale_price: P(20) });
  const jar = good('Jar').id, lid = good('Lid').id;
  await no(w('sale', { day: '2026-12-11', business_id: 2, money: 1000, paid: P(250), items: [{ product_id: jar, qty: 1, price: P(250) }] }), /Not enough stock/);
  const buy = await w('purchase', { day: '2026-12-11', business_id: 2, money: 1000, paid: P(1000), party_name: 'Factory', extra_cost: 10001, items: [{ product_id: jar, qty: 10, cost: P(150) }, { product_id: lid, qty: 3, cost: 333 }] });
  assert.equal(good('Jar').value + good('Lid').value, P(1500) + 999 + 10001);
  const sale = await w('sale', { day: '2026-12-12', business_id: 2, money: 1020, paid: P(1000), discount: P(50), delivery: P(80), party_name: 'Rahim', due_date: '2026-12-20',
    items: [{ product_id: jar, qty: 6, price: P(250) }, { description: 'Gift wrap', qty: 1, price: P(30) }] });
  assert.equal(sale.number, 'AG-0001'); assert.equal(due(1100, 'Rahim'), P(560));
  await no(w('void', { txn_id: buy.txn_id }), /already sold/);
  let v = await db.read(H, 'invoice', { id: sale.invoice_id }); assert.equal(v.total, P(1560)); assert.equal(v.open, P(560));
  // Two come back: the due shrinks, no cash moves.
  const back = await w('sale_return', { day: '2026-12-13', invoice_id: sale.invoice_id, money: 1020, items: [{ line_no: 1, qty: 2 }] });
  const share = P(250) * 2 - Math.round(P(50) * P(1500) / P(1530) / 6 * 2);
  assert.equal(back.off_due, share); assert.equal(back.refund, 0); assert.equal(due(1100, 'Rahim'), P(560) - share); assert.equal(good('Jar').qty, 6);
  await no(w('void', { txn_id: sale.txn_id }), /Void the return first/);
  await no(w('sale_return', { day: '2026-12-13', invoice_id: sale.invoice_id, items: [{ line_no: 1, qty: 5 }] }), /Only 4/);
  // The rest comes back: due goes to zero and the remainder is paid out. Stock value is whole again.
  const rest = await w('sale_return', { day: '2026-12-14', invoice_id: sale.invoice_id, money: 1020, items: [{ line_no: 1, qty: 4 }, { line_no: 2, qty: 1 }] });
  assert.equal(back.off_due + rest.off_due + rest.refund, P(1480)); assert.equal(good('Jar').qty, 10); assert.equal(due(1100, 'Rahim'), 0);
  assert.equal(good('Jar').value + good('Lid').value, P(1500) + 999 + 10001);
  await w('void', { txn_id: rest.txn_id }); await w('void', { txn_id: back.txn_id }); await w('void', { txn_id: sale.txn_id });
  assert.equal(good('Jar').qty, 10); assert.equal(due(1100, 'Rahim'), 0);
  // Selling all of it leaves neither a piece nor a paisa.
  await w('sale', { day: '2026-12-14', business_id: 2, money: 1000, paid: P(2000), items: [{ product_id: jar, qty: 7, price: P(200) }, { product_id: jar, qty: 3, price: P(200) }] });
  assert.equal(good('Jar').qty, 0); assert.equal(good('Jar').value, 0);
  await no(w('sale', { day: '2026-12-14', business_id: 3, money: 1000, paid: 5, items: [{ product_id: jar, qty: 1, price: 5 }] }), /another business/);
  await no(w('sale', { day: '2026-12-14', business_id: 2, paid: 0, items: [{ description: 'x', qty: 1, price: 500 }] }), /Customer name/);
  await no(w('sale', { day: '2026-12-14', business_id: 2, paid: 0, items: [] }), /at least one/);
});

test('two people selling the last piece: one wins', async () => {
  await w('stock_adjust', { day: '2026-12-15', product_id: good('Lid').id, direction: 'remove', reason: 'Damaged or lost', qty: 2 });
  const sell = (u) => db.write(u, 'sale', { day: '2026-12-15', business_id: 2, money: 1000, paid: P(20), items: [{ product_id: good('Lid').id, qty: 1, price: P(20) }] });
  const r = await Promise.allSettled([sell(H), sell(S), sell(H)]);
  assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1); assert.match(r.find((x) => x.status === 'rejected').reason.message, /Not enough stock/);
  snap = await db.read(H, 'snapshot'); assert.equal(good('Lid').qty, 0);
});

test('staff, equipment, loans, investments, opening', async () => {
  await w('employee_save', { business_id: 2, name: 'Tania', salary: P(12000) }); const t = snap.employees[0].id;
  const adv = (await e('salary_advance', { employee_id: t, amount: P(3000) })).txn_id;
  await no(e('salary', { employee_id: t, amount: P(12000), advance_cut: P(4000) }), /Only ৳3000/);
  const pay = (await e('salary', { employee_id: t, amount: P(12000), bonus: P(500), advance_cut: P(2000), month: '2026-11' })).txn_id;
  assert.equal(snap.employees[0].advance, P(1000)); await no(w('void', { txn_id: adv }), /advance was already cut/);
  await no(w('employee_save', { id: t, business_id: 3, name: 'Tania' }), /advance/);
  await w('void', { txn_id: pay }); await w('void', { txn_id: adv }); assert.equal(snap.employees[0].advance, 0);

  const buy = (await e('asset_buy', { amount: P(48000), asset_name: 'Laptop', paid_by: 'owner:1' })).txn_id; const a = snap.assets[0].id;
  const sold = (await e('asset_sell', { asset_id: a, amount: P(30000) })).txn_id;
  await no(e('asset_sell', { asset_id: a, amount: 5 }), /already gone/); await no(w('void', { txn_id: buy }), /sold later/);
  await w('void', { txn_id: sold }); assert.equal(snap.assets[0].status, 'In use'); await w('void', { txn_id: buy }); assert.equal(snap.assets.length, 0);

  const loan = (await e('investment_in', { deal: 'Loan', party_name: 'City Bank', amount: P(100000), end_date: '2027-06-01' })).txn_id;
  await no(e('loan_repay', { party_id: party('City Bank'), principal: P(100001) }), /Only/);
  await e('loan_repay', { party_id: party('City Bank'), principal: P(20000), interest: P(1500) });
  assert.equal(snap.positions.find((x) => x.account_id === 2100).amount, P(80000)); await no(w('void', { txn_id: loan }), /loan was already repaid/);
  await e('investment_out', { party_name: 'Meghna Foods', amount: P(15000) });
  await e('investment_return', { party_id: party('Meghna Foods'), capital: P(5000), profit: P(700) }); await no(e('investment_return', { party_id: party('Meghna Foods'), capital: P(10001) }), /invested there/);
  await e('investment_in', { deal: 'Equity', party_name: 'Uncle', amount: P(5000) }); await e('investor_payout', { party_id: party('Uncle'), amount: P(300) });
  await w('agreement_toggle', { id: snap.agreements[0].id }); assert.ok(snap.agreements[0].closed);
  for (const p of [{ what: 'money' }, { what: 'receivable', party_name: 'Old customer' }, { what: 'payable', party_name: 'Old supplier' }, { what: 'loan', party_name: 'Old lender' }, { what: 'investment', party_name: 'Old firm' }, { what: 'capital', owner_id: 1 }]) await e('opening', { amount: 12345, ...p });
});

test('report adds up for each business and for all', async () => {
  for (const business_id of [null, 1, 2, 3, 4]) {
    const r = await db.read(H, 'report', { business_id }); const type = (id) => snap.accounts.find((a) => a.id === id).type;
    const sum = (t) => r.balance.filter((b) => type(b[0]) === t).reduce((s, b) => s + b[1], 0);
    assert.equal(sum('Asset'), -sum('Liability') - sum('Equity') + r.earned_to_date);
    assert.equal(r.opening_money + r.cash_flow.reduce((s, x) => s + x[1], 0), r.closing_money);
  }
  const part = await db.read(H, 'report', { from: '2026-12-12', to: '2026-12-13' }); assert.ok(part.opening_money > 0); assert.equal(part.to, '2026-12-13');
});

test('booked rows cannot be edited or deleted, not even in the SQL editor', async () => {
  await no(db.q('update books.lines set debit = debit + 1 where debit > 0'), /cannot be changed/); await no(db.q('delete from books.lines'), /cannot be deleted/);
  await no(db.q(`update books.txns set day = '2026-01-01'`), /cannot be changed/); await no(db.q('update books.invoices set total = 5'), /cannot be changed/); await no(db.q('delete from books.audit'), /cannot be changed/);
  await no(db.q(`insert into books.lines (txn_id, day, business_id, account_id, debit) select id, day, 2, 1000, 5 from books.txns limit 1`), /does not balance/);
});

test('lock date', async () => {
  const early = (await e('income', { category: 4100, amount: 100, day: '2026-12-02' })).txn_id;
  await w('settings_save', { lock_date: '2026-12-05' });
  await no(e('income', { category: 4100, amount: 100, day: '2026-12-05' }), /locked/); await no(w('void', { txn_id: early }), /locked/);
  await w('settings_save', { lock_date: '' }); await w('void', { txn_id: early });
});

test('names, owners, accounts', async () => {
  await no(w('business_save', { name: 'amar ghor', code: 'ZZ' }), /already exists/); await no(w('business_save', { name: 'New', code: 'ag' }), /already used/);
  const id = (await w('business_save', { name: 'Tea Room', code: 't-r' })).id; assert.equal(snap.businesses.find((b) => b.id === id).code, 'TR');
  await w('business_save', { id, name: 'Tea Room', code: 'TR', active: false }); await no(e('income', { business_id: id, category: 4100, amount: 5 }), /closed/);
  await no(w('owners_save', { owners: [{ id: 1, name: 'HAYAT', share: '60' }, { id: 2, name: 'SUMON', share: '50' }] }), /add up/);
  await w('owners_save', { owners: [{ id: 1, name: 'HAYAT', share: '100' }] }); assert.deepEqual(snap.owners.map((o) => o.share), [100, 0]); // SUMON has money in the books, so the name stays
  await w('owners_save', { owners: [{ id: 1, name: 'SUMON', share: '50' }, { id: 2, name: 'HAYAT', share: '50' }] }); assert.equal(snap.owners[0].name, 'SUMON');
  await w('owners_save', { owners: [{ id: 1, name: 'HAYAT', share: '33.333' }, { id: 2, name: 'SUMON', share: '33.333' }, { name: 'Third', share: '33.334' }] });
  await w('owners_save', { owners: [{ id: 1, name: 'HAYAT', share: '50' }, { id: 2, name: 'SUMON', share: '50' }] }); assert.equal(snap.owners.length, 2);
  await no(w('account_save', { id: 1100, name: 'x' }), /cannot change/); await no(w('account_save', { id: 1000, name: 'Cash', active: false }), /Move the money/);
  const cat = (await w('account_save', { group: 'expense', name: 'Tea and snacks' })).id; await e('expense', { category: cat, paid_by: '1000', amount: 500 });
  const acc = (await w('account_save', { group: 'money', name: 'City Bank account' })).id; await e('transfer', { from: 1000, to: acc, amount: 500 });
});

test('records: filters, paging, details', async () => {
  const all = await db.read(H, 'records', { limit: 1000 }); const pages = []; let last;
  do { last = await db.read(H, 'records', { limit: 7, ...(pages.length && { before_day: pages.at(-1).day, before_id: pages.at(-1).id }) }); pages.push(...last); } while (last.length === 7);
  assert.deepEqual(pages.map((r) => r.id), all.map((r) => r.id)); assert.ok(all.length > 30);
  const flows = await Promise.all(['in', 'out', 'none'].map((flow) => db.read(H, 'records', { flow, limit: 1000 }))); assert.equal(flows.flat().length, all.length); assert.ok(flows[0].every((r) => r.cash > 0));
  assert.ok((await db.read(H, 'records', { q: 'zzz', q_amount: 150050 })).length === 1); assert.ok((await db.read(H, 'records', { q: 'AG-0001' })).length === 1);
  assert.ok((await db.read(H, 'records', { q: "%' or 1=1 --" })).length === 0);
  const r = await db.read(H, 'record', { id: all[0].id }); assert.match(r.created_by, /HAYAT|SUMON/); assert.ok(r.lines.length > 1);
  assert.equal((await db.read(H, 'invoices', { state: 'void' })).length, 1); assert.ok((await db.read(H, 'statement', { party_id: party('Rahim') })).length === 0);
  const log = await db.read(H, 'activity'); assert.equal(log.length, 60); assert.equal(log[0].who, 'HAYAT');
});

test('no UPDATE or DELETE without a WHERE: Supabase refuses those when they come through its API', async () => {
  const bad = [];
  for (const { proname, prosrc } of await db.q(`select proname, prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace where nspname in ('books', 'public')`)) {
    const code = prosrc.replace(/--[^\n]*/g, '').replace(/'(?:[^']|'')*'/g, "''");
    for (const part of code.split(';')) { const m = /\b(update\s+(?!set\b)[a-z_.]+(\s+[a-z]+)?\s+set|delete\s+from)\b[\s\S]*/i.exec(part); if (m && !/\bwhere\b/i.test(m[0])) bad.push(`${proname}: ${m[0].slice(0, 80)}`); }
  }
  assert.deepEqual(bad, []);
});

test('subscriptions: users times price, by month and plan, void', async () => {
  const cash = bal(1020, 2), sub = (p) => w('subscription', { day: '2026-12-10', business_id: 2, money: 1020, month: '2026-12', ...p });
  const one = await sub({ items: [{ plan: 'Basic', users: '42', price: P(500) }, { plan: 'Pro', users: '3', price: 125050 }] });
  assert.equal(bal(1020, 2) - cash, 42 * P(500) + 3 * 125050); assert.equal(-bal(4050), 42 * P(500) + 3 * 125050);
  const row = snap.recent.find((r) => r.id === one.txn_id); assert.deepEqual([row.kind, row.parts], ['subscription', ['45 users, December 2026', 'bKash']]);
  const again = await sub({ items: [{ plan: 'Basic', users: '8', price: P(450) }], party_name: 'Rahim Store' });
  const basic = () => snap.subscriptions.find((x) => x.month === '2026-12' && x.business_id === 2 && x.plan === 'Basic');
  assert.deepEqual([basic().users, basic().amount], [50, 42 * P(500) + 8 * P(450)]);
  assert.deepEqual((await db.read(H, 'record', { id: again.txn_id })).plans, [{ month: '2026-12', plan: 'Basic', users: 8, price: P(450), amount: 8 * P(450) }]);
  await w('void', { txn_id: String(again.txn_id) }); assert.equal(basic().users, 42);
  await no(sub({ items: [{ users: '0', price: 100 }] }), /how many users/); await no(sub({ items: [{ users: '2.5', price: 100 }] }), /how many users/); await no(sub({ items: [{ users: '3', price: 0 }] }), /What each user pays/);
  await no(sub({ month: '', items: [{ users: '3', price: 100 }] }), /Choose the month/); await no(sub({ items: [] }), /at least one/);
  await no(db.q('update books.subscriptions set users = 1 where true'), /cannot be changed/);
  const ag = snap.businesses.find((b) => b.id === 2); await w('business_save', { ...ag, subscriptions: 'true' }); assert.equal(snap.businesses.find((b) => b.id === 2).subscriptions, true);
  await w('business_save', { id: 2, name: ag.name, code: ag.code, color: ag.color }); assert.equal(snap.businesses.find((b) => b.id === 2).subscriptions, true);
});

test('a purchase can name a new product, and the entry lists its items', async () => {
  const n = snap.products.length, buy = (items) => w('purchase', { day: '2026-12-10', business_id: 3, money: 1000, paid: 0, party_name: 'Karim Traders', items });
  const r = await buy([{ name: 'Tea cup', unit: 'box', sale_price: P(120), qty: '10', cost: P(70) }, { name: 'tea CUP', qty: '5', cost: P(80) }]);
  assert.equal(snap.products.length, n + 1); const g = good('Tea cup'); assert.deepEqual([g.business_id, g.unit, g.sale_price, g.qty, g.value], [3, 'box', P(120), 15, P(1100)]);
  assert.deepEqual((await db.read(H, 'record', { id: r.txn_id })).items, [{ name: 'Tea cup', unit: 'box', qty: 10, value: P(700) }, { name: 'Tea cup', unit: 'box', qty: 5, value: P(400) }]);
  await no(buy([{ qty: '1', cost: 100 }]), /Choose a product/); await no(buy([{ name: 'Bad one', qty: '1', cost: 0 }]), /Cost/); assert.equal(good('Bad one'), undefined);
});
