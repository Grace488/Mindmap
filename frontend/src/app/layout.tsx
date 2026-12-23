import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { Caveat, Fraunces, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { LangProvider } from '@/components/LangProvider';
import type { AppLang } from '@/types/i18n';
import { ToastProvider } from '@/components/ToastProvider';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const fraunces = Fraunces({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-serif',
  display: 'swap',
});

const caveat = Caveat({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-hand',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'MindMap AI — Turn Your Thoughts Into Clarity',
  description:
    'Tempel catatan berantakan, dapatkan peta ide yang rapi dalam hitungan detik.',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const savedLanguage = (await cookies()).get('mm-lang')?.value;
  const initialLang: AppLang = savedLanguage === 'en' ? 'en' : 'id';

  return (
    <html
      lang={initialLang}
      className={`${plusJakartaSans.variable} ${fraunces.variable} ${caveat.variable}`}
    >
      <body className="min-h-screen bg-[#F5F3EE] font-sans text-[#141414] antialiased">
        <LangProvider initialLang={initialLang}>
          <ToastProvider>{children}</ToastProvider>
        </LangProvider>
      </body>
    </html>
  );
}
