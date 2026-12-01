import { Router, Request, Response } from 'express';
import { FollowupService } from '../services/followupService';
import { asyncHandler } from '../middleware/errorHandler';
import { requireFields } from '../middleware/validate';
import { requireRoles } from '../middleware/auth';

const router = Router();

router.get('/', asyncHandler(async (req: Request, res: Response) => {
  const status = req.query.status as string;
  const tasks = await FollowupService.getAll(status);
  res.json({ success: true, count: tasks.length, data: tasks });
}));

router.post(
  '/',
  requireRoles('DOCTOR', 'NURSING', 'RECEPTION'),
  requireFields(['patient_id']),
  asyncHandler(async (req: Request, res: Response) => {
    const task = await FollowupService.create(req.body);
    res.status(201).json({ success: true, message: 'Follow-up recall task created', data: task });
  })
);

router.post(
  '/:taskId/call-log',
  requireRoles('DOCTOR', 'NURSING', 'RECEPTION'),
  asyncHandler(async (req: Request, res: Response) => {
    const log = await FollowupService.logCall(req.params.taskId, req.body);
    res.status(201).json({ success: true, message: 'Follow-up call logged', data: log });
  })
);

export default router;
