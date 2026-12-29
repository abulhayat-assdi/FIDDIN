-- Subscription income (how many users, how much each, every month), new products typed straight into a purchase,
-- and the items of an entry shown with it.

alter table books.businesses add column subscriptions boolean not null default false;

insert into books.accounts (id, name, type, kind) values (4050, 'Subscription income', 'Income', 'system');

-- One row per plan in an entry: users times price is what came in for that month.
create table books.subscriptions (
  txn_id bigint not null references books.txns,
  line_no int not null,
  business_id int not null references books.businesses,
  month date not null check (extract(day from month) = 1),
  plan text not null default '',
  users int not null check (users > 0),
  price bigint not null check (price > 0),
  amount bigint not null check (amount = users * price),
  primary key (txn_id, line_no)
);
create index on books.subscriptions (month, business_id);
alter table books.subscriptions enable row level security;
create trigger keep before update or delete on books.subscriptions for each row execute function books.never_change();

create function books.subscription(p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  d date := books.entry_day(p); b int := books.business(p); rows jsonb := books.items(p); m text := books.txt(p, 'month', 7);
  acc int := books.money_account(p); it jsonb; i int; users text; price bigint; total bigint := 0; t bigint; x jsonb;
begin
  if m !~ '^20\d\d-(0[1-9]|1[0-2])$' then raise exception 'Choose the month'; end if;
  t := books.new_txn(d, 'subscription', p);
  for i in 0 .. jsonb_array_length(rows) - 1 loop
    it := rows->i; users := books.txt(it, 'users', 12);
    if users !~ '^\d{1,8}$' or users::int = 0 then raise exception 'Enter how many users paid'; end if;
    price := books.paisa(it, 'price', 'What each user pays', true);
    insert into books.subscriptions (txn_id, line_no, business_id, month, plan, users, price, amount)
    values (t, i + 1, b, (m || '-01')::date, books.txt(it, 'plan', 60), users::int, price, users::int * price);
    total := total + users::int * price;
  end loop;
  x := jsonb_build_object('party_id', books.party(p, 'Customer'));
  perform books.add(t, b, acc, total, 0, x); perform books.add(t, b, 4050, 0, total, x);
  return jsonb_build_object('txn_id', t);
end $$;

create or replace function books.purchase(p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  d date := books.entry_day(p); b int := books.business(p); rows jsonb := books.items(p); n int := jsonb_array_length(rows);
  extra bigint := books.paisa(p, 'extra_cost', 'Extra cost'); paid bigint := books.paisa(p, 'paid', 'Paid');
  who int; goods bigint := 0; total bigint; left_over bigint; share bigint; t bigint; i int; made int; g books.products;
  ids int[]; qtys numeric[]; vals bigint[];
begin
  for i in 0 .. n - 1 loop
    -- A name in place of a product adds that product, or finds it when this business has it already.
    if books.int_id(rows->i, 'product_id') is null and books.txt(rows->i, 'name') <> '' then
      select * into g from books.products where business_id = b and lower(name) = lower(books.txt(rows->i, 'name', 120)) order by id limit 1;
      if not found then
        made := (books.product_save(jsonb_build_object('business_id', b, 'name', rows->i->>'name', 'unit', rows->i->>'unit', 'sale_price', rows->i->>'sale_price'))->>'id')::int;
        select * into g from books.products where id = made;
      end if;
    else g := books.product(rows->i, b); end if;
    ids[i] := g.id; qtys[i] := books.qty(rows->i, 'qty', 'Quantity');
    vals[i] := round(books.paisa(rows->i, 'cost', 'Cost', true) * qtys[i]);
    if vals[i] = 0 then raise exception 'The cost of % is too small to record', g.name; end if;
    goods := goods + vals[i];
  end loop;
  total := goods + extra;
  if paid > total then raise exception 'Paid is more than the total'; end if;
  who := books.party(p, 'Supplier', paid < total);
  t := books.new_txn(d, 'purchase', p);
  -- Transport is spread over the goods by value; the last item takes what rounding leaves.
  left_over := extra;
  for i in 0 .. n - 1 loop
    share := case when i = n - 1 then left_over else round(extra::numeric * vals[i] / goods) end;
    left_over := left_over - share;
    insert into books.stock_moves (txn_id, product_id, qty, value) values (t, ids[i], qtys[i], vals[i] + share);
  end loop;
  perform books.add(t, b, 1200, total, 0, jsonb_build_object('party_id', who));
  if paid > 0 then perform books.add(t, b, books.money_account(p), 0, paid, jsonb_build_object('party_id', who)); end if;
  perform books.add(t, b, 2000, 0, total - paid, jsonb_build_object('party_id', who, 'due_date', books.opt_day(p, 'due_date', 'Due date')));
  return jsonb_build_object('txn_id', t);
end $$;

create or replace function books.business_save(p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare v_id int := books.int_id(p, 'id'); v_name text := books.need(p, 'name', 'Business name', 60);
  v_code text := left(regexp_replace(upper(books.need(p, 'code', 'Short code', 20)), '[^A-Z0-9]', '', 'g'), 5); v_color text := nullif(lower(books.txt(p, 'color', 7)), '');
begin
  if v_code = '' then raise exception 'The short code needs letters A to Z or numbers'; end if;
  if v_color !~ '^#[0-9a-f]{6}$' then raise exception 'Pick a colour'; end if;
  if exists (select 1 from books.businesses where lower(name) = lower(v_name) and id is distinct from v_id) then raise exception 'A business with this name already exists'; end if;
  if exists (select 1 from books.businesses where code = v_code and id is distinct from v_id) then raise exception 'Short code % is already used', v_code; end if;
  if v_id is null then
    insert into books.businesses (name, code, description, color, start_date, subscriptions)
    values (v_name, v_code, books.txt(p, 'description', 300), v_color, coalesce(books.opt_day(p, 'start_date', 'Start date'), books.today()), coalesce((p->>'subscriptions')::boolean, false)) returning id into v_id;
  else
    update books.businesses set name = v_name, code = v_code, description = books.txt(p, 'description', 300), color = v_color,
      subscriptions = coalesce((p->>'subscriptions')::boolean, subscriptions),
      active = head_office or coalesce((p->>'active')::boolean, true) where id = v_id;
    if not found then raise exception 'Business not found'; end if;
  end if;
  return jsonb_build_object('id', v_id);
end $$;

create or replace function books.record_rows(p jsonb) returns table (id bigint, day date, kind text, note text, void boolean, receipt text, amount bigint, cash bigint, businesses int[], parts text[])
language sql stable set search_path = '' as $$
  with pick as materialized (select t.* from unnest(books.record_ids(p)) x(id) join books.txns t on t.id = x.id)
  select t.id, t.day, t.kind, t.note, t.void, t.receipt, coalesce(v.total, s.amount), s.cash, s.businesses,
    array_remove(array[v.number, (select sum(u.users) || case when sum(u.users) = 1 then ' user, ' else ' users, ' end || to_char(min(u.month), 'FMMonth YYYY') from books.subscriptions u where u.txn_id = t.id), s.party, s.owner, s.employee, s.accounts], null)
  from pick t left join books.invoices v on v.txn_id = t.id
  cross join lateral (
    select greatest(max(l.debit), max(l.credit)) as amount, coalesce(sum(l.debit - l.credit) filter (where a.kind = 'money'), 0)::bigint as cash,
      array_agg(distinct l.business_id) as businesses, min(c.name) as party, min(o.name) as owner, min(e.name) as employee,
      string_agg(distinct a.name, ', ') filter (where a.kind = 'money' or (a.kind = 'category' and t.kind in ('income', 'expense'))) as accounts
    from books.lines l join books.accounts a on a.id = l.account_id left join books.parties c on c.id = l.party_id
      left join books.owners o on o.id = l.owner_id left join books.employees e on e.id = l.employee_id
    where l.txn_id = t.id) s
  order by t.day desc, t.id desc $$;

create or replace function books.record(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('lines', (select jsonb_agg(jsonb_build_object('business_id', l.business_id, 'account_id', l.account_id, 'debit', l.debit, 'credit', l.credit, 'due_date', l.due_date) order by l.id) from books.lines l where l.txn_id = t.id),
    'items', coalesce((select jsonb_agg(jsonb_build_object('name', g.name, 'unit', g.unit, 'qty', abs(m.qty), 'value', abs(m.value)) order by m.id) from books.stock_moves m join books.products g on g.id = m.product_id where m.txn_id = t.id), '[]'),
    'plans', coalesce((select jsonb_agg(jsonb_build_object('month', to_char(u.month, 'YYYY-MM'), 'plan', u.plan, 'users', u.users, 'price', u.price, 'amount', u.amount) order by u.line_no) from books.subscriptions u where u.txn_id = t.id), '[]'),
    'invoice_id', (select id from books.invoices where txn_id = t.id), 'created_at', t.created_at, 'voided_at', t.voided_at,
    'created_by', (select coalesce(nullif(name, ''), email) from books.members where user_id = t.created_by), 'voided_by', (select coalesce(nullif(name, ''), email) from books.members where user_id = t.voided_by))
  from books.txns t where t.id = (p->>'id')::bigint $$;

create or replace function books.snapshot(m books.members) returns jsonb language plpgsql stable set search_path = '' as $$
declare d date := books.today(); first_month date := (date_trunc('month', d) - interval '11 months')::date;
begin
  return jsonb_build_object(
    'user', jsonb_build_object('id', m.user_id, 'email', m.email, 'name', m.name),
    'today', d,
    'version', (select version from books.state),
    'last_backup', (select last_backup from books.state),
    'settings', (select to_jsonb(s) - 'id' from books.settings s),
    'owners', coalesce((select jsonb_agg(to_jsonb(o) || jsonb_build_object('put_in', coalesce(l.put_in, 0), 'took', coalesce(l.took, 0)) order by o.id) from books.owners o
      left join (select owner_id, sum(credit - debit) filter (where account_id = 3000)::bigint as put_in, sum(debit - credit) filter (where account_id = 3100)::bigint as took
                 from books.lines where not void and owner_id is not null group by 1) l on l.owner_id = o.id), '[]'),
    'businesses', coalesce((select jsonb_agg(to_jsonb(b) order by b.id) from books.businesses b), '[]'),
    'accounts', (select jsonb_agg(to_jsonb(a) order by a.id) from books.accounts a),
    'parties', coalesce((select jsonb_agg(to_jsonb(c) order by lower(c.name)) from books.parties c), '[]'),
    'products', coalesce((select jsonb_agg(to_jsonb(g) || jsonb_build_object('qty', coalesce(s.qty, 0), 'value', coalesce(s.value, 0),
        'cost', case when s.qty > 0 then round(s.value / s.qty) else round(books.last_cost(g.id)) end) order by lower(g.name))
      from books.products g left join (select product_id, sum(qty) as qty, sum(value)::bigint as value from books.stock_moves where not void group by 1) s on s.product_id = g.id), '[]'),
    'employees', coalesce((select jsonb_agg(to_jsonb(e) || jsonb_build_object('advance', books.advance_open(e.id, e.business_id)) order by lower(e.name)) from books.employees e), '[]'),
    -- [business, account, debit minus credit] since the start
    'balances', coalesce((select jsonb_agg(jsonb_build_array(business_id, account_id, net)) from (select business_id, account_id, sum(net)::bigint as net from books.totals group by 1, 2 having sum(net) <> 0) x), '[]'),
    -- [month, business, account, amount] for income and expenses of the last 12 months
    'months', coalesce((select jsonb_agg(jsonb_build_array(to_char(t.month, 'YYYY-MM'), t.business_id, t.account_id, t.net)) from books.totals t join books.accounts a on a.id = t.account_id
      where a.type in ('Income', 'Expense') and t.month >= first_month and t.net <> 0), '[]'),
    -- users and income of every plan, for the last 24 months
    'subscriptions', coalesce((select jsonb_agg(jsonb_build_object('month', to_char(x.month, 'YYYY-MM'), 'business_id', x.business_id, 'plan', x.plan, 'users', x.users, 'amount', x.amount) order by x.month desc, x.business_id, x.amount desc, x.plan)
      from (select u.month, u.business_id, u.plan, sum(u.users)::bigint as users, sum(u.amount)::bigint as amount from books.subscriptions u join books.txns t on t.id = u.txn_id and not t.void
            where u.month >= first_month - interval '12 months' group by 1, 2, 3) x), '[]'),
    'dues', coalesce((select jsonb_agg(jsonb_build_object('account_id', account_id, 'party_id', party_id, 'business_id', business_id, 'amount', open, 'overdue', late, 'next_due', next_due))
      from (select account_id, party_id, business_id, sum(open)::bigint as open, coalesce(sum(open) filter (where due_date < d), 0)::bigint as late, min(due_date) filter (where open > 0) as next_due
            from books.open_items group by 1, 2, 3 having sum(open) > 0) x), '[]'),
    'positions', coalesce((select jsonb_agg(jsonb_build_object('account_id', account_id, 'party_id', party_id, 'business_id', business_id, 'amount', abs(net)))
      from (select account_id, party_id, business_id, sum(debit - credit)::bigint as net from books.lines where not void and account_id in (1400, 2100) and party_id is not null group by 1, 2, 3 having sum(debit - credit) <> 0) x), '[]'),
    'agreements', coalesce((select jsonb_agg(to_jsonb(a) - 'txn_id' || jsonb_build_object('day', t.day) order by t.day desc, a.id desc) from books.agreements a join books.txns t on t.id = a.txn_id and not t.void), '[]'),
    'assets', coalesce((select jsonb_agg(to_jsonb(a) - 'txn_id' order by a.id desc) from books.assets a where a.status <> 'Void'), '[]'),
    'recent', books.records('{"limit": 40}'));
end $$;

create or replace function books.check_books() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(problem), '[]') from (
    select 'Entry ' || txn_id || ' does not balance' as problem from books.lines group by txn_id, business_id having sum(debit) <> sum(credit)
    union all select 'Monthly totals differ from the entries' where exists (
      select 1 from (select date_trunc('month', day)::date as month, business_id, account_id, sum(debit - credit) as net from books.lines where not void group by 1, 2, 3) l
      full join books.totals t using (month, business_id, account_id) where coalesce(l.net, 0) <> coalesce(t.net, 0))
    union all select 'Stock value of ' || b.name || ' differs from its products' from books.businesses b
      where coalesce((select sum(debit - credit) from books.lines where not void and account_id = 1200 and business_id = b.id), 0)
         <> coalesce((select sum(m.value) from books.stock_moves m join books.products g on g.id = m.product_id where not m.void and g.business_id = b.id), 0)
    union all select 'Subscription income differs from its users' where coalesce((select sum(credit - debit) from books.lines where not void and account_id = 4050), 0)
         <> coalesce((select sum(u.amount) from books.subscriptions u join books.txns t on t.id = u.txn_id and not t.void), 0)
    union all select 'Money between businesses does not match' where (select coalesce(sum(debit - credit), 0) from books.lines where not void and account_id in (1600, 2200)) <> 0
    union all select 'Dues without a name exist' where exists (select 1 from books.lines where account_id in (1100, 2000, 2100, 1400) and party_id is null)) x $$;

create or replace function books.export_rows(p jsonb) returns jsonb language plpgsql stable set search_path = '' as $$
declare t text := p->>'table'; out jsonb;
begin
  if t is null then
    return jsonb_build_object('version', (select version from books.state), 'tables', array['settings','members','owners','businesses','invoice_counters','accounts','parties','products','employees','txns','assets','lines','stock_moves','invoices','invoice_lines','return_lines','subscriptions','agreements','requests','audit']);
  end if;
  if not exists (select 1 from pg_catalog.pg_tables where schemaname = 'books' and tablename = t) then raise exception 'Unknown table'; end if;
  execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from (select * from books.%I order by 1, 2 offset $1 limit 2000) x', t) into out using coalesce((p->>'offset')::int, 0);
  return out;
end $$;

create or replace function public.book_write(name text, p jsonb, request uuid) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare m books.members := books.member(); done books.requests; res jsonb;
begin
  if request is null then raise exception 'Missing request number'; end if;
  p := coalesce(p, '{}');
  -- One save at a time, so stock, dues and invoice numbers can never be read halfway.
  perform pg_advisory_xact_lock(724001);
  select * into done from books.requests where id = request;
  if found then
    if done.user_id <> m.user_id or done.action <> name then raise exception 'This form was already used'; end if;
    return jsonb_build_object('result', done.result, 'data', books.snapshot(m), 'repeated', true);
  end if;
  case name
    when 'entry' then res := books.entry(books.txt(p, 'kind', 30), p);
    when 'sale' then res := books.sale(p);
    when 'purchase' then res := books.purchase(p);
    when 'subscription' then res := books.subscription(p);
    when 'sale_return' then res := books.sale_return(p);
    when 'stock_adjust' then res := books.stock_adjust(p);
    when 'void' then res := books.void_txn(p);
    when 'business_save' then res := books.business_save(p);
    when 'product_save' then res := books.product_save(p);
    when 'employee_save' then res := books.employee_save(p);
    when 'party_save' then res := books.party_save(p);
    when 'asset_save' then res := books.asset_save(p);
    when 'account_save' then res := books.account_save(p);
    when 'owners_save' then res := books.owners_save(p);
    when 'settings_save' then res := books.settings_save(p);
    when 'agreement_toggle' then
      update books.agreements set closed = not closed where id = books.int_id(p, 'id');
      if not found then raise exception 'Agreement not found'; end if;
    when 'member_add' then perform books.add_member(books.need(p, 'email', 'Email', 200), p->>'name');
    when 'member_remove' then res := books.member_remove(p);
    when 'onboard' then res := books.onboard(p);
    when 'backup_done' then update books.state set last_backup = now() where id;
    else raise exception 'Unknown action';
  end case;
  set constraints all immediate; -- check the balance now, while an error can still be shown
  insert into books.requests (id, user_id, action, result) values (request, m.user_id, name, res);
  update books.state set version = version + 1 where id;
  return jsonb_build_object('result', res, 'data', books.snapshot(m));
end $$;

revoke execute on all functions in schema books from public;
