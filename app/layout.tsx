import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/rubik';
import { ARRIVAL } from '@/lib/arrival';
import './globals.css';

export const metadata: Metadata = {
  title: 'Sudoku',
  description: 'Free Sudoku with 45 levels in nine art styles, a new puzzle every day, and races against friends. No account needed.',
  appleWebApp: { capable: true, title: 'Sudoku' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0b3f61' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The script puts the art style on this element before React arrives, so the two differ on purpose.
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: ARRIVAL }} /></head>
      <body>{children}</body>
    </html>
  );
}
