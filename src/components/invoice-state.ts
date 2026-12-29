import type { InvoiceRow } from '@/lib/types';
export function invoiceState(v: InvoiceRow): [string, 'good' | 'bad' | 'warn' | undefined] {
  if (v.void) return ['Void', 'bad'];
  if (v.returned > 0) return [v.open ? 'Part returned, due' : 'Goods returned', undefined];
  if (!v.open) return ['Paid', 'good'];
  return [v.open < v.total ? 'Part paid' : 'Not paid', 'warn'];
}
