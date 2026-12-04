import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import {
  dbFindUserByUid,
  stripPasswordHash,
  SUPERADMIN_EMAIL,
} from './talksasaDb.ts';
import type { UserProfile } from '../src/types/eduquizz.ts';

export interface AuthenticatedRequest extends Request {
  user?: UserProfile;
}

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const SESSION_SECRET: Buffer = process.env.EDUQUIZ_SESSION_SECRET
  ? crypto.createHash('sha256').update(process.env.EDUQUIZ_SESSION_SECRET).digest()
  : crypto.randomBytes(32);

interface SessionPayload {
  uid: string;
  role: UserProfile['role'];
  iat: number;
  exp: number;
}

/**
 * Hashes a user password with crypto.scryptSync and a per-user 16-byte random salt.
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

/**
 * Verifies a plaintext password against a stored scrypt$<salt>$<hash> string in constant time.
 */
export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/**
 * Returns true if the hosting environment explicitly provides SUPERADMIN_PASSWORD.
 */
export function hasSuperAdminEnvPassword(): boolean {
  return Boolean(process.env.SUPERADMIN_PASSWORD && process.env.SUPERADMIN_PASSWORD.length > 0);
}

/**
 * Constant-time comparison against process.env.SUPERADMIN_PASSWORD (when configured).
 */
export function verifySuperAdminEnvPassword(candidate: string): boolean {
  const configured = process.env.SUPERADMIN_PASSWORD;
  if (!configured || !candidate) return false;
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(configured).digest();
  return crypto.timingSafeEqual(a, b);
}

export function isSuperAdminEmail(email?: string): boolean {
  return Boolean(email && email.trim().toLowerCase() === SUPERADMIN_EMAIL);
}

/**
 * Creates an HMAC-SHA256 signed Bearer session token.
 */
export function signSessionToken(uid: string, role: UserProfile['role']): string {
  const now = Date.now();
  const payload: SessionPayload = {
    uid,
    role,
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

/**
 * Verifies an HMAC-SHA256 Bearer session token and returns its payload or null.
 */
export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Extracts and verifies the Authorization: Bearer <token> header and loads the live user profile
 * from the TalkSasa database so role updates and suspensions take effect immediately.
 */
export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Your session is invalid or expired. Please sign in again.' });
    return;
  }

  try {
    const stored = await dbFindUserByUid(payload.uid);
    if (!stored) {
      res.status(401).json({ error: 'User account not found. Please sign in again.' });
      return;
    }
    if (stored.status === 'suspended') {
      res.status(403).json({ error: 'Your EduQuiz account is currently suspended.' });
      return;
    }
    req.user = stripPasswordHash(stored);
    next();
  } catch (err) {
    console.error('[AuthMiddleware] TalkSasa user lookup failed:', err instanceof Error ? err.message : err);
    res.status(500).json({ error: 'Authentication service temporarily unavailable.' });
  }
}

/**
 * Optionally resolves an authenticated user without failing unauthenticated requests.
 */
export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    next();
    return;
  }
  try {
    const stored = await dbFindUserByUid(payload.uid);
    if (stored && stored.status === 'active') {
      req.user = stripPasswordHash(stored);
    }
  } catch {
    // Ignore optional auth lookup error
  }
  next();
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Super Administrator permission required.' });
    return;
  }
  next();
}

export function requireReviewerOrAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.user.role !== 'admin' && req.user.role !== 'reviewer') {
    res.status(403).json({ error: 'Reviewer or Administrator permission required.' });
    return;
  }
  next();
}

/**
 * Simple sliding-window in-memory rate limiter to protect API endpoints against abuse.
 */
export function createRateLimiter(options: { windowMs: number; maxRequests: number; keyPrefix: string }) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (entry.resetAt <= now) {
        hits.delete(key);
      }
    }
  }, Math.max(options.windowMs, 30_000)).unref();

  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const subject = req.user?.uid || req.ip || 'unknown';
    const key = `${options.keyPrefix}:${subject}`;
    const now = Date.now();
    const existing = hits.get(key);

    if (!existing || existing.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (existing.count >= options.maxRequests) {
      const retryAfterSec = Math.ceil((existing.resetAt - now) / 1000);
      res.status(429).json({
        error: `Too many requests. Please wait ${retryAfterSec} seconds before retrying.`,
      });
      return;
    }

    existing.count += 1;
    next();
  };
}
