import { Banknote, Boxes, ChartColumn, ChartPie, ContactRound, HandCoins, House, Landmark, Laptop, List, PackagePlus, Receipt, Repeat, Scale, Settings, Store, Users, WalletCards, type LucideIcon } from 'lucide-react';
import type { Snapshot } from '@/lib/types';
export type Page = { path: string; name: string; icon: LucideIcon; group: string; scoped?: boolean; show?: (s: Snapshot, scope: number | null) => boolean };
export const PAGES: Page[] = [
  { path: '/', name: 'Home', icon: House, scoped: true, group: '' }, { path: '/records', name: 'Records', icon: List, scoped: true, group: '' },
  { path: '/profit', name: 'Profit', icon: ChartPie, scoped: true, group: 'Every month' }, { path: '/salary', name: 'Salary', icon: Banknote, scoped: true, group: 'Every month' }, { path: '/expenses', name: 'Expenses', icon: WalletCards, scoped: true, group: 'Every month' }, { path: '/loans', name: 'Loans', icon: Landmark, scoped: true, group: 'Every month' },
  { path: '/products', name: 'Products', icon: Boxes, scoped: true, group: 'Buying and selling' }, { path: '/purchases', name: 'Purchases', icon: PackagePlus, scoped: true, group: 'Buying and selling' }, { path: '/invoices', name: 'Invoices', icon: Receipt, scoped: true, group: 'Buying and selling' }, { path: '/dues', name: 'Dues', icon: HandCoins, scoped: true, group: 'Buying and selling' },
  { path: '/subscriptions', name: 'Subscriptions', icon: Repeat, scoped: true, group: 'Buying and selling', show: (s, scope) => s.businesses.some((b) => b.active && b.subscriptions && (scope === null || b.id === scope || s.businesses.find((x) => x.id === scope)?.head_office)) },
  { path: '/owners', name: 'Owners', icon: Scale, scoped: true, group: 'Company' }, { path: '/businesses', name: 'Businesses', icon: Store, group: 'Company' }, { path: '/staff', name: 'Staff', icon: Users, scoped: true, group: 'Company' }, { path: '/equipment', name: 'Equipment', icon: Laptop, scoped: true, group: 'Company' }, { path: '/reports', name: 'Reports', icon: ChartColumn, scoped: true, group: 'Company' },
  { path: '/contacts', name: 'Contacts', icon: ContactRound, group: 'More' }, { path: '/settings', name: 'Settings', icon: Settings, group: 'More' },
];
export const pagesFor = (s: Snapshot, scope: number | null) => PAGES.filter((p) => !p.show || p.show(s, scope));
