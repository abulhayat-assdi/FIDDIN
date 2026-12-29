-- FIDDIN business manager: the accounting rules.
-- The app calls two functions: public.book_read (never changes anything) and
-- public.book_write (one atomic save, then the fresh numbers in the same reply).

/* ---------- reading form values ---------- */

create function books.txt(p jsonb, key text, max_len int default 500) returns text language sql immutable set search_path = '' as $$
  select left(btrim(coalesce(p->>key, '')), max_len) $$;

create function books.need(p jsonb, key text, label text, max_len int default 120) returns text language plpgsql immutable set search_path = '' as $$
declare v text := books.txt(p, key, max_len);
begin
  if v = '' then raise exception '% is required', label; end if;
  return v;
end $$;

-- Whole paisa only. The app turns "1,250.50" into 125050 before it sends it.
create function books.paisa(p jsonb, key text, label text, required boolean default false) returns bigint language plpgsql immutable set search_path = '' as $$
declare v text := books.txt(p, key, 40);
begin
  if v = '' then v := '0'; end if;
  if v !~ '^\d{1,15}$' then raise exception '% is not a valid amount', label; end if;
  if required and v::bigint = 0 then raise exception '% must be more than 0', label; end if;
  return v::bigint;
end $$;

create function books.qty(p jsonb, key text, label text) returns numeric language plpgsql immutable set search_path = '' as $$
declare v text := books.txt(p, key, 40);
begin
  if v !~ '^\d{1,10}(\.\d{1,3})?$' or v::numeric <= 0 then raise exception '% must be more than 0, with at most 3 decimals', label; end if;
  return v::numeric(14,3);
end $$;

create function books.int_id(p jsonb, key text) returns int language sql immutable set search_path = '' as $$
  select case when p->>key ~ '^\d{1,9}$' then (p->>key)::int end $$;

create function books.opt_day(p jsonb, key text, label text) returns date language plpgsql immutable set search_path = '' as $$
declare v text := books.txt(p, key, 20);
begin
  if v = '' then return null; end if;
  if v !~ '^20\d\d-\d\d-\d\d$' then raise exception '% is not valid', label; end if;
  return v::date;
exception when datetime_field_overflow then raise exception '% is not valid', label;
end $$;

create function books.today() returns date language sql stable set search_path = '' as $$
  select (now() at time zone (select time_zone from books.settings))::date $$;

create function books.money(v bigint) returns text language sql stable set search_path = '' as $$
  select (select currency from books.settings) || trim(to_char(v / 100.0, case when v % 100 = 0 then 'FM999999999999990' else 'FM999999999999990.00' end)) $$;

-- The day of an entry: needed, not in the future, not in a locked period.
create function books.entry_day(p jsonb) returns date language plpgsql stable set search_path = '' as $$
declare d date := books.opt_day(p, 'day', 'Date');
begin
  if d is null then raise exception 'Date is required'; end if;
  if d > books.today() then raise exception 'The date cannot be in the future'; end if;
  perform books.open_day(d);
  return d;
end $$;

create function books.open_day(d date) returns void language plpgsql stable set search_path = '' as $$
declare l date := (select lock_date from books.settings);
begin
  if d <= l then raise exception 'Entries up to % are locked', to_char(l, 'FMDD Mon YYYY'); end if;
end $$;

/* ---------- looking things up ---------- */

create function books.member() returns books.members language plpgsql stable set search_path = '' as $$
declare m books.members;
begin
  select * into m from books.members where user_id = auth.uid() and active;
  if not found then raise exception 'This login has no access to the books. Ask an owner to add you.' using errcode = '42501'; end if;
  return m;
end $$;

create function books.business(p jsonb, key text default 'business_id') returns int language plpgsql stable set search_path = '' as $$
declare b books.businesses;
begin
  select * into b from books.businesses where id = books.int_id(p, key);
  if not found then raise exception 'Choose the business'; end if;
  if not b.active then raise exception '% is closed', b.name; end if;
  return b.id;
end $$;

create function books.money_account(p jsonb, key text default 'money') returns int language plpgsql stable set search_path = '' as $$
declare a int := (select id from books.accounts where id = books.int_id(p, key) and kind = 'money' and active);
begin
  if a is null then raise exception 'Choose a money account'; end if;
  return a;
end $$;

create function books.category(p jsonb, account_type text) returns int language plpgsql stable set search_path = '' as $$
declare a int := (select id from books.accounts where id = books.int_id(p, 'category') and kind = 'category' and type = account_type and active);
begin
  if a is null then raise exception 'Choose what it was for'; end if;
  return a;
end $$;

create function books.owner(p jsonb, key text default 'owner_id') returns int language plpgsql stable set search_path = '' as $$
declare a int := (select id from books.owners where id = books.int_id(p, key));
begin
  if a is null then raise exception 'Choose the owner'; end if;
  return a;
end $$;

create function books.known_party(p jsonb) returns int language plpgsql stable set search_path = '' as $$
declare a int := (select id from books.parties where id = books.int_id(p, 'party_id'));
begin
  if a is null then raise exception 'Choose a person or company'; end if;
  return a;
end $$;

-- Finds a person or company by name, or adds them.
create function books.party(p jsonb, party_type text, required boolean default false) returns int language plpgsql volatile set search_path = '' as $$
declare v text := books.txt(p, 'party_name', 120); a int;
begin
  if v = '' then
    if required then raise exception '% name is required', party_type; end if;
    return null;
  end if;
  select id into a from books.parties where lower(name) = lower(v);
  if a is null then insert into books.parties (name, type) values (v, party_type) returning id into a; end if;
  return a;
end $$;

-- Debit minus credit still standing for one contact in one business.
create function books.standing(account int, party int, business int) returns bigint language sql stable set search_path = '' as $$
  select coalesce(sum(debit - credit), 0)::bigint from books.lines
  where not void and account_id = account and party_id = party and business_id = business $$;

create function books.advance_open(employee int, business int) returns bigint language sql stable set search_path = '' as $$
  select coalesce(sum(debit - credit), 0)::bigint from books.lines
  where not void and employee_id = employee and account_id = 1500 and business_id = business $$;

create function books.stock_of(product int, out qty numeric, out value bigint) language sql stable set search_path = '' as $$
  select coalesce(sum(qty), 0), coalesce(sum(value), 0)::bigint from books.stock_moves where not void and product_id = product $$;

create function books.last_cost(product int) returns numeric language sql stable set search_path = '' as $$
  select coalesce((select value / qty from books.stock_moves where not void and product_id = product and qty > 0 order by id desc limit 1), 0) $$;

-- Value of taking q out of stock at weighted average cost. Taking the last piece takes the last paisa too.
create function books.out_value(product int, q numeric) returns bigint language plpgsql stable set search_path = '' as $$
declare s record := books.stock_of(product);
begin
  if s.qty > 0 and q = s.qty then return s.value; end if;
  if s.qty > 0 then return round(s.value * q / s.qty); end if;
  return round(books.last_cost(product) * q);
end $$;

/* ---------- posting ---------- */

create function books.new_txn(d date, txn_kind text, p jsonb) returns bigint language plpgsql volatile set search_path = '' as $$
declare t bigint; r text := nullif(books.txt(p, 'receipt', 120), '');
begin
  if r !~ '^\d{4}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$' then raise exception 'The receipt file is not valid'; end if;
  insert into books.txns (day, kind, note, receipt, created_by) values (d, txn_kind, books.txt(p, 'note'), r, auth.uid()) returning id into t;
  return t;
end $$;

