import fs from 'node:fs';
import path from 'node:path';
import jwt from 'jsonwebtoken';

let cachedRsaPublicKey = null;

function loadLocalPublicKey() {
  const candidates = [
    process.env.JWT_PUBLIC_KEY_PATH,
    '/keys/jwt_public.pem',
    path.join(process.cwd(), '..', '..', 'shared', 'keys', 'jwt_public.pem'),
    path.join(process.cwd(), 'shared', 'keys', 'jwt_public.pem'),
  ].filter(Boolean);

  for (const p of candidates) {
    try {
      const content = fs.readFileSync(p, 'utf8');
      if (content && content.includes('PUBLIC KEY')) {
        return content;
      }
    } catch (_) {}
  }
  return null;
}

async function getRsaPublicKey(forceRefresh = false) {
  if (cachedRsaPublicKey && !forceRefresh) {
    return cachedRsaPublicKey;
  }

  const localKey = loadLocalPublicKey();
  if (localKey && !forceRefresh) {
    cachedRsaPublicKey = localKey;
    return localKey;
  }

  const ssoInternal = (
    process.env.SSO_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://sso-api:8080/api'
  ).replace(/\/+$/, '');
  const keyUrl = ssoInternal.endsWith('/api')
    ? `${ssoInternal}/auth/public-key`
    : `${ssoInternal}/api/auth/public-key`;

  try {
    const res = await fetch(keyUrl, {
      method: 'GET',
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      const json = await res.json().catch(() => ({}));
      const pem = json?.data?.public_key;
      if (pem && pem.includes('PUBLIC KEY')) {
        cachedRsaPublicKey = pem;
        return pem;
      }
    }
  } catch (_) {}

  return cachedRsaPublicKey;
}

function extractTokenFromRequest(req) {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const t = authHeader.slice(7).trim();
    if (t) return t;
  }
  const cookieHeader = req.headers.get('cookie') || '';
  if (cookieHeader) {
    for (const part of cookieHeader.split(';')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const name = part.slice(0, idx).trim();
      if (name === 'perpusdig_auth_token' || name === 'access_token') {
        const val = decodeURIComponent(part.slice(idx + 1).trim());
        if (val) return val;
      }
    }
  }
  return '';
}

export async function verifyServerApiAuth(req, allowedRoles = []) {
  const token = extractTokenFromRequest(req);
  if (!token) {
    return { ok: false, status: 401, error: 'Unauthorized: token otentikasi diperlukan.' };
  }

  const decodedComplete = jwt.decode(token, { complete: true });
  const alg = decodedComplete?.header?.alg || '';
  let claims = null;

  if (alg === 'RS256') {
    let pubKey = await getRsaPublicKey(false);
    if (pubKey) {
      try {
        claims = jwt.verify(token, pubKey, { algorithms: ['RS256'] });
      } catch (_) {
        pubKey = await getRsaPublicKey(true);
        if (pubKey) {
          try {
            claims = jwt.verify(token, pubKey, { algorithms: ['RS256'] });
          } catch (_) {}
        }
      }
    }
  } else if (alg === 'HS256') {
    const secret = String(process.env.JWT_SECRET || '').trim();
    if (secret) {
      try {
        claims = jwt.verify(token, secret, { algorithms: ['HS256'] });
      } catch (_) {}
    }
  }

  if (!claims) {
    return { ok: false, status: 401, error: 'Unauthorized: token tidak valid atau sudah kedaluwarsa.' };
  }

  const role = String(claims.role_name || '').trim().toUpperCase();
  if (Array.isArray(allowedRoles) && allowedRoles.length > 0) {
    const allowedSet = new Set(allowedRoles.map((r) => String(r).trim().toUpperCase()));
    if (!role || !allowedSet.has(role)) {
      return { ok: false, status: 403, error: 'Forbidden: peran akun tidak memiliki izin untuk aksi ini.' };
    }
  }

  return { ok: true, claims, role };
}
