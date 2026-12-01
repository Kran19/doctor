import { Request, Response, NextFunction } from 'express';

/**
 * Validates that required non-empty fields are present in req.body.
 */
export function requireFields(fields: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const missing = fields.filter(field => {
      const val = body[field];
      return val === undefined || val === null || (typeof val === 'string' && val.trim() === '');
    });

    if (missing.length > 0) {
      return res.status(400).json({
        success: false,
        error: `Missing required field(s): ${missing.join(', ')}`,
      });
    }
    return next();
  };
}

/**
 * Validates that a field in req.body (when present) belongs to an allowed enum set.
 */
export function requireEnum(field: string, allowed: readonly string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const val = req.body?.[field];
    if (val !== undefined && !allowed.includes(String(val))) {
      return res.status(400).json({
        success: false,
        error: `Invalid value for '${field}'. Expected one of: ${allowed.join(', ')}`,
      });
    }
    return next();
  };
}
