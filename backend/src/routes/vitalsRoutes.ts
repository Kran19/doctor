import { Router, Request, Response } from 'express';
import { VitalsService } from '../services/vitalsService';
import { requireFields } from '../middleware/validate';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

router.post('/', requireFields(['patient_id']), asyncHandler(async (req: Request, res: Response) => {
  const record = await VitalsService.record(req.body);
  res.status(201).json({ success: true, message: 'Vitals recorded successfully', data: record });
}));

router.get('/patient/:patientId', asyncHandler(async (req: Request, res: Response) => {
  const records = await VitalsService.getByPatientId(req.params.patientId);
  res.json({ success: true, count: records.length, data: records });
}));

router.get('/case/:caseId', asyncHandler(async (req: Request, res: Response) => {
  const record = await VitalsService.getByCaseId(req.params.caseId);
  if (!record) return res.status(404).json({ success: false, error: 'Vitals not found for this case' });
  res.json({ success: true, data: record });
}));

export default router;
