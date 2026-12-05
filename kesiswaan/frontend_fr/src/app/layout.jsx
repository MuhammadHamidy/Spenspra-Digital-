import './globals.css';

export const metadata = {
  title: 'Kesiswaan & BK | SMP Negeri 1 Prambon',
  description: 'Portal Layanan Kesiswaan, Tata Tertib, Prestasi & Bimbingan Konseling SMP Negeri 1 Prambon',
  icons: {
    icon: '/image/logo_prambon.png',
    apple: '/image/logo_prambon.png',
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
      <body className="antialiased bg-[#F8F9FC] text-[#172033] min-h-screen">
        {children}
      </body>
    </html>
  );
}
