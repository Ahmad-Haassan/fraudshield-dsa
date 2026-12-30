import crypto from 'node:crypto';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, keyBuf.length);
    return keyBuf.length === derived.length && crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(code: string, salt?: string): { hash: string; salt: string } {
  const useSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.createHmac('sha256', useSalt).update(code).digest('hex');
  return { hash, salt: useSalt };
}

export function verifyOtpHash(code: string, salt: string, expectedHash: string): boolean {
  const { hash } = hashOtp(code, salt);
  try {
    const a = Buffer.from(hash, 'hex');
    const b = Buffer.from(expectedHash, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function computeAuditHash(entry: {
  prevHash: string;
  id: string;
  mode: string;
  user: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
}): string {
  const payload = [
    entry.prevHash,
    entry.id,
    entry.mode,
    entry.user,
    entry.action,
    entry.entityType,
    entry.entityId,
    entry.createdAt,
  ].join('|');
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export const GENESIS_HASH = '0'.repeat(64);
