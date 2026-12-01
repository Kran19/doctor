import { Router, Request, Response } from 'express';
import { TreatmentProtocolService } from '../services/treatmentProtocolService';
import { asyncHandler } from '../middleware/errorHandler';
import { requireRoles } from '../middleware/auth';

const router = Router();

router.get('/:caseId', asyncHandler(async (req: Request, res: Response) => {
  const record = await TreatmentProtocolService.getByCaseId(req.params.caseId);
  if (!record) {
    return res.status(404).json({ success: false, error: 'Treatment protocol not found for this case' });
  }
  res.json({
    success: true,
    caseId: record.caseId,
    protocol: record.protocol,
    sessions: record.sessions,
    updatedAt: record.updatedAt,
  });
}));

router.post(
  '/:caseId',
  requireRoles('DOCTOR', 'NURSING'),
  asyncHandler(async (req: Request, res: Response) => {
    const saved = await TreatmentProtocolService.upsert(req.params.caseId, req.body || {});
    res.json({
      success: true,
      caseId: saved.caseId,
      protocol: saved.protocol,
      sessions: saved.sessions,
      updatedAt: saved.updatedAt,
    });
  })
);

export default router;
