import { createHmac, timingSafeEqual } from 'node:crypto';

import { env } from './env.ts';

const TOKEN_PREFIX = 'drv';
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function getSigningSecret(): string {
  if (env.AUTH_SECRET) {
    return env.AUTH_SECRET;
  }
  return createHmac('sha256', 'safarsathi-derived-secret')
    .update(env.DATABASE_URL)
    .digest('hex');
}

function signPayload(payload: string): string {
  return createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
}

export function createDriverToken(driverId: string): string {
  const expiresAt = Date.now() + TOKEN_TTL_MS;
  const payload = `${TOKEN_PREFIX}.${driverId}.${expiresAt}`;
  const signature = signPayload(payload);
  return `${payload}.${signature}`;
}

export function verifyRawDriverToken(token?: string | null): string | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 4 || parts[0] !== TOKEN_PREFIX) {
    return null;
  }

  const [, driverId, expRaw, providedSig] = parts;
  if (!driverId || !expRaw || !providedSig) return null;

  const expiresAt = Number(expRaw);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    return null;
  }

  const expectedSig = signPayload(`${TOKEN_PREFIX}.${driverId}.${expRaw}`);
  const providedBuf = Buffer.from(providedSig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    providedBuf.length !== expectedBuf.length ||
    !timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  return driverId;
}

export function verifyDriverBearerToken(authHeader?: string): string | null {
  if (!authHeader?.startsWith('Bearer ')) return null;
  const rawToken = authHeader.slice('Bearer '.length).trim();
  return verifyRawDriverToken(rawToken);
}