-- "x" holds the optional parts of a line: party_id, owner_id, employee_id, asset_id, peer_id, channel, salary_month, due_date.
create function books.add(t bigint, business int, account int, dr bigint, cr bigint, x jsonb default '{}') returns void language plpgsql volatile set search_path = '' as $$
begin
  if coalesce(dr, 0) = 0 and coalesce(cr, 0) = 0 then return; end if;
  insert into books.lines (txn_id, day, business_id, account_id, debit, credit, party_id, owner_id, employee_id, asset_id, peer_id, channel, salary_month, due_date)
  select t, tx.day, business, account, coalesce(dr, 0), coalesce(cr, 0), (x->>'party_id')::int, (x->>'owner_id')::int, (x->>'employee_id')::int,
    (x->>'asset_id')::int, (x->>'peer_id')::int, coalesce(x->>'channel', ''), coalesce(x->>'salary_month', ''), (x->>'due_date')::date
  from books.txns tx where tx.id = t;
end $$;

-- The credit side of something bought: a money account, "credit" (pay later), "owner:ID" or "opening".
create function books.add_paid_by(t bigint, business int, amount bigint, p jsonb, party int) returns void language plpgsql volatile set search_path = '' as $$
declare how text := books.need(p, 'paid_by', 'Paid by', 20);
begin
  if how = 'credit' then
    if party is null then raise exception 'Enter who you will pay'; end if;
    perform books.add(t, business, 2000, 0, amount, jsonb_build_object('party_id', party, 'due_date', books.opt_day(p, 'due_date', 'Due date')));
  elsif how = 'opening' then
    perform books.add(t, business, 3900, 0, amount);
  elsif how like 'owner:%' then
    perform books.add(t, business, 3000, 0, amount, jsonb_build_object('owner_id', books.owner(jsonb_build_object('owner_id', substr(how, 7)))));
  else
    perform books.add(t, business, books.money_account(p, 'paid_by'), 0, amount, jsonb_build_object('party_id', party));
  end if;
end $$;

