// Money, numbers and days as people read them. Amounts are whole paisa everywhere except on screen.
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const style = { currency: '৳', lakh: true };

const bn = (s: string) => s.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6));

/** "1,250.5" becomes 125050. Null when it is not an amount. Bangla digits work too. */
export function toPaisa(text: string): number | null {
  const s = bn(text).replace(/[,\s৳]/g, '');
  if (s === '') return 0;
  const m = /^(\d{0,13})(?:\.(\d{0,2}))?$/.exec(s);
  if (!m || (!m[1] && !m[2])) return null;
  return Number(m[1] || 0) * 100 + Number((m[2] || '').padEnd(2, '0'));
}
/** Up to three decimals, for quantities. */
export function toQty(text: string): number | null {
  const s = bn(text).replace(/[,\s]/g, '');
  return /^\d{1,10}(\.\d{1,3})?$/.test(s) ? Number(s) : null;
}
/** Paisa times a quantity, rounded the way the database rounds it. */
export function times(paisa: number, qty: number): number {
  const n = BigInt(paisa) * BigInt(Math.round(qty * 1000));
  return Number((n + BigInt(500)) / BigInt(1000));
}
/** Paisa to the plain text an input holds. */
export const plain = (p: number) => (p ? (p % 100 ? (p / 100).toFixed(2) : String(p / 100)) : '');

export function group(whole: string): string {
  if (!style.lakh) return whole.replace(/\B(?=(\d{3})+$)/g, ',');
  return whole.length <= 3 ? whole : whole.slice(0, -3).replace(/\B(?=(\d{2})+$)/g, ',') + ',' + whole.slice(-3);
}
export function money(p: number): string {
  const a = Math.abs(Math.round(p)), rest = a % 100;
  return (p < 0 ? '−' : '') + style.currency + group(String(Math.floor(a / 100))) + (rest ? '.' + String(rest).padStart(2, '0') : '');
}
/** Short form for chart axes. */
export function brief(p: number): string {
  const n = Math.abs(p) / 100, s = p < 0 ? '−' : '', r = (v: number) => String(Math.round(v * 10) / 10);
  if (style.lakh) return s + (n >= 1e7 ? r(n / 1e7) + 'Cr' : n >= 1e5 ? r(n / 1e5) + 'L' : n >= 1e3 ? r(n / 1e3) + 'k' : r(n));
  return s + (n >= 1e6 ? r(n / 1e6) + 'M' : n >= 1e3 ? r(n / 1e3) + 'k' : r(n));
}
export const qty = (n: number) => { const [w, d] = String(Math.abs(n)).split('.'); return (n < 0 ? '−' : '') + group(w) + (d ? '.' + d : ''); };

export const niceDay = (s: string | null | undefined) => (s ? `${Number(s.slice(8, 10))} ${MONTHS[Number(s.slice(5, 7)) - 1].slice(0, 3)} ${s.slice(0, 4)}` : '');
export const longMonth = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
export function shiftDay(iso: string, days: number): string { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); }
export function shiftMonth(ym: string, n: number): string { const t = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; }
export function dayName(iso: string, today: string): string {
  if (iso === today) return 'Today';
  if (iso === shiftDay(today, -1)) return 'Yesterday';
  const near = iso > shiftDay(today, -7) && iso < today;
  return near ? DAYS[new Date(iso + 'T00:00:00Z').getUTCDay()] : niceDay(iso);
}
export function clock(ts: string): string {
  const d = new Date(ts);
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Dhaka' });
}

export const KIND: Record<string, string> = {
  sale: 'Sale', purchase: 'Products bought', expense: 'Expense', income: 'Income', subscription: 'Subscription income', receive_due: 'Customer paid a due', pay_due: 'Paid a supplier', owner_add: 'Owner added money', owner_take: 'Owner took money',
  transfer: 'Moved between accounts', business_transfer: 'Money sent to a business', salary_run: 'Salaries paid', profit_share: 'Profit shared', salary: 'Salary', salary_advance: 'Salary advance', asset_buy: 'Equipment bought', asset_sell: 'Equipment sold or gone',
  investment_in: 'Loan or investment received', investment_out: 'Invested elsewhere', investment_return: 'Money back from an investment', loan_repay: 'Loan repaid', investor_payout: 'Profit paid to an investor',
  opening: 'Opening balance', opening_stock: 'Opening stock', stock_adjust: 'Stock adjusted', sale_return: 'Goods returned',
};
export const kindName = (k: string) => KIND[k] || k.replace(/_/g, ' ');
