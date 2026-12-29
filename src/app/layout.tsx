import type { Metadata, Viewport } from 'next';
import './globals.css';

const name = process.env.NEXT_PUBLIC_APP_NAME || 'Business books';
export const metadata: Metadata = { title: name, description: 'Accounts, stock, invoices and dues for every business in one place.', robots: { index: false, follow: false }, applicationName: name, icons: { icon: '/favicon.png', apple: '/apple-touch-icon.png' }, appleWebApp: { capable: true, title: name, statusBarStyle: 'default' }, formatDetection: { telephone: false } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#d3dedb' };
// Runs before the first paint so the right look is there from the start.
const look = `try{var t=localStorage.getItem('theme'),a=localStorage.getItem('accent'),r=document.documentElement;r.dataset.theme=t||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');if(/^#[0-9a-f]{6}$/.test(a))r.style.setProperty('--hue',a)}catch(e){}`;

export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: look }} /></head><body>{children}</body></html>;
}
