import './globals.css';
import './design-system.css';
import { cookies } from 'next/headers';
import { AppRouterCacheProvider } from '@mui/material-nextjs/v15-appRouter';
import ThemeRegistry from '@/theme/ThemeRegistry';
import AppLayoutWrapper from '@/components/AppLayoutWrapper';
import WebVitalsReporter from '@/components/WebVitalsReporter';
import GlobalSelectDropdown from '@/components/GlobalSelectDropdown';

export const metadata = {
  title: 'Spenspra Belajar | SMP Negeri 1 Prambon',
  description: 'Sistem Pembelajaran Digital (LMS) & e-Ujian CBT Anti-Cheat SMP Negeri 1 Prambon',
  icons: {
    icon: '/image/logo_prambon.png',
    apple: '/image/logo_prambon.png',
  },
};

export default async function RootLayout({ children }) {
  const cookieStore = await cookies();
  const initialSidebarCollapsed = cookieStore.get('spenspra-sidebar-collapsed')?.value === '1';

  return (
    <html lang="id">
      <body className="antialiased min-h-screen">
        <WebVitalsReporter appName="elearning" />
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
