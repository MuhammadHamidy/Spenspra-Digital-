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

export function middleware(request) {
  const { pathname } = request.nextUrl;
  // Portal aplikasi dan halaman layanan publik harus dapat dilihat sebelum autentikasi.
  if (
    pathname === '/' ||
    pathname === '/login' ||
    pathname === '/perangkat' ||
    pathname.startsWith('/perangkat/')
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get('perpusdig_auth_token')?.value;
  if (!token) {
    const publicOrigin = resolvePublicOrigin(request, process.env.NEXT_PUBLIC_SSO_URL || '');
    return NextResponse.redirect(new URL('/login', publicOrigin));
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
     * - favicon.ico, sitemap.xml, robots.txt (metadata files)
     * - static assets (.svg, .png, .jpg, .jpeg, .gif, .webp, .ico)
     */
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
