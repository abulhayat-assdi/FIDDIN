import { ArrowLeftRight, Boxes, ChartColumn, ContactRound, HandCoins, House, Landmark, Laptop, List, Receipt, Repeat, Scale, Settings, Store, Users, type LucideIcon } from 'lucide-react';
export type Page = { path: string; name: string; icon: LucideIcon; scoped?: boolean; gap?: boolean };
export const PAGES: Page[] = [
  { path: '/', name: 'Home', icon: House, scoped: true }, { path: '/records', name: 'Records', icon: List, scoped: true }, { path: '/invoices', name: 'Invoices', icon: Receipt, scoped: true }, { path: '/dues', name: 'Dues', icon: HandCoins, scoped: true }, { path: '/products', name: 'Products', icon: Boxes, scoped: true }, { path: '/subscriptions', name: 'Subscriptions', icon: Repeat, scoped: true },
  { path: '/businesses', name: 'Businesses', icon: Store, gap: true }, { path: '/staff', name: 'Staff', icon: Users, scoped: true }, { path: '/equipment', name: 'Equipment', icon: Laptop, scoped: true },
  { path: '/owners', name: 'Owners', icon: Scale, gap: true }, { path: '/loans', name: 'Loans and investments', icon: Landmark, scoped: true }, { path: '/reports', name: 'Reports', icon: ChartColumn, scoped: true },
  { path: '/contacts', name: 'Contacts', icon: ContactRound, gap: true }, { path: '/settings', name: 'Settings', icon: Settings },
];
export { ArrowLeftRight };
