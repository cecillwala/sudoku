import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/rubik';
import './globals.css';

export const metadata: Metadata = {
  title: 'Sudoku',
  description: 'A full-screen Sudoku game with four levels of difficulty.',
  appleWebApp: { capable: true, title: 'Sudoku' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0b3f61' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
