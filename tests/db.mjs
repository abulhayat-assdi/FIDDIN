// Small helpers for the database tests: talk to the two functions exactly as the app does.
import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
pg.types.setTypeParser(20, Number);
export const BASE = process.env.PGURL || 'postgres://postgres@127.0.0.1:5499';
export const uuid = randomUUID;
export async function fresh(name) {
  execFileSync(fileURLToPath(new URL('./newdb.sh', import.meta.url)), [name], { env: { ...process.env, PGURL: BASE } });
  return connect(name);
}
export async function connect(name) {
  const pool = new pg.Pool({ connectionString: `${BASE}/${name}`, max: 12 });
  const as = async (sub, role, fn, mode = '') => {
    const c = await pool.connect();
    try {
      await c.query('begin ' + mode);
      await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: sub || '', role })]);
      await c.query(`set local role ${role}`);
      const out = await fn(c);
      await c.query('commit');
      return out;
    } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
  };
  const q = (sql, args) => pool.query(sql, args).then((r) => r.rows);
  const user = async (email) => (await q('insert into auth.users (email) values ($1) returning id', [email]))[0].id;
  const read = (sub, what, p = {}) => as(sub, 'authenticated', (c) => c.query('select public.book_read($1, $2) as r', [what, p]).then((r) => r.rows[0].r), 'read only'); // Supabase runs a stable function read only
  const write = (sub, what, p = {}, id = uuid()) => as(sub, 'authenticated', (c) => c.query('select public.book_write($1, $2, $3) as r', [what, p, id]).then((r) => r.rows[0].r));
  return { pool, q, as, user, read, write, end: () => pool.end() };
}
export const ONBOARD = { company_name: 'FIDDIN', currency: '৳', number_style: 'lakh', accent: '#006a4e',
  owners: [{ name: 'HAYAT', share: '50' }, { name: 'SUMON', share: '50' }],
  businesses: [{ name: 'Amar Ghor', code: 'AG', color: '#1f4e8c' }, { name: 'Sourcing Hub', code: 'SH', color: '#b0431a' }, { name: 'Single Products', code: 'SP', color: '#5b3a8e' }] };
