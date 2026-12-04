import type { Request, Response, NextFunction } from 'express';
import { getApps, getApp, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });

const adminAuth = getAuth(adminApp);

export interface AuthenticatedRequest extends Request {
  user?: DecodedIdToken;
}

/**
 * Verifies a Firebase ID token sent via Authorization: Bearer <token>.
 * Uses verifyIdToken(token) without IAM revocation lookup so it works reliably on all project tiers.
 */
export async function requireFirebaseAuth(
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
  if (!token) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    next();
  } catch (err) {
    console.error('[AuthMiddleware] Token verification failed:', err instanceof Error ? err.message : err);
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

const SUPER_ADMIN_EMAILS = new Set(['sadc@gadsasystems.co.ke', 'gadmoz@gmail.com']);

export function isBootstrapAdminEmail(email?: string, verified?: boolean): boolean {
  return Boolean(verified && email && SUPER_ADMIN_EMAILS.has(email.toLowerCase()));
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
