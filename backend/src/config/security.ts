import crypto from 'node:crypto';
import { config, UserRole } from '../config';

export interface AuthPayload {
  sub: string;
  email: string;
  role: UserRole;
  name: string;
  tenantId: string;
  teamId: string | null;
  type: 'access' | 'refresh';
  jti: string;
  iat: number;
  exp: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  let str = input.replace(/-/g, '+').replace(/_/g, '/');
  while (str.length % 4) str += '=';
  return Buffer.from(str, 'base64').toString('utf8');
}

export function signJwt(
  payload: Omit<AuthPayload, 'iat' | 'exp' | 'jti'>,
  type: 'access' | 'refresh'
): { token: string; jti: string; exp: number } {
  const now = Math.floor(Date.now() / 1000);
  const ttl = type === 'access' ? config.accessTokenTtlSec : config.refreshTokenTtlSec;
  const jti = crypto.randomUUID();
  const exp = now + ttl;
  const full: AuthPayload = { ...payload, type, jti, iat: now, exp };
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(JSON.stringify(full));
  const secret = type === 'access' ? config.jwtAccessSecret : config.jwtRefreshSecret;
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return { token: `${header}.${body}.${sig}`, jti, exp };
}

export function verifyJwt(token: string, type: 'access' | 'refresh'): AuthPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const secret = type === 'access' ? config.jwtAccessSecret : config.jwtRefreshSecret;
    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${header}.${body}`)
      .digest('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(base64UrlDecode(body)) as AuthPayload;
    if (payload.type !== type) return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function sha256(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex');
}

export function verifyWebhookSignature(rawBody: string, signatureHeader: string | undefined): boolean {
  if (!signatureHeader) return false;
  const expected = crypto
    .createHmac('sha256', config.webhookSecret)
    .update(rawBody)
    .digest('hex');
  const provided = signatureHeader.replace(/^sha256=/, '').trim();
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function logStructured(level: 'info' | 'warn' | 'error', event: string, meta: Record<string, unknown> = {}) {
  const safe = { ...meta };
  for (const k of ['password', 'passwordHash', 'token', 'refreshToken', 'apiKey', 'secret']) {
    if (k in safe) safe[k] = '[REDACTED]';
  }
  console.log(JSON.stringify({ ts: new Date().toISOString(), level, service: 'clientsphere-api', event, ...safe }));
}
