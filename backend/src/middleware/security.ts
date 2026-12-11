import { Request, Response, NextFunction } from 'express';
import { CorsOptions } from 'cors';

/**
 * Sets baseline HTTP security headers (Helmet-equivalent without external runtime deps).
 */
export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.removeHeader('X-Powered-By');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  next();
}

/**
 * Builds CORS options using FRONTEND_URL allowlist (comma-separated) + local dev defaults.
 */
export function buildCorsOptions(): CorsOptions {
  const configured = (process.env.FRONTEND_URL || '')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);

  const allowedOrigins = new Set<string>([
    ...configured,
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);

  return {
    origin: (origin, callback) => {
      // Allow same-origin, curl/server-to-server, and explicitly allowlisted origins
      if (!origin || allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} is not allowed by CORS policy`));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-API-Key'],
    credentials: true,
  };
}

/**
 * Lightweight in-memory fixed-window rate limiter for API protection.
 */
export function createRateLimiter(options: { windowMs?: number; max?: number; maxKeys?: number } = {}) {
  const windowMs = options.windowMs ?? 60_000;
  const max = options.max ?? 300;
  const maxKeys = options.maxKeys ?? 5000;
  const buckets = new Map<string, { count: number; resetAt: number }>();

  // Periodically prune expired IP buckets to prevent unbounded memory growth
  const pruneInterval = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of buckets.entries()) {
      if (now > v.resetAt) buckets.delete(k);
    }
  }, windowMs);
  pruneInterval.unref?.();

  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'OPTIONS' || req.path === '/api/health') return next();
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const entry = buckets.get(key);

    if (!entry || now > entry.resetAt) {
      if (buckets.size >= maxKeys) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey) buckets.delete(oldestKey);
      }
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    entry.count += 1;
    if (entry.count > max) {
      const retryAfterSec = Math.ceil((entry.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        success: false,
        error: 'Too many requests. Please slow down and try again shortly.',
      });
    }

    return next();
  };
}
