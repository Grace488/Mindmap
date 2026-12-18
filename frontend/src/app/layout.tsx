import type { Metadata } from 'next';
import { Nunito } from 'next/font/google';
import './globals.css';
import { ToastProvider } from '@/components/ToastProvider';

const nunito = Nunito({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800', '900'],
  variable: '--font-nunito',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'MindMap AI — Turn Your Thoughts Into Clarity',
  description:
    'Tempel catatan berantakan, dapatkan peta ide interaktif yang rapi dalam hitungan detik.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={nunito.variable}>
      <body className="min-h-screen bg-[#FAFAFF] text-[#1E1B4B] antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
