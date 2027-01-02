import './globals.css';
import './design-system.css';
import { AppRouterCacheProvider } from '@mui/material-nextjs/v15-appRouter';
import ThemeRegistry from '@/theme/ThemeRegistry';
import AppLayoutWrapper from '@/components/AppLayoutWrapper';
import WebVitalsReporter from '@/components/WebVitalsReporter';
import GlobalSelectDropdown from '@/components/GlobalSelectDropdown';
import { cookies } from 'next/headers';

export const metadata = {
  title: 'e-Rapor Spenspra | SMP Negeri 1 Prambon',
  description: 'Sistem Informasi e-Rapor Kurikulum Merdeka SMP Negeri 1 Prambon',
  icons: {
    icon: '/image/logo_prambon.png',
    apple: '/image/logo_prambon.png',
  },
};

export default async function RootLayout({ children }) {
  const cookieStore = await cookies();
  const initialSidebarCollapsed =
    cookieStore.get('spenspra_sidebar_collapsed')?.value === 'true';

  return (
    <html lang="id">
      <body className="antialiased min-h-screen font-sans">
        <WebVitalsReporter appName="rapor" />
        <GlobalSelectDropdown />
        <AppRouterCacheProvider>
          <ThemeRegistry>
            <AppLayoutWrapper initialSidebarCollapsed={initialSidebarCollapsed}>
              {children}
            </AppLayoutWrapper>
          </ThemeRegistry>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
