import { Router, Request, Response } from 'express';
import { AuditService } from '../services/auditService';
import { asyncHandler } from '../middleware/errorHandler';
import { requireRoles } from '../middleware/auth';

const router = Router();

router.get('/', requireRoles('ADMIN'), asyncHandler(async (req: Request, res: Response) => {
  const limit = Number(req.query.limit) || 100;
  const logs = await AuditService.getRecent(limit);
  res.json({ success: true, count: logs.length, data: logs });
}));

export default router;
