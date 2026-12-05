import './globals.css';
import { AppRouterCacheProvider } from '@mui/material-nextjs/v15-appRouter';
import ThemeRegistry from '@/theme/ThemeRegistry';
import AppLayoutWrapper from '@/components/AppLayoutWrapper';

export const metadata = {
  title: 'SSO Spenspra | SMP Negeri 1 Prambon',
  description: 'Portal Single Sign-On Ekosistem Digital Layanan SMP Negeri 1 Prambon',
  icons: {
    icon: '/image/logo_prambon.png',
    apple: '/image/logo_prambon.png',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body className="antialiased bg-neutral-100 text-neutral-1000 min-h-screen font-sans">
        <AppRouterCacheProvider>
          <ThemeRegistry>
            <AppLayoutWrapper>{children}</AppLayoutWrapper>
          </ThemeRegistry>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
