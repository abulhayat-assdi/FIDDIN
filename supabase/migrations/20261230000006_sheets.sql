-- Rows for the Excel files: every entry of one business, or of all of them, and what each month earned and cost.

-- part "months": [month, business, account, debit minus credit] of income and costs, by the month they count in.
-- part "entries": up to 5000 entries from the oldest on. Ask again with after_day and after_id for the rest. Voided ones are left out.
create function books.sheet(p jsonb) returns jsonb language plpgsql stable set search_path = '' as $$
declare b int := books.int_id(p, 'business_id'); f date := coalesce(books.opt_day(p, 'from', 'From'), '2000-01-01'); u date := coalesce(books.opt_day(p, 'to', 'To'), books.today());
  after_day date := coalesce(books.opt_day(p, 'after_day', 'From'), f - 1); after_id bigint := coalesce((p->>'after_id')::bigint, 0);
begin
  if p->>'part' = 'months' then
    return (select coalesce(jsonb_agg(jsonb_build_array(month, business_id, account_id, net) order by month, business_id, account_id), '[]') from (
      select to_char(c.day, 'YYYY-MM') as month, l.business_id, l.account_id, sum(l.debit - l.credit)::bigint as net
      from books.lines l join books.accounts a on a.id = l.account_id and a.type in ('Income', 'Expense') cross join lateral (select books.counts_in(l.day, l.salary_month) as day) c
      where not l.void and (b is null or l.business_id = b) and c.day between f and u group by 1, 2, 3 having sum(l.debit - l.credit) <> 0) x);
  end if;
  return (
    with pick as materialized (
      select t.id, t.day, t.kind, t.note, t.created_by from books.txns t
      where not t.void and t.day between f and u and (t.day, t.id) > (after_day, after_id) and (b is null or exists (select 1 from books.lines l where l.txn_id = t.id and l.business_id = b))
      order by t.day, t.id limit 5000),
    l as materialized (
      select l.txn_id, l.business_id, l.account_id, l.debit - l.credit as net, greatest(l.debit, l.credit) as size, l.party_id, l.owner_id, l.employee_id, l.salary_month, a.name, a.type, a.kind
      from pick t join books.lines l on l.txn_id = t.id and (b is null or l.business_id = b) join books.accounts a on a.id = l.account_id),
    s as (
      select l.txn_id, coalesce(sum(l.net) filter (where l.kind = 'money'), 0)::bigint as cash, max(l.size) as amount, string_agg(distinct l.name, ', ') filter (where l.kind = 'money') as method, array_agg(distinct l.business_id) as businesses,
        concat_ws(', ', string_agg(distinct c.name, ', '), string_agg(distinct o.name, ', '), string_agg(distinct e.name, ', ')) as who, max(l.salary_month) as month
      from l left join books.parties c on c.id = l.party_id left join books.owners o on o.id = l.owner_id left join books.employees e on e.id = l.employee_id group by 1),
    -- what of the entry was income (below zero) or a cost
    k as (select txn_id, jsonb_agg(jsonb_build_array(account_id, net) order by account_id) as rows from (select txn_id, account_id, sum(net)::bigint as net from l where type in ('Income', 'Expense') group by 1, 2 having sum(net) <> 0) x group by 1),
    g as (select m.txn_id, jsonb_agg(jsonb_build_array(r.name, r.unit, m.qty, m.value) order by m.id) as rows from pick t join books.stock_moves m on m.txn_id = t.id join books.products r on r.id = m.product_id where b is null or r.business_id = b group by 1),
    d as materialized (select o.txn_id, sum(o.open)::bigint as open from books.open_items o where o.open > 0 group by 1)
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', t.id, 'day', t.day, 'kind', t.kind, 'note', nullif(t.note, ''), 'cash', s.cash, 'amount', coalesce(v.total, s.amount), 'method', s.method, 'businesses', s.businesses,
        'who', nullif(coalesce(nullif(s.who, ''), v.customer), ''), 'month', nullif(s.month, ''), 'costs', k.rows, 'items', g.rows, 'number', v.number, 'open', d.open, 'by', nullif(m.name, ''),
        'route', case when t.kind = 'business_transfer' then (select jsonb_build_array(min(x.business_id) filter (where x.account_id = 1600), min(x.business_id) filter (where x.account_id = 2200)) from books.lines x where x.txn_id = t.id) end,
        'plans', (select jsonb_agg(jsonb_build_array(to_char(w.month, 'YYYY-MM'), w.plan, w.users, w.amount) order by w.month, w.line_no) from books.subscriptions w where w.txn_id = t.id))) order by t.day, t.id), '[]')
    from pick t join s on s.txn_id = t.id left join k on k.txn_id = t.id left join g on g.txn_id = t.id left join d on d.txn_id = t.id left join books.invoices v on v.txn_id = t.id left join books.members m on m.user_id = t.created_by);
end $$;

-- Compiling a query costs more than running it here, so that is switched off for both doors.
create or replace function public.book_read(name text, p jsonb default '{}') returns jsonb language plpgsql stable security definer set search_path = '' set jit = off as $$
declare m books.members := books.member();
begin
  p := coalesce(p, '{}');
  return case name
    when 'snapshot' then books.snapshot(m)
    when 'version' then to_jsonb((select version from books.state))
    when 'records' then books.records(p)
    when 'record' then books.record(p)
    when 'expenses' then books.expenses(p)
    when 'purchases' then books.purchases(p)
    when 'invoices' then books.invoice_list(p)
    when 'invoice' then books.invoice(p)
    when 'report' then books.report(p)
    when 'sheet' then books.sheet(p)
    when 'statement' then books.statement(p)
    when 'activity' then books.activity(p)
    when 'members' then (select jsonb_agg(to_jsonb(x) order by x.email) from books.members x where active)
    when 'check' then books.check_books()
    when 'export' then books.export_rows(p)
  end;
end $$;

alter function public.book_write(text, jsonb, uuid) set jit = off;

revoke execute on all functions in schema books from public;

-- Supabase's own helper that protects new tables. It runs by itself, so nobody has to be able to call it.
do $$ begin
  if to_regprocedure('public.rls_auto_enable()') is not null then revoke execute on function public.rls_auto_enable() from public, anon, authenticated; end if;
end $$;
