import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/caveat';
import './globals.css';
import { LangProvider } from '@/components/LangProvider';
import type { AppLang } from '@/types/i18n';
import { ToastProvider } from '@/components/ToastProvider';

export const metadata: Metadata = {
  title: 'MindMap AI — Turn Your Thoughts Into Clarity',
  description:
    'Tempel catatan berantakan, dapatkan peta ide yang rapi dalam hitungan detik.',
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/favicon-32x32.png', type: 'image/png', sizes: '32x32' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const savedLanguage = (await cookies()).get('mm-lang')?.value;
  const initialLang: AppLang = savedLanguage === 'en' ? 'en' : 'id';

  return (
    <html lang={initialLang}>
      <body className="min-h-screen bg-[#F5F3EE] font-sans text-[#141414] antialiased">
        <LangProvider initialLang={initialLang}>
          <ToastProvider>{children}</ToastProvider>
        </LangProvider>
      </body>
    </html>
  );
}
