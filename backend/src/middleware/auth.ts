import { Request, Response, NextFunction } from 'express';
import { verifyJwt, type JwtPayload, type ClinicRole } from '../services/authService';

export interface AuthenticatedRequest extends Request {
  user?: JwtPayload;
}

function isAuthEnforced(): boolean {
  if (process.env.ENFORCE_AUTH === 'false') return false;
  if (process.env.ENFORCE_AUTH === 'true') return true;
  if (process.env.NODE_ENV === 'production') return true;
  return Boolean(process.env.API_AUTH_SECRET);
}

/**
 * Parses Bearer JWT when present (attaching req.user) and enforces authentication
 * in production or whenever ENFORCE_AUTH=true / API_AUTH_SECRET is configured.
 */
export function apiAuthMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (
    req.path === '/health' ||
    req.path.startsWith('/auth/') ||
    (req.path === '/queue' && req.method === 'GET') ||
    req.method === 'OPTIONS'
  ) {
    return next();
  }

  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const apiKey = (req.headers['x-api-key'] as string | undefined)?.trim() || '';
  const staticSecret = process.env.API_AUTH_SECRET;
  const enforceAuth = isAuthEnforced();

  if (bearerToken) {
    const decoded = verifyJwt(bearerToken);
    if (decoded) {
      req.user = decoded;
      return next();
    }
    if (staticSecret && bearerToken === staticSecret) {
      return next();
    }
    return res.status(401).json({
      success: false,
      error: 'Unauthorized: invalid or expired Bearer token.',
    });
  }

  if (staticSecret && apiKey === staticSecret) {
    return next();
  }

  if (enforceAuth) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized: valid Bearer JWT or X-API-Key is required.',
    });
  }

  return next();
}

/**
 * Role-Based Access Control (RBAC) guard.
 * Enforces allowed roles whenever a user token is present or ENFORCE_AUTH=true.
 */
export function requireRoles(...allowedRoles: ClinicRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      if (isAuthEnforced()) {
        return res.status(401).json({ success: false, error: 'Authentication required.' });
      }
      return next();
    }

    if (req.user.role === 'ADMIN' || allowedRoles.includes(req.user.role)) {
      return next();
    }

    return res.status(403).json({
      success: false,
      error: `Forbidden: role '${req.user.role}' is not authorized for this operation.`,
    });
  };
}
