import type { MetadataRoute } from 'next';
export const dynamic = 'force-static';
export default function manifest(): MetadataRoute.Manifest {
  const name = process.env.NEXT_PUBLIC_APP_NAME || 'Business books';
  return { id: '/', name, short_name: name.slice(0, 12), start_url: '/', scope: '/', display: 'standalone', orientation: 'any', background_color: '#d3dedb', theme_color: '#d3dedb', categories: ['business', 'finance'],
    icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] };
}
