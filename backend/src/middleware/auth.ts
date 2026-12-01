import { Request, Response, NextFunction } from 'express';

/**
 * Enforces API token authentication when API_AUTH_SECRET is configured in the environment.
 * Allows local development without friction when API_AUTH_SECRET is unset.
 */
export function apiAuthMiddleware(req: Request, res: Response, next: NextFunction) {
  const secret = process.env.API_AUTH_SECRET;
  if (!secret) {
    return next();
  }

  if (req.path === '/health' || req.method === 'OPTIONS') {
    return next();
  }

  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const apiKey = (req.headers['x-api-key'] as string | undefined)?.trim() || '';

  if (bearerToken === secret || apiKey === secret) {
    return next();
  }

  return res.status(401).json({
    success: false,
    error: 'Unauthorized: valid Bearer token or X-API-Key is required.',
  });
}
