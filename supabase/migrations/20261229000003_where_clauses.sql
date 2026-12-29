-- Supabase refuses any UPDATE without a WHERE that comes in through its API (the safeupdate module),
-- also inside our functions. These two had one on a table with a single row.

create or replace function books.settings_save(p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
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
    allow_negative_stock = case when p ? 'allow_negative_stock' then (p->>'allow_negative_stock')::boolean else allow_negative_stock end
  where id;
  return '{}';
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