create function books.entry(kind text, p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  d date := books.entry_day(p);
  b int; b2 int; t bigint; amt bigint; amt2 bigint; amt3 bigint; have bigint; acc int; acc2 int; who int; cat int;
  x jsonb; e books.employees; a books.assets; what text; debit_side boolean;
begin
  -- Entries that start from a person or a thing carry their own business.
  if kind in ('salary', 'salary_advance') then
    select * into e from books.employees where id = books.int_id(p, 'employee_id');
    if not found then raise exception 'Choose the staff member'; end if;
    b := books.business(jsonb_build_object('business_id', e.business_id));
    x := jsonb_build_object('employee_id', e.id);
  elsif kind = 'asset_sell' then
    select * into a from books.assets where id = books.int_id(p, 'asset_id') for update;
    if not found then raise exception 'Choose the equipment'; end if;
    if a.status in ('Gone', 'Void') then raise exception 'This one is already gone'; end if;
    b := books.business(jsonb_build_object('business_id', a.business_id));
  else
    b := books.business(p);
  end if;

  case kind
  when 'income' then
    amt := books.paisa(p, 'amount', 'Amount', true); cat := books.category(p, 'Income'); acc := books.money_account(p);
    x := jsonb_build_object('party_id', books.party(p, 'Customer'));
    t := books.new_txn(d, kind, p);
    perform books.add(t, b, acc, amt, 0, x); perform books.add(t, b, cat, 0, amt, x);

  when 'expense' then
    amt := books.paisa(p, 'amount', 'Amount', true); cat := books.category(p, 'Expense'); who := books.party(p, 'Supplier');
    t := books.new_txn(d, kind, p);
    perform books.add(t, b, cat, amt, 0, jsonb_build_object('party_id', who, 'channel', case when cat = 5100 then books.txt(p, 'channel', 60) else '' end));
    perform books.add_paid_by(t, b, amt, p, who);

  when 'receive_due' then
    amt := books.paisa(p, 'amount', 'Amount', true); who := books.known_party(p); acc := books.money_account(p);
    have := books.standing(1100, who, b);
    if amt > have then raise exception 'Only % is due from this customer', books.money(greatest(have, 0)); end if;
    x := jsonb_build_object('party_id', who); t := books.new_txn(d, kind, p);
    perform books.add(t, b, acc, amt, 0, x); perform books.add(t, b, 1100, 0, amt, x);

  when 'pay_due' then
    amt := books.paisa(p, 'amount', 'Amount', true); who := books.known_party(p); acc := books.money_account(p);
    have := -books.standing(2000, who, b);
    if amt > have then raise exception 'Only % is owed to this supplier', books.money(greatest(have, 0)); end if;
    x := jsonb_build_object('party_id', who); t := books.new_txn(d, kind, p);
    perform books.add(t, b, 2000, amt, 0, x); perform books.add(t, b, acc, 0, amt, x);

  when 'owner_add' then
    amt := books.paisa(p, 'amount', 'Amount', true); acc := books.money_account(p); x := jsonb_build_object('owner_id', books.owner(p));
    t := books.new_txn(d, kind, p);
    perform books.add(t, b, acc, amt, 0); perform books.add(t, b, 3000, 0, amt, x);

  when 'owner_take' then
    amt := books.paisa(p, 'amount', 'Amount', true); acc := books.money_account(p); x := jsonb_build_object('owner_id', books.owner(p));
    t := books.new_txn(d, kind, p);
    perform books.add(t, b, 3100, amt, 0, x); perform books.add(t, b, acc, 0, amt);

  when 'transfer' then
    amt := books.paisa(p, 'amount', 'Amount', true); amt2 := books.paisa(p, 'fee', 'Charge');
    acc := books.money_account(p, 'from'); acc2 := books.money_account(p, 'to');
    if acc = acc2 then raise exception 'Choose two different accounts'; end if;
    t := books.new_txn(d, kind, p);
    perform books.add(t, b, acc2, amt, 0); perform books.add(t, b, 5850, amt2, 0); perform books.add(t, b, acc, 0, amt + amt2);

  when 'business_transfer' then
    amt := books.paisa(p, 'amount', 'Amount', true); b2 := books.business(p, 'to_business_id');
    acc := books.money_account(p, 'from'); acc2 := books.money_account(p, 'to');
    if b = b2 then raise exception 'Choose two different businesses'; end if;
    t := books.new_txn(d, kind, p);
    perform books.add(t, b, 1600, amt, 0, jsonb_build_object('peer_id', b2)); perform books.add(t, b, acc, 0, amt);
    perform books.add(t, b2, acc2, amt, 0); perform books.add(t, b2, 2200, 0, amt, jsonb_build_object('peer_id', b));

  when 'investment_in' then
    amt := books.paisa(p, 'amount', 'Amount', true); acc := books.money_account(p);
    what := case when p->>'deal' = 'Equity' then 'Equity' else 'Loan' end;
    who := books.party(p, case what when 'Loan' then 'Lender' else 'Investor' end, true);
    x := jsonb_build_object('party_id', who); t := books.new_txn(d, kind, p);
    perform books.add(t, b, acc, amt, 0, x); perform books.add(t, b, case what when 'Loan' then 2100 else 3200 end, 0, amt, x);
    insert into books.agreements (txn_id, direction, kind, party_id, business_id, amount, terms, end_date)
    values (t, 'In', what, who, b, amt, books.txt(p, 'terms'), books.opt_day(p, 'end_date', 'End date'));

  when 'investment_out' then
    amt := books.paisa(p, 'amount', 'Amount', true); acc := books.money_account(p); who := books.party(p, 'Company', true);
    x := jsonb_build_object('party_id', who); t := books.new_txn(d, kind, p);
    perform books.add(t, b, 1400, amt, 0, x); perform books.add(t, b, acc, 0, amt, x);
    insert into books.agreements (txn_id, direction, kind, party_id, business_id, amount, terms, end_date)
    values (t, 'Out', 'Investment', who, b, amt, books.txt(p, 'terms'), books.opt_day(p, 'end_date', 'End date'));

  when 'investment_return' then
    amt := books.paisa(p, 'capital', 'Capital returned'); amt2 := books.paisa(p, 'profit', 'Profit');
    if amt + amt2 = 0 then raise exception 'Enter the capital returned or the profit'; end if;
    who := books.known_party(p); acc := books.money_account(p); have := books.standing(1400, who, b);
    if amt > have then raise exception 'Only % is invested there', books.money(greatest(have, 0)); end if;
    x := jsonb_build_object('party_id', who); t := books.new_txn(d, kind, p);
    perform books.add(t, b, acc, amt + amt2, 0, x); perform books.add(t, b, 1400, 0, amt, x); perform books.add(t, b, 4300, 0, amt2, x);

  when 'loan_repay' then
    amt := books.paisa(p, 'principal', 'Loan amount'); amt2 := books.paisa(p, 'interest', 'Interest');
    if amt + amt2 = 0 then raise exception 'Enter an amount'; end if;
    who := books.known_party(p); acc := books.money_account(p); have := -books.standing(2100, who, b);
    if amt > have then raise exception 'Only % is owed on this loan', books.money(greatest(have, 0)); end if;
    x := jsonb_build_object('party_id', who); t := books.new_txn(d, kind, p);
    perform books.add(t, b, 2100, amt, 0, x); perform books.add(t, b, 5860, amt2, 0, x); perform books.add(t, b, acc, 0, amt + amt2, x);

  when 'investor_payout' then
    amt := books.paisa(p, 'amount', 'Amount', true); who := books.known_party(p); acc := books.money_account(p);
    x := jsonb_build_object('party_id', who); t := books.new_txn(d, kind, p);
    perform books.add(t, b, 3300, amt, 0, x); perform books.add(t, b, acc, 0, amt, x);

  when 'salary' then
    amt := books.paisa(p, 'amount', 'Salary', true); amt2 := books.paisa(p, 'bonus', 'Bonus'); amt3 := books.paisa(p, 'advance_cut', 'Cut from advance');
    acc := books.money_account(p); have := books.advance_open(e.id, b);
    if amt3 > have then raise exception 'Only % of advance is open for %', books.money(greatest(have, 0)), e.name; end if;
    if amt3 > amt + amt2 then raise exception 'The advance cut is more than the salary'; end if;
    what := books.txt(p, 'month', 7);
    if what !~ '^(20\d\d-(0[1-9]|1[0-2]))?$' then raise exception 'Salary month is not valid'; end if;
    t := books.new_txn(d, kind, p);
    perform books.add(t, b, 5200, amt + amt2, 0, x || jsonb_build_object('salary_month', what));
    perform books.add(t, b, 1500, 0, amt3, x); perform books.add(t, b, acc, 0, amt + amt2 - amt3, x);

  when 'salary_advance' then
    amt := books.paisa(p, 'amount', 'Amount', true); acc := books.money_account(p); t := books.new_txn(d, kind, p);
    perform books.add(t, b, 1500, amt, 0, x); perform books.add(t, b, acc, 0, amt, x);

  when 'asset_buy' then
    amt := books.paisa(p, 'amount', 'Cost', true); what := books.need(p, 'asset_name', 'What it is'); who := books.party(p, 'Supplier');
    t := books.new_txn(d, kind, p);
    insert into books.assets (txn_id, business_id, name, category, cost, bought_on, keeper, place)
    values (t, b, what, books.txt(p, 'asset_category', 60), amt, d, books.txt(p, 'keeper', 80), books.txt(p, 'place', 80)) returning id into cat;
    perform books.add(t, b, 1300, amt, 0, jsonb_build_object('asset_id', cat));
    perform books.add_paid_by(t, b, amt, p, who);

  when 'asset_sell' then
    amt := books.paisa(p, 'amount', 'Sold for');
    if d < a.bought_on then raise exception 'It was bought on %, so it cannot go before that', to_char(a.bought_on, 'FMDD Mon YYYY'); end if;
    acc := case when amt > 0 then books.money_account(p) end;
    x := jsonb_build_object('asset_id', a.id); t := books.new_txn(d, kind, p);
    perform books.add(t, b, 1300, 0, a.cost, x); perform books.add(t, b, acc, amt, 0, x);
    perform books.add(t, b, 5900, greatest(a.cost - amt, 0), 0, x); perform books.add(t, b, 4900, 0, greatest(amt - a.cost, 0), x);
    update books.assets set status = 'Gone' where id = a.id;

  when 'opening' then
    amt := books.paisa(p, 'amount', 'Amount', true); what := books.txt(p, 'what', 20); debit_side := true; x := '{}';
    case what
    when 'money' then acc := books.money_account(p);
    when 'receivable' then acc := 1100; x := jsonb_build_object('party_id', books.party(p, 'Customer', true), 'due_date', books.opt_day(p, 'due_date', 'Due date'));
    when 'payable' then acc := 2000; debit_side := false; x := jsonb_build_object('party_id', books.party(p, 'Supplier', true), 'due_date', books.opt_day(p, 'due_date', 'Due date'));
    when 'loan' then acc := 2100; debit_side := false; x := jsonb_build_object('party_id', books.party(p, 'Lender', true));
    when 'investment' then acc := 1400; x := jsonb_build_object('party_id', books.party(p, 'Company', true));
    when 'capital' then acc := 3000; debit_side := false; x := jsonb_build_object('owner_id', books.owner(p));
    else raise exception 'Choose what this balance is';
    end case;
    t := books.new_txn(d, kind, p);
    perform books.add(t, b, acc, case when debit_side then amt else 0 end, case when debit_side then 0 else amt end, x);
    perform books.add(t, b, 3900, case when debit_side then 0 else amt end, case when debit_side then amt else 0 end);

  else raise exception 'Unknown entry';
  end case;
  return jsonb_build_object('txn_id', t);
end $$;

/* ---------- stock and sales ---------- */

create function books.product(it jsonb, business int) returns books.products language plpgsql stable set search_path = '' as $$
declare g books.products;
begin
  select * into g from books.products where id = books.int_id(it, 'product_id');
  if not found then raise exception 'Choose a product'; end if;
  if g.business_id <> business then raise exception '% belongs to another business', g.name; end if;
  return g;
end $$;

create function books.items(p jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(p->'items') is distinct from 'array' or jsonb_array_length(p->'items') = 0 then raise exception 'Add at least one item'; end if;
  if jsonb_array_length(p->'items') > 200 then raise exception 'Too many items in one entry'; end if;
  return p->'items';
end $$;

create function books.need_stock(g books.products, q numeric) returns void language plpgsql stable set search_path = '' as $$
declare have numeric := (books.stock_of(g.id)).qty;
begin
  if q > have and not (select allow_negative_stock from books.settings) then
    raise exception 'Not enough stock: % has % %', g.name, trim_scale(have), g.unit;
  end if;
end $$;

create function books.purchase(p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  d date := books.entry_day(p); b int := books.business(p); rows jsonb := books.items(p); n int := jsonb_array_length(rows);
  extra bigint := books.paisa(p, 'extra_cost', 'Extra cost'); paid bigint := books.paisa(p, 'paid', 'Paid');
  who int; goods bigint := 0; total bigint; left_over bigint; share bigint; t bigint; i int; g books.products;
  ids int[]; qtys numeric[]; vals bigint[];
begin
  for i in 0 .. n - 1 loop
    g := books.product(rows->i, b);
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

create function books.sale(p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  d date := books.entry_day(p); b int := books.business(p); rows jsonb := books.items(p);
  discount bigint := books.paisa(p, 'discount', 'Discount'); delivery bigint := books.paisa(p, 'delivery', 'Delivery charge'); paid bigint := books.paisa(p, 'paid', 'Paid');
  it jsonb; i int; g books.products; q numeric; price bigint; amount bigint; cost bigint; words text;
  goods bigint := 0; services bigint := 0; cogs bigint := 0; total bigint; on_goods bigint;
  t bigint; who int; due date := books.opt_day(p, 'due_date', 'Due date'); v bigint; no int; num text; x jsonb;
  lines jsonb := '[]';
begin
  t := books.new_txn(d, 'sale', p);
  for i in 0 .. jsonb_array_length(rows) - 1 loop
    it := rows->i; q := books.qty(it, 'qty', 'Quantity'); price := books.paisa(it, 'price', 'Price'); amount := round(price * q); words := books.txt(it, 'description', 200); cost := 0;
    if books.int_id(it, 'product_id') is not null then
      g := books.product(it, b);
      perform books.need_stock(g, q);
      cost := books.out_value(g.id, q);
      insert into books.stock_moves (txn_id, product_id, qty, value) values (t, g.id, -q, -cost);
      goods := goods + amount; cogs := cogs + cost;
      if words = '' then words := g.name; end if;
    else
      words := books.need(it, 'description', 'What the item is', 200); services := services + amount;
    end if;
    lines := lines || jsonb_build_object('line_no', i + 1, 'product_id', books.int_id(it, 'product_id'), 'description', words, 'qty', q, 'price', price, 'amount', amount, 'cost', cost);
  end loop;
  if discount > goods + services then raise exception 'The discount is more than the items'; end if;
  total := goods + services - discount + delivery;
  if total <= 0 then raise exception 'The total must be more than 0'; end if;
  if paid > total then raise exception 'Paid is more than the total'; end if;
  who := books.party(p, 'Customer', paid < total);
  x := jsonb_build_object('party_id', who);

  insert into books.invoice_counters as c (business_id, last) values (b, 1) on conflict (business_id) do update set last = c.last + 1 returning last into no;
  num := (select code from books.businesses where id = b) || '-' || lpad(no::text, greatest(4, length(no::text)), '0');
  insert into books.invoices (txn_id, business_id, number, due_date, party_id, customer, subtotal, discount, delivery, total, paid)
  values (t, b, num, case when paid < total then due end, who, coalesce((select name from books.parties where id = who), 'Walk-in customer'), goods + services, discount, delivery, total, paid) returning id into v;
  insert into books.invoice_lines select v, r.* from jsonb_to_recordset(lines) as r(line_no int, product_id int, description text, qty numeric, price bigint, amount bigint, cost bigint);

  on_goods := least(discount, goods);
  if paid > 0 then perform books.add(t, b, books.money_account(p), paid, 0, x); end if;
  perform books.add(t, b, 1100, total - paid, 0, x || jsonb_build_object('due_date', due));
  perform books.add(t, b, 4000, 0, goods - on_goods, x);
  perform books.add(t, b, 4100, 0, services - (discount - on_goods), x);
  perform books.add(t, b, 4200, 0, delivery, x);
  perform books.add(t, b, 5000, cogs, 0); perform books.add(t, b, 1200, 0, cogs);
  return jsonb_build_object('txn_id', t, 'invoice_id', v, 'number', num);
end $$;

-- Goods come back. The customer's due shrinks first; anything beyond it is paid back from a money account.
create function books.sale_return(p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  d date := books.entry_day(p); v books.invoices; l books.invoice_lines; it jsonb; i int; rows jsonb := books.items(p);
  q numeric; before_qty numeric; before_amount bigint; before_cost bigint; amount bigint; cost bigint; net bigint;
  goods bigint := 0; services bigint := 0; cogs bigint := 0; back bigint; due bigint := 0; t bigint; b int; x jsonb;
begin
  select * into v from books.invoices where id = books.int_id(p, 'invoice_id');
  if not found or (select void from books.txns where id = v.txn_id) then raise exception 'This invoice cannot take a return'; end if;
  if d < (select day from books.txns where id = v.txn_id) then raise exception 'The return cannot be before the sale'; end if;
  b := books.business(jsonb_build_object('business_id', v.business_id));
  t := books.new_txn(d, 'sale_return', p);
  for i in 0 .. jsonb_array_length(rows) - 1 loop
    it := rows->i; q := books.qty(it, 'qty', 'Quantity');
    select * into l from books.invoice_lines where invoice_id = v.id and line_no = books.int_id(it, 'line_no');
    if not found then raise exception 'Choose an item from the invoice'; end if;
    select coalesce(sum(r.qty), 0), coalesce(sum(r.amount), 0), coalesce(sum(r.cost), 0) into before_qty, before_amount, before_cost
    from books.return_lines r join books.txns tx on tx.id = r.txn_id and not tx.void where r.invoice_id = v.id and r.line_no = l.line_no;
    if q > l.qty - before_qty then raise exception 'Only % of % can still come back', trim_scale(l.qty - before_qty), l.description; end if;
    -- What the customer really paid for this line, after its part of the discount.
    net := l.amount - coalesce(round(v.discount::numeric * l.amount / nullif(v.subtotal, 0)), 0);
    if q = l.qty - before_qty then amount := net - before_amount; cost := l.cost - before_cost;
    else amount := round(net * q / l.qty); cost := round(l.cost * q / l.qty); end if;
    insert into books.return_lines values (t, v.id, l.line_no, q, amount, cost);
    if l.product_id is not null then
      insert into books.stock_moves (txn_id, product_id, qty, value) values (t, l.product_id, q, cost);
      goods := goods + amount; cogs := cogs + cost;
    else services := services + amount; end if;
  end loop;
  back := goods + services;
  x := jsonb_build_object('party_id', v.party_id);
  if v.party_id is not null then due := least(back, greatest(books.standing(1100, v.party_id, b), 0)); end if;
  perform books.add(t, b, 4000, goods, 0, x); perform books.add(t, b, 4100, services, 0, x);
  perform books.add(t, b, 1100, 0, due, x);
  if back > due then perform books.add(t, b, books.money_account(p), 0, back - due, x); end if;
  perform books.add(t, b, 1200, cogs, 0); perform books.add(t, b, 5000, 0, cogs);
  if back = 0 and cogs = 0 then raise exception 'Nothing to record'; end if;
  return jsonb_build_object('txn_id', t, 'invoice_id', v.id, 'refund', back - due, 'off_due', due);
end $$;

create function books.stock_adjust(p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  d date := books.entry_day(p); g books.products; b int; q numeric := books.qty(p, 'qty', 'Quantity'); value bigint; t bigint;
  opening boolean := p->>'reason' = 'Opening stock'; other int; take boolean := p->>'direction' = 'remove'; note text;
begin
  select * into g from books.products where id = books.int_id(p, 'product_id');
  if not found then raise exception 'Choose a product'; end if;
  b := books.business(jsonb_build_object('business_id', g.business_id));
  other := case when opening then 3900 else 5950 end;
  if take then perform books.need_stock(g, q); value := books.out_value(g.id, q);
  else value := round(books.paisa(p, 'cost', 'Cost each', true) * q); end if;
  if value = 0 then raise exception 'This product has no cost yet, so there is nothing to record'; end if;
  note := concat_ws('. ', nullif(books.txt(p, 'reason', 60), ''), nullif(books.txt(p, 'note', 400), ''));
  t := books.new_txn(d, case when opening then 'opening_stock' else 'stock_adjust' end, jsonb_build_object('note', note));
  insert into books.stock_moves (txn_id, product_id, qty, value) values (t, g.id, case when take then -q else q end, case when take then -value else value end);
  perform books.add(t, b, 1200, case when take then 0 else value end, case when take then value else 0 end);
  perform books.add(t, b, other, case when take then value else 0 end, case when take then 0 else value end);
  return jsonb_build_object('txn_id', t);
end $$;

/* ---------- void ---------- */

create function books.void_txn(p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare t books.txns; r record; s record;
begin
  select * into t from books.txns where id = (books.need(p, 'txn_id', 'Entry', 18))::bigint for update;
  if not found or t.void then raise exception 'Entry not found or already void'; end if;
  perform books.open_day(t.day);
  if exists (select 1 from books.return_lines l join books.txns x on x.id = l.txn_id and not x.void join books.invoices v on v.id = l.invoice_id where v.txn_id = t.id) then
    raise exception 'Cannot void: goods from this sale came back. Void the return first.';
  end if;
  if exists (select 1 from books.assets a join books.lines l on l.asset_id = a.id and not l.void and l.txn_id <> t.id where a.txn_id = t.id) then
    raise exception 'Cannot void: this equipment was sold later. Void that entry first.';
  end if;

  update books.txns set void = true, voided_by = auth.uid(), voided_at = now() where id = t.id;
  update books.lines set void = true where txn_id = t.id;
  update books.stock_moves set void = true where txn_id = t.id;

  -- A void must not leave a payment without the due, loan or advance it paid.
  for r in select distinct account_id, party_id, employee_id, business_id from books.lines
           where txn_id = t.id and account_id in (1100, 1400, 1500, 2000, 2100) loop
    if r.account_id = 1500 then
      if books.advance_open(r.employee_id, r.business_id) < 0 then raise exception 'Cannot void: the advance was already cut from a salary. Void that salary first.'; end if;
    elsif books.standing(r.account_id, r.party_id, r.business_id) * (case when r.account_id in (2000, 2100) then -1 else 1 end) < 0 then
      raise exception 'Cannot void: %. Void that later entry first.', case r.account_id when 1100 then 'the customer already paid part of it' when 2000 then 'the supplier was already paid part of it'
        when 2100 then 'part of the loan was already repaid' else 'part of the investment already came back' end;
    end if;
  end loop;
  for r in select distinct product_id from books.stock_moves where txn_id = t.id loop
    s := books.stock_of(r.product_id);
    if (s.qty < 0 and not (select allow_negative_stock from books.settings)) or (s.qty >= 0 and s.value < 0) or (s.qty = 0 and s.value <> 0) then
      raise exception 'Cannot void: some of this stock was already sold';
    end if;
  end loop;

  update books.assets set status = 'Void' where txn_id = t.id;
  update books.assets a set status = 'In use' from books.lines l where t.kind = 'asset_sell' and l.txn_id = t.id and l.asset_id = a.id;
  return jsonb_build_object('txn_id', t.id);
end $$;

/* ---------- names, prices, settings ---------- */

create function books.business_save(p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare v_id int := books.int_id(p, 'id'); v_name text := books.need(p, 'name', 'Business name', 60);
  v_code text := left(regexp_replace(upper(books.need(p, 'code', 'Short code', 20)), '[^A-Z0-9]', '', 'g'), 5); v_color text := nullif(lower(books.txt(p, 'color', 7)), '');
begin
  if v_code = '' then raise exception 'The short code needs letters A to Z or numbers'; end if;
  if v_color !~ '^#[0-9a-f]{6}$' then raise exception 'Pick a colour'; end if;
  if exists (select 1 from books.businesses where lower(name) = lower(v_name) and id is distinct from v_id) then raise exception 'A business with this name already exists'; end if;
  if exists (select 1 from books.businesses where code = v_code and id is distinct from v_id) then raise exception 'Short code % is already used', v_code; end if;
  if v_id is null then
    insert into books.businesses (name, code, description, color, start_date)
    values (v_name, v_code, books.txt(p, 'description', 300), v_color, coalesce(books.opt_day(p, 'start_date', 'Start date'), books.today())) returning id into v_id;
  else
    update books.businesses set name = v_name, code = v_code, description = books.txt(p, 'description', 300), color = v_color,
      active = head_office or coalesce((p->>'active')::boolean, true) where id = v_id;
    if not found then raise exception 'Business not found'; end if;
  end if;
  return jsonb_build_object('id', v_id);
end $$;

create function books.product_save(p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare v_id int := books.int_id(p, 'id'); b int := books.business(p); v_name text := books.need(p, 'name', 'Product name');
  v_level text := coalesce(nullif(books.txt(p, 'reorder_level', 20), ''), '0');
begin
  if v_level !~ '^\d{1,10}(\.\d{1,3})?$' then raise exception 'The low stock level is not valid'; end if;
  if v_id is null then
    insert into books.products (business_id, name, sku, unit, sale_price, reorder_level, active)
    values (b, v_name, books.txt(p, 'sku', 40), coalesce(nullif(books.txt(p, 'unit', 20), ''), 'pcs'), books.paisa(p, 'sale_price', 'Sale price'), v_level::numeric, coalesce((p->>'active')::boolean, true)) returning id into v_id;
  else
    if exists (select 1 from books.products where id = v_id and business_id <> b) and exists (select 1 from books.stock_moves where product_id = v_id) then
      raise exception 'This product has stock history, so its business cannot change';
    end if;
    update books.products set business_id = b, name = v_name, sku = books.txt(p, 'sku', 40), unit = coalesce(nullif(books.txt(p, 'unit', 20), ''), 'pcs'),
      sale_price = books.paisa(p, 'sale_price', 'Sale price'), reorder_level = v_level::numeric, active = coalesce((p->>'active')::boolean, true) where id = v_id;
    if not found then raise exception 'Product not found'; end if;
  end if;
  return jsonb_build_object('id', v_id);
end $$;

create function books.employee_save(p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare v_id int := books.int_id(p, 'id'); b int := books.business(p); v_name text := books.need(p, 'name', 'Name');
begin
  if v_id is null then
    insert into books.employees (business_id, name, phone, designation, join_date, salary, active)
    values (b, v_name, books.txt(p, 'phone', 30), books.txt(p, 'designation', 80), books.opt_day(p, 'join_date', 'Join date'), books.paisa(p, 'salary', 'Salary'), coalesce((p->>'active')::boolean, true)) returning id into v_id;
  else
    if exists (select 1 from books.employees where id = v_id and business_id <> b and books.advance_open(id, business_id) <> 0) then
      raise exception 'Clear the open salary advance before moving this person to another business';
    end if;
    update books.employees set business_id = b, name = v_name, phone = books.txt(p, 'phone', 30), designation = books.txt(p, 'designation', 80),
      join_date = books.opt_day(p, 'join_date', 'Join date'), salary = books.paisa(p, 'salary', 'Salary'), active = coalesce((p->>'active')::boolean, true) where id = v_id;
    if not found then raise exception 'Staff member not found'; end if;
  end if;
  return jsonb_build_object('id', v_id);
end $$;

create function books.party_save(p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare v_id int := books.int_id(p, 'id'); v_name text := books.need(p, 'name', 'Name'); v_type text := books.txt(p, 'type', 20);
begin
  if v_type not in ('Customer', 'Supplier', 'Lender', 'Investor', 'Company') then v_type := 'Customer'; end if;
  if exists (select 1 from books.parties where lower(name) = lower(v_name) and id is distinct from v_id) then raise exception 'Another contact already has this name'; end if;
  if v_id is null then insert into books.parties (name, type, phone, note) values (v_name, v_type, books.txt(p, 'phone', 30), books.txt(p, 'note', 300)) returning id into v_id;
  else
    update books.parties set name = v_name, type = v_type, phone = books.txt(p, 'phone', 30), note = books.txt(p, 'note', 300) where id = v_id;
    if not found then raise exception 'Contact not found'; end if;
  end if;
  return jsonb_build_object('id', v_id);
end $$;

create function books.asset_save(p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
begin
  if books.txt(p, 'status') not in ('In use', 'Idle', 'Damaged') then raise exception 'Choose the condition'; end if;
  update books.assets set keeper = books.txt(p, 'keeper', 80), place = books.txt(p, 'place', 80), status = books.txt(p, 'status')
  where id = books.int_id(p, 'id') and status not in ('Gone', 'Void');
  if not found then raise exception 'This one can no longer change'; end if;
  return p->'id';
end $$;

create function books.account_save(p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare v_id int := books.int_id(p, 'id'); v_name text := books.need(p, 'name', 'Name', 60); g text := books.txt(p, 'group'); v_active boolean := coalesce((p->>'active')::boolean, true);
begin
  if exists (select 1 from books.accounts where lower(name) = lower(v_name) and id is distinct from v_id) then raise exception 'This name is already used'; end if;
  if v_id is not null then
    if not v_active and exists (select 1 from books.accounts where id = v_id and kind = 'money') then
      if (select coalesce(sum(net), 0) from books.totals where account_id = v_id) <> 0 then raise exception 'Move the money out of this account before hiding it'; end if;
      if not exists (select 1 from books.accounts where kind = 'money' and active and id <> v_id) then raise exception 'Keep at least one money account'; end if;
    end if;
    update books.accounts set name = v_name, active = v_active where id = v_id and kind <> 'system';
    if not found then raise exception 'This account is used by the app and cannot change'; end if;
    return jsonb_build_object('id', v_id);
  end if;
  if g not in ('money', 'income', 'expense') then raise exception 'Choose what to add'; end if;
  -- New ones get the first free number in their own range, clear of the numbers the rules use.
  select min(n) into v_id from generate_series(case g when 'money' then 1041 when 'income' then 4901 else 6000 end, case g when 'money' then 1099 when 'income' then 4999 else 6999 end) n
  where not exists (select 1 from books.accounts where id = n);
  if v_id is null then raise exception 'No room for more of these'; end if;
  insert into books.accounts values (v_id, v_name, case g when 'money' then 'Asset' when 'income' then 'Income' else 'Expense' end, case g when 'money' then 'money' else 'category' end, true);
  return jsonb_build_object('id', v_id);
end $$;

create function books.owners_save(p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare rows jsonb := p->'owners'; o jsonb; total numeric := 0; share text; keep int[] := '{}'; v_id int; r record; names text[] := '{}'; v_name text;
begin
  if jsonb_typeof(rows) is distinct from 'array' or jsonb_array_length(rows) = 0 then raise exception 'Add at least one owner'; end if;
  if jsonb_array_length(rows) > 20 then raise exception 'Too many owners'; end if;
  for o in select * from jsonb_array_elements(rows) loop
    v_name := books.need(o, 'name', 'Owner name', 60); share := books.txt(o, 'share', 10);
    if share !~ '^\d{1,3}(\.\d{1,3})?$' or share::numeric > 100 then raise exception 'Each share must be between 0 and 100'; end if;
    if lower(v_name) = any (names) then raise exception 'Two owners have the same name'; end if;
    names := names || lower(v_name); total := total + share::numeric;
    if books.int_id(o, 'id') is not null then keep := keep || books.int_id(o, 'id'); end if;
  end loop;
  if total <> 100 then raise exception 'Shares must add up to 100'; end if;
  for r in select * from books.owners where id <> all (keep) loop
    if exists (select 1 from books.lines where owner_id = r.id) then raise exception '% has money records, so they cannot be removed. Set their share to 0.', r.name; end if;
    delete from books.owners where id = r.id;
  end loop;
  update books.owners set name = '~' || id where id = any (keep) and lower(name) is distinct from (select lower(btrim(e->>'name')) from jsonb_array_elements(rows) e where e->>'id' = books.owners.id::text);
  for o in select * from jsonb_array_elements(rows) loop
    v_id := books.int_id(o, 'id');
    if v_id is null then insert into books.owners (name, share) values (books.txt(o, 'name', 60), (o->>'share')::numeric);
    else update books.owners set name = books.txt(o, 'name', 60), share = (o->>'share')::numeric where id = v_id;
      if not found then raise exception 'Owner not found'; end if;
    end if;
  end loop;
  return '{}';
end $$;

create function books.settings_save(p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
begin
  if p ? 'company_name' then perform books.need(p, 'company_name', 'Company name'); end if;
  if p ? 'currency' then perform books.need(p, 'currency', 'Currency sign'); end if;
  if p ? 'accent' and lower(p->>'accent') !~ '^#[0-9a-f]{6}$' then raise exception 'Pick a colour'; end if;
  if p ? 'fiscal_month' and p->>'fiscal_month' !~ '^([1-9]|1[0-2])$' then raise exception 'Choose a month'; end if;
  if p ? 'number_style' and p->>'number_style' not in ('lakh', 'thousand') then raise exception 'Choose a number style'; end if;
  if books.opt_day(p, 'lock_date', 'Lock date') > books.today() then raise exception 'The lock date cannot be in the future'; end if;
  update books.settings set
    company_name = case when p ? 'company_name' then books.txt(p, 'company_name', 60) else company_name end,
    tagline = case when p ? 'tagline' then books.txt(p, 'tagline', 80) else tagline end,
    currency = case when p ? 'currency' then books.txt(p, 'currency', 4) else currency end,
    number_style = case when p ? 'number_style' then p->>'number_style' else number_style end,
    accent = case when p ? 'accent' then lower(p->>'accent') else accent end,
    fiscal_month = case when p ? 'fiscal_month' then (p->>'fiscal_month')::int else fiscal_month end,
    invoice_address = case when p ? 'invoice_address' then books.txt(p, 'invoice_address', 200) else invoice_address end,
    invoice_phone = case when p ? 'invoice_phone' then books.txt(p, 'invoice_phone', 40) else invoice_phone end,
    invoice_footer = case when p ? 'invoice_footer' then books.txt(p, 'invoice_footer', 200) else invoice_footer end,
    lock_date = case when p ? 'lock_date' then books.opt_day(p, 'lock_date', 'Lock date') else lock_date end,
    allow_negative_stock = case when p ? 'allow_negative_stock' then (p->>'allow_negative_stock')::boolean else allow_negative_stock end;
  return '{}';
end $$;

-- A person can be added only after their login exists, so nobody can claim an address first.
create function books.add_member(v_email text, v_name text) returns void language plpgsql volatile set search_path = '' as $$
declare u uuid := (select id from auth.users where lower(email) = lower(btrim(v_email)) and email_confirmed_at is not null);
begin
  if u is null then raise exception 'There is no login for % yet. Create it in Supabase first, under Authentication, Users.', btrim(v_email); end if;
  insert into books.members (user_id, email, name) values (u, lower(btrim(v_email)), left(btrim(coalesce(v_name, '')), 80))
  on conflict (user_id) do update set active = true, email = excluded.email, name = case when excluded.name = '' then books.members.name else excluded.name end;
end $$;

create function books.member_remove(p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
begin
  if p->>'user_id' = auth.uid()::text then raise exception 'You cannot remove yourself'; end if;
  update books.members set active = false where user_id::text = p->>'user_id' and active;
  if not found then raise exception 'Person not found'; end if;
  return '{}';
end $$;

-- First run of a new copy: company, owners and businesses in one step.
create function books.onboard(p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare b jsonb; company text := books.need(p, 'company_name', 'Company name', 60);
begin
  if (select company_name from books.settings) <> '' then raise exception 'This company is already set up'; end if;
  perform books.settings_save(p - 'owners' - 'businesses' - 'lock_date');
  perform books.owners_save(p);
  insert into books.businesses (name, code, description, head_office, start_date) values (left(company, 48) || ' head office', 'HO', 'Main company', true, books.today());
  for b in select * from jsonb_array_elements(coalesce(p->'businesses', '[]')) loop perform books.business_save(b - 'id'); end loop;
  return '{}';
end $$;

/* ---------- reading ---------- */

-- Every due with what is still open on it. Payments settle the oldest first.
create view books.open_items as
  with l as (
    select id, txn_id, day, account_id, party_id, business_id, due_date,
      case when account_id = 1100 then debit else credit end as up,
      case when account_id = 1100 then credit else debit end as down
    from books.lines where not void and account_id in (1100, 2000) and party_id is not null),
  c as (
    select *, sum(up) over (partition by account_id, party_id, business_id order by day, id) as running,
      sum(down) over (partition by account_id, party_id, business_id) as settled from l)
  select id, txn_id, day, account_id, party_id, business_id, due_date, up as amount, greatest(0, least(up, running - settled))::bigint as open
  from c where up > 0;

-- The page of entries that match the filters. Built as text so that filters nobody asked for cost nothing.
create function books.record_ids(p jsonb) returns bigint[] language plpgsql stable set search_path = '' as $$
declare f text := ''; ids bigint[]; q text := p->>'q'; hit text;
begin
  if p ? 'from' then f := f || ' and t.day >= ($1->>''from'')::date'; end if;
  if p ? 'to' then f := f || ' and t.day <= ($1->>''to'')::date'; end if;
  if p ? 'before_day' then f := f || ' and (t.day, t.id) < (($1->>''before_day'')::date, ($1->>''before_id'')::bigint)'; end if;
  if p ? 'business_id' then f := f || ' and exists (select 1 from books.lines l where l.txn_id = t.id and l.business_id = ($1->>''business_id'')::int)'; end if;
  if p ? 'party_id' then f := f || ' and exists (select 1 from books.lines l where l.txn_id = t.id and l.party_id = ($1->>''party_id'')::int)'; end if;
  if p ? 'account_id' then f := f || ' and exists (select 1 from books.lines l where l.txn_id = t.id and l.account_id = ($1->>''account_id'')::int)'; end if;
  if p ? 'kinds' then f := f || ' and t.kind = any (string_to_array($1->>''kinds'', '',''))'; end if;
  if p ? 'flow' then
    f := f || ' and $1->>''flow'' = (select case when coalesce(sum(l.debit - l.credit), 0) > 0 then ''in'' when sum(l.debit - l.credit) < 0 then ''out'' else ''none'' end
      from books.lines l join books.accounts a on a.id = l.account_id and a.kind = ''money'' where l.txn_id = t.id)';
  end if;
  if q is not null then
    -- First find who or what the words name, then the entries that touch them.
    hit := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
    f := f || ' and (t.note ilike $2 or replace(t.kind, ''_'', '' '') ilike $2
      or t.id = any (array(select v.txn_id from books.invoices v where v.number ilike $2 or v.customer ilike $2 or v.total = ($1->>''q_amount'')::bigint))
      or t.id = any (array(select l.txn_id from books.lines l where l.party_id = any (array(select id from books.parties where name ilike $2 or phone ilike $2))
           or l.owner_id = any (array(select id from books.owners where name ilike $2)) or l.employee_id = any (array(select id from books.employees where name ilike $2))
           or l.account_id = any (array(select id from books.accounts where name ilike $2))
           or l.debit = ($1->>''q_amount'')::bigint or l.credit = ($1->>''q_amount'')::bigint)))';
  end if;
  execute 'select array(select t.id from books.txns t where true' || f || ' order by t.day desc, t.id desc limit $3)' into ids
    using p, hit, least(coalesce((p->>'limit')::int, 60), 1000);
  return ids;
end $$;

create function books.record_rows(p jsonb) returns table (id bigint, day date, kind text, note text, void boolean, receipt text, amount bigint, cash bigint, businesses int[], parts text[])
language sql stable set search_path = '' as $$
  with pick as materialized (select t.* from unnest(books.record_ids(p)) x(id) join books.txns t on t.id = x.id)
  select t.id, t.day, t.kind, t.note, t.void, t.receipt, coalesce(v.total, s.amount), s.cash, s.businesses,
    array_remove(array[v.number, s.party, s.owner, s.employee, s.accounts], null)
  from pick t left join books.invoices v on v.txn_id = t.id
  cross join lateral (
    select greatest(max(l.debit), max(l.credit)) as amount, coalesce(sum(l.debit - l.credit) filter (where a.kind = 'money'), 0)::bigint as cash,
      array_agg(distinct l.business_id) as businesses, min(c.name) as party, min(o.name) as owner, min(e.name) as employee,
      string_agg(distinct a.name, ', ') filter (where a.kind = 'money' or (a.kind = 'category' and t.kind in ('income', 'expense'))) as accounts
    from books.lines l join books.accounts a on a.id = l.account_id left join books.parties c on c.id = l.party_id
      left join books.owners o on o.id = l.owner_id left join books.employees e on e.id = l.employee_id
    where l.txn_id = t.id) s
  order by t.day desc, t.id desc $$;

create function books.records(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.day desc, r.id desc), '[]') from books.record_rows(jsonb_strip_nulls(p)) r $$;

-- One reply with everything the home screen, the forms and the lists need.
create function books.snapshot(m books.members) returns jsonb language plpgsql stable set search_path = '' as $$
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
    'dues', coalesce((select jsonb_agg(jsonb_build_object('account_id', account_id, 'party_id', party_id, 'business_id', business_id, 'amount', open, 'overdue', late, 'next_due', next_due))
      from (select account_id, party_id, business_id, sum(open)::bigint as open, coalesce(sum(open) filter (where due_date < d), 0)::bigint as late, min(due_date) filter (where open > 0) as next_due
            from books.open_items group by 1, 2, 3 having sum(open) > 0) x), '[]'),
    'positions', coalesce((select jsonb_agg(jsonb_build_object('account_id', account_id, 'party_id', party_id, 'business_id', business_id, 'amount', abs(net)))
      from (select account_id, party_id, business_id, sum(debit - credit)::bigint as net from books.lines where not void and account_id in (1400, 2100) and party_id is not null group by 1, 2, 3 having sum(debit - credit) <> 0) x), '[]'),
    'agreements', coalesce((select jsonb_agg(to_jsonb(a) - 'txn_id' || jsonb_build_object('day', t.day) order by t.day desc, a.id desc) from books.agreements a join books.txns t on t.id = a.txn_id and not t.void), '[]'),
    'assets', coalesce((select jsonb_agg(to_jsonb(a) - 'txn_id' order by a.id desc) from books.assets a where a.status <> 'Void'), '[]'),
    'recent', books.records('{"limit": 40}'));
end $$;

create function books.record(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('lines', (select jsonb_agg(jsonb_build_object('business_id', l.business_id, 'account_id', l.account_id, 'debit', l.debit, 'credit', l.credit, 'due_date', l.due_date) order by l.id) from books.lines l where l.txn_id = t.id),
    'invoice_id', (select id from books.invoices where txn_id = t.id), 'created_at', t.created_at, 'voided_at', t.voided_at,
    'created_by', (select coalesce(nullif(name, ''), email) from books.members where user_id = t.created_by), 'voided_by', (select coalesce(nullif(name, ''), email) from books.members where user_id = t.voided_by))
  from books.txns t where t.id = (p->>'id')::bigint $$;

create function books.invoice_list(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.day desc, r.id desc), '[]') from (
    select v.id, v.number, v.business_id, v.customer, v.total, v.due_date, t.day, t.void, coalesce(o.open, 0) as open,
      coalesce((select sum(l.amount) from books.return_lines l join books.txns x on x.id = l.txn_id and not x.void where l.invoice_id = v.id), 0)::bigint as returned
    from books.invoices v join books.txns t on t.id = v.txn_id left join books.open_items o on o.txn_id = v.txn_id and o.account_id = 1100
    where (books.int_id(p, 'business_id') is null or v.business_id = books.int_id(p, 'business_id'))
      and (p->>'before_day' is null or (t.day, v.id) < ((p->>'before_day')::date, (p->>'before_id')::bigint))
      and (p->>'q' is null or v.number ilike '%' || (p->>'q') || '%' or v.customer ilike '%' || (p->>'q') || '%')
      and case p->>'state' when 'void' then t.void when 'due' then not t.void and coalesce(o.open, 0) > 0 when 'paid' then not t.void and coalesce(o.open, 0) = 0 else true end
    order by t.day desc, v.id desc limit least(coalesce((p->>'limit')::int, 60), 200)) r $$;

create function books.invoice(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(v) || jsonb_build_object('day', t.day, 'void', t.void, 'note', t.note, 'open', coalesce((select open from books.open_items o where o.txn_id = v.txn_id and o.account_id = 1100), 0),
    'phone', coalesce((select phone from books.parties where id = v.party_id), ''),
    'lines', (select jsonb_agg(to_jsonb(l) - 'invoice_id' - 'cost' || jsonb_build_object('returned', coalesce((select sum(r.qty) from books.return_lines r join books.txns x on x.id = r.txn_id and not x.void where r.invoice_id = v.id and r.line_no = l.line_no), 0)) order by l.line_no) from books.invoice_lines l where l.invoice_id = v.id),
    'returned', coalesce((select sum(r.amount) from books.return_lines r join books.txns x on x.id = r.txn_id and not x.void where r.invoice_id = v.id), 0))
  from books.invoices v join books.txns t on t.id = v.txn_id where v.id = (p->>'id')::bigint $$;

create function books.report(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  with r as (select coalesce(books.opt_day(p, 'from', 'From'), '2000-01-01') as f, coalesce(books.opt_day(p, 'to', 'To'), books.today()) as t, books.int_id(p, 'business_id') as b),
  l as materialized (select l.txn_id, l.account_id, l.day, l.channel, l.owner_id, l.debit - l.credit as net, l.day >= r.f as inside, a.type, a.kind
    from books.lines l join books.accounts a on a.id = l.account_id, r where not l.void and l.day <= r.t and (r.b is null or l.business_id = r.b))
  select jsonb_build_object('to', (select t from r),
    'period', coalesce((select jsonb_agg(jsonb_build_array(account_id, net)) from (select account_id, sum(net)::bigint as net from l where inside and type in ('Income', 'Expense') group by 1 having sum(net) <> 0) x), '[]'),
    'balance', coalesce((select jsonb_agg(jsonb_build_array(account_id, net)) from (select account_id, sum(net)::bigint as net from l where type in ('Asset', 'Liability', 'Equity') group by 1 having sum(net) <> 0) x), '[]'),
    'earned_to_date', coalesce((select -sum(net)::bigint from l where type in ('Income', 'Expense')), 0),
    'opening_money', coalesce((select sum(net)::bigint from l where kind = 'money' and not inside), 0),
    'closing_money', coalesce((select sum(net)::bigint from l where kind = 'money'), 0),
    'cash_flow', coalesce((select jsonb_agg(jsonb_build_array(kind, net) order by abs(net) desc) from (select t.kind, sum(l.net)::bigint as net from l join books.txns t on t.id = l.txn_id where l.kind = 'money' and l.inside group by 1 having sum(l.net) <> 0) x), '[]'),
    'marketing', coalesce((select jsonb_agg(jsonb_build_array(channel, net) order by net desc) from (select channel, sum(net)::bigint as net from l where account_id = 5100 and inside group by 1 having sum(net) <> 0) x), '[]'),
    'owners', coalesce((select jsonb_agg(jsonb_build_array(owner_id, put_in, took)) from (select owner_id, coalesce(-sum(net) filter (where account_id = 3000), 0)::bigint as put_in, coalesce(sum(net) filter (where account_id = 3100), 0)::bigint as took from l where owner_id is not null group by 1) x), '[]')) $$;

-- One contact's account: what they owe (or are owed), line by line.
create function books.statement(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(s) order by s.day desc, s.txn_id desc), '[]') from (
    select l.txn_id, l.day, t.kind, t.note, l.business_id, v.number, sum(l.debit) filter (where l.account_id in (1100, 2000, 1400, 2100, 3200))::bigint as debit,
      sum(l.credit) filter (where l.account_id in (1100, 2000, 1400, 2100, 3200))::bigint as credit, max(greatest(l.debit, l.credit)) as amount
    from books.lines l join books.txns t on t.id = l.txn_id left join books.invoices v on v.txn_id = t.id
    where not l.void and l.party_id = books.int_id(p, 'party_id') group by l.txn_id, l.day, t.kind, t.note, l.business_id, v.number
    order by l.day desc, l.txn_id desc limit 300) s $$;

create function books.activity(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(a) order by a.id desc), '[]') from (
    select a.id, a.at, a.what, a.record, a.before, a.after, coalesce(nullif(m.name, ''), m.email, 'Setup') as who from books.audit a left join books.members m on m.user_id = a.user_id
    where p->>'before_id' is null or a.id < (p->>'before_id')::bigint order by a.id desc limit 60) a $$;

-- Recounts everything from the raw lines. Empty list means the books are right.
create function books.check_books() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(problem), '[]') from (
    select 'Entry ' || txn_id || ' does not balance' as problem from books.lines group by txn_id, business_id having sum(debit) <> sum(credit)
    union all select 'Monthly totals differ from the entries' where exists (
      select 1 from (select date_trunc('month', day)::date as month, business_id, account_id, sum(debit - credit) as net from books.lines where not void group by 1, 2, 3) l
      full join books.totals t using (month, business_id, account_id) where coalesce(l.net, 0) <> coalesce(t.net, 0))
    union all select 'Stock value of ' || b.name || ' differs from its products' from books.businesses b
      where coalesce((select sum(debit - credit) from books.lines where not void and account_id = 1200 and business_id = b.id), 0)
         <> coalesce((select sum(m.value) from books.stock_moves m join books.products g on g.id = m.product_id where not m.void and g.business_id = b.id), 0)
    union all select 'Money between businesses does not match' where (select coalesce(sum(debit - credit), 0) from books.lines where not void and account_id in (1600, 2200)) <> 0
    union all select 'Dues without a name exist' where exists (select 1 from books.lines where account_id in (1100, 2000, 2100, 1400) and party_id is null)) x $$;

-- Backup, one table at a time so a big company still fits in one reply.
create function books.export_rows(p jsonb) returns jsonb language plpgsql stable set search_path = '' as $$
declare t text := p->>'table'; out jsonb;
begin
  if t is null then
    return jsonb_build_object('version', (select version from books.state), 'tables', array['settings','members','owners','businesses','invoice_counters','accounts','parties','products','employees','txns','assets','lines','stock_moves','invoices','invoice_lines','return_lines','agreements','requests','audit']);
  end if;
  if not exists (select 1 from pg_catalog.pg_tables where schemaname = 'books' and tablename = t) then raise exception 'Unknown table'; end if;
  execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from (select * from books.%I order by 1, 2 offset $1 limit 2000) x', t) into out using coalesce((p->>'offset')::int, 0);
  return out;
end $$;

/* ---------- the only two doors ---------- */

create function public.book_read(name text, p jsonb default '{}') returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m books.members := books.member();
begin
  p := coalesce(p, '{}');
  return case name
    when 'snapshot' then books.snapshot(m)
    when 'version' then to_jsonb((select version from books.state))
    when 'records' then books.records(p)
    when 'record' then books.record(p)
    when 'invoices' then books.invoice_list(p)
    when 'invoice' then books.invoice(p)
    when 'report' then books.report(p)
    when 'statement' then books.statement(p)
    when 'activity' then books.activity(p)
    when 'members' then (select jsonb_agg(to_jsonb(x) order by x.email) from books.members x where active)
    when 'check' then books.check_books()
    when 'export' then books.export_rows(p)
  end;
end $$;

create function public.book_write(name text, p jsonb, request uuid) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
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
    when 'backup_done' then update books.state set last_backup = now();
    else raise exception 'Unknown action';
  end case;
  set constraints all immediate; -- check the balance now, while an error can still be shown
  insert into books.requests (id, user_id, action, result) values (request, m.user_id, name, res);
  update books.state set version = version + 1;
  return jsonb_build_object('result', res, 'data', books.snapshot(m));
end $$;

create function public.is_member() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from books.members where user_id = auth.uid() and active) $$;

revoke execute on all functions in schema books from public;
revoke execute on function public.book_read(text, jsonb), public.book_write(text, jsonb, uuid), public.is_member() from public, anon;
grant execute on function public.book_read(text, jsonb), public.book_write(text, jsonb, uuid), public.is_member() to authenticated;

/* ---------- receipt photos ---------- */

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;
create policy "Members add receipts" on storage.objects for insert to authenticated with check (bucket_id = 'receipts' and (select public.is_member()));
create policy "Members see receipts" on storage.objects for select to authenticated using (bucket_id = 'receipts' and (select public.is_member()));
