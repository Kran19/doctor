import { Router, Request, Response } from 'express';
import { VitalsService } from '../services/vitalsService';
import { requireFields } from '../middleware/validate';
import { asyncHandler } from '../middleware/errorHandler';
import { broadcastEvent } from '../realtime/wsHub';

const router = Router();

router.post('/', requireFields(['patient_id']), asyncHandler(async (req: Request, res: Response) => {
  const record = await VitalsService.record(req.body);
  broadcastEvent('VITALS_RECORDED', {
    patientId: req.body.patient_id,
    caseId: req.body.case_id,
  });
  res.status(201).json({ success: true, message: 'Vitals recorded successfully', data: record });
}));

router.get('/patient/:patientId', asyncHandler(async (req: Request, res: Response) => {
  const records = await VitalsService.getByPatientId(req.params.patientId);
  res.json({ success: true, count: records.length, data: records });
}));

router.get('/case/:caseId', asyncHandler(async (req: Request, res: Response) => {
  const record = await VitalsService.getByCaseId(req.params.caseId);
  res.json({ success: true, data: record || null });
}));

export default router;
