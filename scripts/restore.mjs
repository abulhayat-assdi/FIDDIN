// Turns a backup file from the app into SQL for an empty database that already has the migrations:
//   node scripts/restore.mjs FIDDIN-backup-2027-01-05.json > restore.sql
// Then run restore.sql in the new project's SQL editor (or with psql), and add the people again with books.add_member.
import { readFileSync } from 'node:fs';

const file = JSON.parse(readFileSync(process.argv[2], 'utf8'));
if (file.format !== 'business-books-1') throw new Error('This is not a backup from the app');
const SERIAL = ['owners', 'businesses', 'share_sets', 'shares', 'parties', 'products', 'employees', 'txns', 'assets', 'lines', 'stock_moves', 'invoices', 'agreements', 'audit'];
// These hold starting rows already, so the backup's rows replace them.
const REPLACE = { settings: 'id', accounts: 'id', audit: 'id' };
const out = ['begin;', "do $$ begin if exists (select 1 from books.txns) then raise exception 'This database already has entries. Restore only into an empty one.'; end if; end $$;"];

// Logins belong to one Supabase project, so people are not copied. The numbers need no rules here: they passed them once.
const tables = Object.entries(file.tables).filter(([t]) => t !== 'members');
for (const [t] of tables) if (!/^[a-z_]+$/.test(t)) throw new Error('Unknown table ' + t);
for (const [t] of tables) out.push(`alter table books.${t} disable trigger user;`);

function quote(rows) {
  const s = JSON.stringify(rows);
  let tag = 'data';
  while (s.includes('$' + tag + '$')) tag += 'x';
  return `$${tag}$${s}$${tag}$`;
}
for (const [t, rows] of tables) {
  const columns = rows.length ? Object.keys(rows[0]) : [];
  for (const c of columns) if (!/^[a-z_]+$/.test(c)) throw new Error('Unknown column ' + c);
  const conflict = REPLACE[t] ? ` on conflict (${REPLACE[t]}) do update set ${columns.filter((c) => c !== REPLACE[t]).map((c) => `${c} = excluded.${c}`).join(', ')}` : '';
  for (let i = 0; i < rows.length; i += 500) {
    // Columns are named, so a file made before a column existed still fits: the new column takes its default.
    out.push(`insert into books.${t} (${columns.join(', ')})${SERIAL.includes(t) ? ' overriding system value' : ''} select ${columns.join(', ')} from jsonb_populate_recordset(null::books.${t}, ${quote(rows.slice(i, i + 500))})${conflict};`);
  }
}
out.push('set constraints all immediate;'); // checks every link between the rows now
for (const [t] of tables) out.push(`alter table books.${t} enable trigger user;`);
for (const t of SERIAL) out.push(`select setval(pg_get_serial_sequence('books.${t}', 'id'), coalesce((select max(id) from books.${t}), 0) + 1, false);`);
out.push('select books.seed_shares();'); // a file from before businesses had their own owners
out.push("insert into books.totals select date_trunc('month', books.counts_in(day, salary_month))::date, business_id, account_id, sum(debit - credit) from books.lines where not void group by 1, 2, 3;");
out.push("do $$ begin if books.check_books() <> '[]' then raise exception 'The restored books do not add up: %', books.check_books(); end if; end $$;", 'commit;');
console.log(out.join('\n'));
