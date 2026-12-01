import { Router, Request, Response } from 'express';
import { QueueService } from '../services/queueService';
import { requireFields, requireEnum } from '../middleware/validate';
import { asyncHandler } from '../middleware/errorHandler';

const VALID_QUEUE_STATUSES = [
  'WAITING',
  'CALLING',
  'IN_SESSION',
  'ON_HOLD',
  'BILLING_PENDING',
  'COMPLETED',
  'CANCELLED',
  'SKIPPED',
  'NO_SHOW',
] as const;

const router = Router();

router.get('/', asyncHandler(async (req: Request, res: Response) => {
  const doctorId = req.query.doctorId as string;
  const status = req.query.status as string;
  const queue = await QueueService.getQueue(doctorId, status);
  res.json({ success: true, count: queue.length, data: queue });
}));

router.post('/checkin', requireFields(['patient_id']), asyncHandler(async (req: Request, res: Response) => {
  const item = await QueueService.checkIn(req.body);
  res.status(201).json({ success: true, message: 'Patient checked into queue', data: item });
}));

router.patch(
  '/:id/status',
  requireFields(['status']),
  requireEnum('status', VALID_QUEUE_STATUSES),
  asyncHandler(async (req: Request, res: Response) => {
    const { status, ...extra } = req.body;
    const updated = await QueueService.updateStatus(req.params.id, status, extra);
    if (!updated) return res.status(404).json({ success: false, error: 'Queue entry not found' });
    res.json({ success: true, message: `Queue status updated to ${status}`, data: updated });
  })
);

export default router;
