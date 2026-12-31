import { NextResponse } from 'next/server';

function resolvePublicOrigin(request, fallbackUrl = '') {
  const forwardedHost = (request.headers.get('x-forwarded-host') || '').split(',')[0].trim();
  const host = forwardedHost || (request.headers.get('host') || '').trim();
  const forwardedProto = (request.headers.get('x-forwarded-proto') || '').split(',')[0].trim();
  const proto =
    forwardedProto ||
    (host.includes('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https');

  if (host && !host.startsWith('0.0.0.0')) {
    return `${proto}://${host}`;
  }
  if (fallbackUrl) {
    return fallbackUrl.replace(/\/+$/, '');
  }
  return request.nextUrl.origin;
}

function getSsoLoginUrl(request, reason = '') {
  const host = request.headers.get('host') || '';
  const isSpenspraCom = host.includes('spenspra.com');
  const isSpenspraSch = host.includes('spenspra.sch.id');

  const defaultSsoUrl = isSpenspraCom
    ? 'https://sso.spenspra.com/login'
    : isSpenspraSch
    ? 'https://sso.spenspra.sch.id/login'
    : 'http://sso.localhost/login';

  const defaultPerpusUrl = isSpenspraCom
    ? 'https://perpus.spenspra.com'
    : isSpenspraSch
    ? 'https://perpus.spenspra.sch.id'
    : 'http://perpus.localhost';

  const ssoLoginUrl = process.env.NEXT_PUBLIC_SSO_LOGIN_URL || defaultSsoUrl;
  const perpusUrl = process.env.NEXT_PUBLIC_PERPUS_URL || defaultPerpusUrl;
  const redirectUrl = new URL(ssoLoginUrl, request.url);

  // Simpan URL aplikasi agar SSO mengarahkan kembali setelah login berhasil
  if (reason !== 'unauthorized_app') {
    redirectUrl.searchParams.set('redirect_uri', perpusUrl);
  }

  if (reason) {
    redirectUrl.searchParams.set('reason', reason);
  }
  return redirectUrl;
}

export function middleware(request) {
  const { pathname } = request.nextUrl;
  const publicOrigin = resolvePublicOrigin(
    request,
    process.env.NEXT_PUBLIC_PERPUS_URL || 'https://perpus.spenspra.com'
  );

  const authToken = request.cookies.get('access_token')?.value || request.cookies.get('perpusdig_auth_token')?.value;
  const authUser = request.cookies.get('perpusdig_auth_user')?.value;
  const isAuthenticated = Boolean(authToken || authUser);

  let userRole = '';
  let userPositions = [];
  if (authToken) {
    try {
      const parts = authToken.split('.');
      if (parts.length === 3) {
        const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
        const payload = JSON.parse(payloadJson);
        userRole = (payload.role || payload.role_name || payload.roleName || '').toUpperCase();
        userPositions = Array.isArray(payload.positions)
          ? payload.positions.map((p) => String(p).toUpperCase())
          : [];
      }
    } catch {}
  }

  const hasPustakawanPos =
    userPositions.includes('PUSTAKAWAN') || userPositions.includes('KEPALA_PERPUSTAKAAN');
  const isLibrarian =
    ['PUSTAKAWAN', 'ADMIN_PERPUS', 'ADMIN', 'SUPER_ADMIN'].includes(userRole) ||
    (hasPustakawanPos && userRole !== 'SISWA');

  // Rute publik perpustakaan (beranda katalog, bibliografi, bookmark, callback SSO, dan Layanan Mandiri/Kiosk)
  // dapat diakses umum tanpa harus login terlebih dahulu.
  const isPublicPath =
    pathname === '/' ||
    pathname === '/bibliografi' ||
    pathname.startsWith('/bibliografi/') ||
    pathname === '/karya-tulis' ||
    pathname.startsWith('/sso/callback') ||
    pathname === '/layanan-mandiri' ||
    pathname === '/kiosk';

  // Rute /login kini dialihkan langsung ke SSO terpusat
  if (pathname === '/login') {
    if (isAuthenticated) {
      const targetPath = isLibrarian ? '/pustakawan' : '/';
      return NextResponse.redirect(new URL(targetPath, publicOrigin));
    }
    return NextResponse.redirect(getSsoLoginUrl(request));
  }

  // Jika belum login dan mengakses area terproteksi (termasuk '/') -> alihkan langsung ke SSO login
  if (!isAuthenticated && !isPublicPath) {
    return NextResponse.redirect(getSsoLoginUrl(request, 'auth_required'));
  }

  // Jika sudah login di root ('/') dan role adalah pustakawan/admin -> alihkan ke dashboard pustakawan
  if (isAuthenticated && pathname === '/') {
    if (isLibrarian) {
      return NextResponse.redirect(new URL('/pustakawan', publicOrigin));
    }
  }

  // Lindungi halaman administrasi pustakawan agar siswa diarahkan ke beranda siswa
  const isLibrarianAdminPath =
    pathname.startsWith('/pustakawan') ||
    pathname.startsWith('/circulation') ||
    pathname.startsWith('/members') ||
    pathname.startsWith('/faces') ||
    pathname.startsWith('/books') ||
    pathname.startsWith('/visitors') ||
    pathname.startsWith('/loans');

  const isReadingInsights = pathname.startsWith('/reading-insights');

  // Siswa tidak boleh masuk ke panel admin pustakawan
  if (userRole === 'SISWA' && (isLibrarianAdminPath || isReadingInsights)) {
    return NextResponse.redirect(new URL('/', publicOrigin));
  }

  if (
    isReadingInsights &&
    !isLibrarian &&
    !['GURU', 'WALI_KELAS'].includes(userRole)
  ) {
    return NextResponse.redirect(new URL('/', publicOrigin));
  }

  // Guru tanpa jabatan Pustakawan hanya diizinkan mengakses /reading-insights
  if (
    userRole === 'GURU' &&
    !isLibrarian &&
    isLibrarianAdminPath &&
    !isReadingInsights
  ) {
    return NextResponse.redirect(new URL('/', publicOrigin));
  }

  // Enforce audience claim untuk halaman terlindungi
  if (authToken && !isPublicPath) {
    try {
      const parts = authToken.split('.');
      if (parts.length === 3) {
        const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
        const payload = JSON.parse(payloadJson);

        if (payload.aud && Array.isArray(payload.aud)) {
          if (!payload.aud.includes('perpus')) {
            const host = request.headers.get('host') || '';
            const isSpenspraCom = host.includes('spenspra.com');
            const isSpenspraSch = host.includes('spenspra.sch.id');

            const defaultSsoUrl = isSpenspraCom
              ? 'https://sso.spenspra.com/login'
              : isSpenspraSch
              ? 'https://sso.spenspra.sch.id/login'
              : 'http://sso.localhost/login';

            const ssoLoginUrl = process.env.NEXT_PUBLIC_SSO_LOGIN_URL || defaultSsoUrl;
            const redirectUrl = new URL(ssoLoginUrl, request.url);
            redirectUrl.searchParams.set('reason', 'unauthorized_app');
            return NextResponse.redirect(redirectUrl);
          }
        }
      }
    } catch (e) {
      // Abaikan parsing error, API backend akan memverifikasi tanda tangan kriptografis
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - sso/callback
     * - favicon.ico, sitemap.xml, robots.txt (metadata files)
     * - static assets (.svg, .png, .jpg, .jpeg, .gif, .webp, .ico)
     */
    '/((?!api|_next/static|_next/image|sso/callback|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
