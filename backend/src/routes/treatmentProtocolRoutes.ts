import { Router, Request, Response } from 'express';
import { TreatmentProtocolService } from '../services/treatmentProtocolService';
import { asyncHandler } from '../middleware/errorHandler';
import { requireRoles } from '../middleware/auth';

const router = Router();

router.get('/', asyncHandler(async (_req: Request, res: Response) => {
  const records = await TreatmentProtocolService.getAll();
  res.json({
    success: true,
    count: records.length,
    data: records,
  });
}));

router.get('/patient/:patientId', asyncHandler(async (req: Request, res: Response) => {
  const records = await TreatmentProtocolService.getByPatientId(req.params.patientId);
  res.json({
    success: true,
    patientId: req.params.patientId,
    count: records.length,
    data: records,
  });
}));

router.get('/:caseId', asyncHandler(async (req: Request, res: Response) => {
  const record = await TreatmentProtocolService.getByCaseId(req.params.caseId);
  if (!record) {
    return res.status(404).json({ success: false, error: 'Treatment protocol not found for this case' });
  }
  res.json({
    success: true,
    caseId: record.caseId,
    patientId: record.patientId,
    protocol: record.protocol,
    sessions: record.sessions,
    updatedAt: record.updatedAt,
  });
}));

router.post(
  '/:caseId',
  requireRoles('DOCTOR', 'NURSING', 'RECEPTION'),
  asyncHandler(async (req: Request, res: Response) => {
    const saved = await TreatmentProtocolService.upsert(req.params.caseId, req.body || {});
    res.json({
      success: true,
      caseId: saved.caseId,
      patientId: saved.patientId,
      protocol: saved.protocol,
      sessions: saved.sessions,
      updatedAt: saved.updatedAt,
    });
  })
);

export default router;
