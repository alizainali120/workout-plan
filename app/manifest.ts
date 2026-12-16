import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Form',
    short_name: 'Form',
    description: 'Private workout tracker',
    start_url: '/#today',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0f120f',
    theme_color: '#0f120f',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
  };
}
