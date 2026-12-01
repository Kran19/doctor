import { Router, Request, Response } from 'express';
import { QueueService } from '../services/queueService';

const router = Router();

router.get('/', async (req: Request, res: Response) => {
  try {
    const doctorId = req.query.doctorId as string;
    const status = req.query.status as string;
    const queue = await QueueService.getQueue(doctorId, status);
    res.json({ success: true, count: queue.length, data: queue });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/checkin', async (req: Request, res: Response) => {
  try {
    const item = await QueueService.checkIn(req.body);
    res.status(201).json({ success: true, message: 'Patient checked into queue', data: item });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.patch('/:id/status', async (req: Request, res: Response) => {
  try {
    const { status, ...extra } = req.body;
    if (!status) return res.status(400).json({ success: false, error: 'Status is required' });
    const updated = await QueueService.updateStatus(req.params.id, status, extra);
    if (!updated) return res.status(404).json({ success: false, error: 'Queue entry not found' });
    res.json({ success: true, message: `Queue status updated to ${status}`, data: updated });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
