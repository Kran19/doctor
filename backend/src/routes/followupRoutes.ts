import { Router, Request, Response } from 'express';
import { FollowupService } from '../services/followupService';

const router = Router();

router.get('/', async (req: Request, res: Response) => {
  try {
    const status = req.query.status as string;
    const tasks = await FollowupService.getAll(status);
    res.json({ success: true, count: tasks.length, data: tasks });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const task = await FollowupService.create(req.body);
    res.status(201).json({ success: true, message: 'Follow-up recall task created', data: task });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/:taskId/call-log', async (req: Request, res: Response) => {
  try {
    const log = await FollowupService.logCall(req.params.taskId, req.body);
    res.status(201).json({ success: true, message: 'Follow-up call logged', data: log });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
