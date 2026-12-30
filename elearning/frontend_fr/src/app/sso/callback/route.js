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

function resolveSsoLoginUrl(request) {
  const host = request.headers.get('host') || '';
  if (host.includes('spenspra.com')) return 'https://sso.spenspra.com/login';
  if (host.includes('spenspra.sch.id')) return 'https://sso.spenspra.sch.id/login';
  return process.env.NEXT_PUBLIC_SSO_LOGIN_URL || 'http://sso.localhost/login';
}

function getParentDomain(hostname) {
  if (!hostname || hostname.includes('localhost') || /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) {
    return undefined;
  }
  const parts = hostname.split('.');
  if (parts.length >= 3) {
    const secondLast = parts[parts.length - 2].toLowerCase();
    const multiPartTlds = ['sch', 'co', 'ac', 'go', 'or', 'my', 'biz', 'web', 'mil', 'net', 'edu', 'gov', 'org', 'com'];
    if (multiPartTlds.includes(secondLast)) {
      return '.' + parts.slice(-3).join('.');
    }
  }
  if (parts.length >= 2) {
    return '.' + parts.slice(-2).join('.');
  }
  return undefined;
}

export async function GET(request) {
  const params = request.nextUrl.searchParams;
  const accessToken = params.get('access_token');
  const institutionId = params.get('institution_id') || 'smpn1prambon';
  const encodedUser = params.get('user');
  const rawRedirect = params.get('redirect') || '/';
  const redirectPath = rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : '/';
  const publicOrigin = resolvePublicOrigin(
    request,
    process.env.NEXT_PUBLIC_ELEARNING_URL || 'https://belajar.spenspra.com'
  );

  if (!accessToken) {
    const existingToken =
      request.cookies.get('perpusdig_auth_token')?.value ||
      request.cookies.get('spenspra_elearning_token')?.value;
    if (existingToken) {
      return NextResponse.redirect(new URL(redirectPath, publicOrigin));
    }
    return NextResponse.redirect(new URL(resolveSsoLoginUrl(request)));
  }

  const host = (request.headers.get('host') || '').split(':')[0];
  const isSecure =
    request.nextUrl.protocol === 'https:' ||
    request.headers.get('x-forwarded-proto') === 'https';
  const domain = getParentDomain(host);
  const baseCookieOpts = {
    path: '/',
    sameSite: 'lax',
    httpOnly: false,
    secure: isSecure,
    ...(domain ? { domain } : {}),
  };

  const response = NextResponse.redirect(new URL(redirectPath, publicOrigin));
  response.cookies.set('perpusdig_auth_token', accessToken, baseCookieOpts);
  response.cookies.set('spenspra_elearning_token', accessToken, baseCookieOpts);
  response.cookies.set('rapor_institution_id', institutionId, baseCookieOpts);

  if (encodedUser && encodedUser.length <= 3500) {
    response.cookies.set('spenspra_sso_user_b64', encodedUser, {
      ...baseCookieOpts,
      maxAge: 60,
    });
  }

  return response;
}
