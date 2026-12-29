import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { BASE, connect, fresh } from './db.mjs';
import { demo } from './demo.mjs';

const psql = (db, extra) => execFileSync('psql', ['-q', '-v', 'ON_ERROR_STOP=1', `${BASE}/${db}`, ...extra], { stdio: ['pipe', 'ignore', 'pipe'] });

test('a backup restores into an empty database with the same numbers, and work goes on', async () => {
  await demo('backup_from');
  const a = await connect('backup_from'), H = (await a.q("select user_id from books.members where name = 'HAYAT'"))[0].user_id;
  await a.write(H, 'party_save', { name: `O'Brien $data$ "quote" \\ আমিন`, type: 'Customer' });
  const last = (await a.read(H, 'records', { kinds: 'income,owner_take', limit: 1 }))[0];
  await a.write(H, 'void', { txn_id: String(last.id) });
  const { tables } = await a.read(H, 'export'), all = {};
  for (const table of tables) {
    all[table] = [];
    let rows;
    do { rows = await a.read(H, 'export', { table, offset: all[table].length }); all[table].push(...rows); } while (rows.length === 2000);
    assert.equal(all[table].length, (await a.q(`select count(*) as n from books.${table}`))[0].n, table);
  }
  writeFileSync('/tmp/backup-test.json', JSON.stringify({ format: 'business-books-1', tables: all }));
  writeFileSync('/tmp/backup-test.sql', execFileSync('node', [new URL('../scripts/restore.mjs', import.meta.url).pathname, '/tmp/backup-test.json'], { maxBuffer: 1e9 }));
  const b = await fresh('backup_to');
  psql('backup_to', ['-f', '/tmp/backup-test.sql']);
  const N = await b.user('hayat@example.com');
  await b.q("select books.add_member('hayat@example.com', 'HAYAT')");
  const x = await a.read(H, 'snapshot'), y = await b.read(N, 'snapshot'), sort = (l) => l.map((r) => JSON.stringify(r)).sort();
  for (const k of ['settings', 'owners', 'businesses', 'accounts', 'parties', 'products', 'employees', 'assets', 'agreements', 'recent', 'subscriptions', 'shares']) assert.deepEqual(y[k], x[k], k);
  for (const k of ['balances', 'months', 'dues', 'positions', 'profits', 'stakes', 'funds', 'paid', 'loan_paid']) assert.deepEqual(sort(y[k]), sort(x[k]), k);
  assert.throws(() => psql('backup_to', ['-f', '/tmp/backup-test.sql']), /already has entries/);
  const r = await b.write(N, 'sale', { day: y.today, business_id: 2, money: 1000, paid: 100, items: [{ description: 'After the restore', qty: '1', price: 100 }] });
  assert.equal(r.result.number, 'AG-0023');
  assert.deepEqual(await b.read(N, 'check'), []);
  await a.end(); await b.end();
});

test('a backup made before a column or table existed still restores', async () => {
  const file = JSON.parse(readFileSync('/tmp/backup-test.json', 'utf8'));
  delete file.tables.share_sets; delete file.tables.shares; delete file.tables.subscriptions; for (const b of file.tables.businesses) delete b.subscriptions;
  file.tables.accounts = file.tables.accounts.filter((a) => a.id !== 4050);
  file.tables.lines = file.tables.lines.filter((l) => !file.tables.txns.some((t) => t.id === l.txn_id && t.kind === 'subscription')); file.tables.txns = file.tables.txns.filter((t) => t.kind !== 'subscription');
  writeFileSync('/tmp/backup-old.json', JSON.stringify(file));
  writeFileSync('/tmp/backup-old.sql', execFileSync('node', [new URL('../scripts/restore.mjs', import.meta.url).pathname, '/tmp/backup-old.json'], { maxBuffer: 1e9 }));
  const b = await fresh('backup_old'); psql('backup_old', ['-f', '/tmp/backup-old.sql']);
  assert.deepEqual((await b.q('select distinct subscriptions from books.businesses')), [{ subscriptions: false }]); assert.deepEqual(await b.q('select t.business_id as b, h.owner_id as o, h.share::int as s from books.share_sets t join books.shares h on h.set_id = t.id order by h.id'), [{ b: 1, o: 1, s: 50 }, { b: 1, o: 2, s: 50 }, { b: 2, o: null, s: 100 }, { b: 3, o: null, s: 100 }, { b: 4, o: null, s: 100 }]); await b.end();
});

test('the details file for FIDDIN runs as it stands', async () => {
  const b = await fresh('details'), H = await b.user('hayat@example.com');
  await b.user('sumon@example.com');
  psql('details', ['-1', '-f', new URL('../supabase/fiddin.sql', import.meta.url).pathname]);
  const s = await b.read(H, 'snapshot');
  assert.equal(s.settings.company_name, 'FIDDIN');
  assert.deepEqual(s.businesses.map((x) => x.code), ['HO', 'AG', 'SH', 'SP']);
  assert.deepEqual(s.owners.map((o) => [o.name, o.share]), [['HAYAT', 50], ['SUMON', 50]]);
  await b.end();
});
