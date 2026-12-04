import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {
  title: 'AnnaConnect | A place at the table',
  description: 'Community-powered free food discovery. Phase 1 foundation.',
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
