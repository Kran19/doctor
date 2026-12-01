import { Router, Response } from 'express';
import { AuthService, verifyJwt } from '../services/authService';
import { AuditService } from '../services/auditService';
import { AuthenticatedRequest } from '../middleware/auth';
import { requireFields } from '../middleware/validate';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

router.post(
  '/login',
  requireFields(['email', 'password']),
  asyncHandler(async (req, res: Response) => {
    const { email, password } = req.body;
    const result = await AuthService.authenticate(email, password);
    if (!result) {
      await AuditService.log({
        action: 'AUTH_LOGIN_FAILED',
        resource: 'auth',
        details: { email: String(email).toLowerCase() },
        ipAddress: req.ip,
      }).catch(() => {});
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password',
      });
    }
    await AuditService.log({
      userId: result.user.id,
      userName: result.user.name,
      action: 'AUTH_LOGIN_SUCCESS',
      resource: 'auth',
      resourceId: result.user.id,
      details: { role: result.user.role },
      ipAddress: req.ip,
    }).catch(() => {});
    res.json({
      success: true,
      token: result.token,
      user: result.user,
    });
  })
);

router.get('/me', (req: AuthenticatedRequest, res: Response) => {
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const payload = req.user || (bearerToken ? verifyJwt(bearerToken) : null);

  if (!payload) {
    return res.status(401).json({ success: false, error: 'Not authenticated' });
  }
  res.json({
    success: true,
    user: {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      role: payload.role,
    },
  });
});

router.post('/logout', (_req, res: Response) => {
  res.json({ success: true, message: 'Signed out successfully' });
});

export default router;
