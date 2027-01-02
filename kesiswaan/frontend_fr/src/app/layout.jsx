import './globals.css';
import './design-system.css';
import WebVitalsReporter from '@/components/WebVitalsReporter';
import GlobalSelectDropdown from '@/components/GlobalSelectDropdown';

export const metadata = {
  title: 'Kesiswaan | SMP Negeri 1 Prambon',
  description: 'Portal Layanan Kesiswaan, Ketertiban, Prestasi & Perangkat Pembelajaran SMP Negeri 1 Prambon',
  icons: {
    icon: '/image/new_logo_prambon.png',
    apple: '/image/new_logo_prambon.png',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased bg-[var(--bg-page)] text-[var(--text-strong)] min-h-screen">
        <WebVitalsReporter appName="kesiswaan" />
        <GlobalSelectDropdown />
        {children}
      </body>
    </html>
  );
}
