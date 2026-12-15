import type { Metadata, Viewport } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'Form', description: 'Your private workout companion', manifest: '/manifest.webmanifest', icons: { apple: '/icon-180.png' }, appleWebApp: { capable: true, title: 'Form', statusBarStyle: 'black-translucent' } };
export const viewport: Viewport = { themeColor: '#111411', width: 'device-width', initialScale: 1, viewportFit: 'cover' };
export default function Layout({children}:{children:React.ReactNode}) { return <html lang="en"><body>{children}</body></html>; }
