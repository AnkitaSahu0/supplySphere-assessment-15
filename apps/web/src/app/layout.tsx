import type { Metadata } from 'next';
import { Providers } from '@/components/Providers';
import './globals.css';

export const metadata: Metadata = {
  title: 'SupplySphere — Manufacturing & Supply Chain Operations Platform',
  description:
    'Integrated procurement, warehouse management, production planning, quality inspection, and dispatch operations platform.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans antialiased selection:bg-amber-500/20 selection:text-amber-900">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
