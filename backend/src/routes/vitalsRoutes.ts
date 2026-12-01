import { Router, Request, Response } from 'express';
import { VitalsService } from '../services/vitalsService';

const router = Router();

router.post('/', async (req: Request, res: Response) => {
  try {
    const record = await VitalsService.record(req.body);
    res.status(201).json({ success: true, message: 'Vitals recorded successfully', data: record });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/patient/:patientId', async (req: Request, res: Response) => {
  try {
    const records = await VitalsService.getByPatientId(req.params.patientId);
    res.json({ success: true, count: records.length, data: records });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/case/:caseId', async (req: Request, res: Response) => {
  try {
    const record = await VitalsService.getByCaseId(req.params.caseId);
    if (!record) return res.status(404).json({ success: false, error: 'Vitals not found for this case' });
    res.json({ success: true, data: record });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
