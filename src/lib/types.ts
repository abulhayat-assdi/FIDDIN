// Shapes of what the database sends. Every amount is whole paisa.
export type Business = { id: number; name: string; code: string; description: string; color: string | null; head_office: boolean; active: boolean; start_date: string; subscriptions: boolean };
export type Account = { id: number; name: string; type: 'Asset' | 'Liability' | 'Equity' | 'Income' | 'Expense'; kind: 'money' | 'category' | 'system'; active: boolean };
export type Owner = { id: number; name: string; share: number; put_in: number; took: number };
export type Party = { id: number; name: string; type: string; phone: string; note: string };
export type Product = { id: number; business_id: number; name: string; sku: string; unit: string; sale_price: number; reorder_level: number; active: boolean; qty: number; value: number; cost: number };
export type Employee = { id: number; business_id: number; name: string; phone: string; designation: string; join_date: string | null; salary: number; profit_pct: number; active: boolean; advance: number };
export type Asset = { id: number; business_id: number; name: string; category: string; cost: number; bought_on: string; keeper: string; place: string; status: string };
export type Agreement = { id: number; direction: 'In' | 'Out'; kind: string; party_id: number; business_id: number; amount: number; terms: string; end_date: string | null; closed: boolean; day: string; charge_pct: number; back_pct: number };
/** One owner's part of one business from a month on. No owner means the head office. */
export type Share = { business_id: number; from: string; owner_id: number | null; share: number; salary: number };
/** Money already handed out for a month: 5200 and 5250 are salaries, 3100 profit to an owner, 3400 the head office's part. */
export type Paid = { month: string; business_id: number; account_id: number; owner_id: number | null; employee_id: number | null; amount: number };
export type Cost = Entry & { cost: number; accounts: number[] };
export type Purchase = Entry & { supplier: string | null; open: number; items: { product_id: number; name: string; unit: string; qty: number; value: number }[] };
export type Due = { account_id: number; party_id: number; business_id: number; amount: number; overdue: number; next_due: string | null };
export type Position = { account_id: number; party_id: number; business_id: number; amount: number };
export type Entry = { id: number; day: string; kind: string; note: string; void: boolean; receipt: string | null; amount: number; cash: number; businesses: number[]; parts: string[] };
/** Users and income of one plan of one business in one month. */
export type Subscription = { month: string; business_id: number; plan: string; users: number; amount: number };
export type Settings = { company_name: string; tagline: string; currency: string; number_style: 'lakh' | 'thousand'; accent: string; fiscal_month: number; invoice_address: string; invoice_phone: string; invoice_footer: string; lock_date: string | null; allow_negative_stock: boolean };
export type Snapshot = {
  user: { id: string; email: string; name: string }; today: string; version: number; last_backup: string | null; settings: Settings;
  owners: Owner[]; businesses: Business[]; accounts: Account[]; parties: Party[]; products: Product[]; employees: Employee[]; assets: Asset[]; agreements: Agreement[];
  balances: [number, number, number][]; months: [string, number, number, number][]; dues: Due[]; positions: Position[]; recent: Entry[]; subscriptions: Subscription[];
  shares: Share[]; stakes: [number, number, number, number, number][]; profits: [string, number, number][]; funds: [number, number, number][]; paid: Paid[]; loan_paid: [string, number, number, number, number][];
};
export type InvoiceRow = { id: number; number: string; business_id: number; customer: string; total: number; due_date: string | null; day: string; void: boolean; open: number; returned: number };
export type InvoiceLine = { line_no: number; product_id: number | null; description: string; qty: number; price: number; amount: number; returned: number };
export type Invoice = InvoiceRow & { txn_id: number; party_id: number | null; subtotal: number; discount: number; delivery: number; paid: number; note: string; phone: string; lines: InvoiceLine[] };
export type EntryDetail = { items: { name: string; unit: string; qty: number; value: number }[]; plans: { month: string; plan: string; users: number; price: number; amount: number }[]; lines: { business_id: number; account_id: number; debit: number; credit: number; due_date: string | null }[]; invoice_id: number | null; created_at: string; voided_at: string | null; created_by: string; voided_by: string | null };
export type Report = { to: string; period: [number, number][]; balance: [number, number][]; earned_to_date: number; opening_money: number; closing_money: number; cash_flow: [string, number][]; marketing: [string, number][]; owners: [number, number, number][]; profits: Snapshot['profits']; stakes: Snapshot['stakes'] };
export type StatementRow = { txn_id: number; day: string; kind: string; note: string; business_id: number; number: string | null; debit: number | null; credit: number | null; amount: number };
export type Activity = { id: number; at: string; what: string; record: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null; who: string };
export type Payload = Record<string, unknown>;
