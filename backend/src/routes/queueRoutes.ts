import { Router, Request, Response } from 'express';
import { QueueService } from '../services/queueService';
import { requireFields, requireEnum } from '../middleware/validate';
import { asyncHandler } from '../middleware/errorHandler';
import { broadcastEvent } from '../realtime/wsHub';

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
  broadcastEvent('QUEUE_CHECKIN', {
    id: item.id,
    caseId: item.case_id,
    patientId: item.patient_id,
    token: item.token_number,
    doctorId: item.doctor_id,
    doctorName: item.doctor_name,
    status: item.status,
  });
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
    broadcastEvent('QUEUE_UPDATED', {
      id: updated.id,
      caseId: updated.case_id,
      patientId: updated.patient_id,
      token: updated.token_number,
      doctorId: updated.doctor_id,
      doctorName: updated.doctor_name,
      doctorCabin: updated.doctor_cabin,
      status: updated.status,
    });
    res.json({ success: true, message: `Queue status updated to ${status}`, data: updated });
  })
);

export default router;
