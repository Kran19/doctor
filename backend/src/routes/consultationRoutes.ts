import { Router, Request, Response } from 'express';
import { ConsultationService } from '../services/consultationService';
import { asyncHandler } from '../middleware/errorHandler';
import { requireRoles } from '../middleware/auth';

const router = Router();

// Get all visits / consultation history for a specific patient
router.get('/patient/:patientId', asyncHandler(async (req: Request, res: Response) => {
  const visits = await ConsultationService.getByPatientId(req.params.patientId);
  const completedCount = visits.filter((v: any) => v.status === 'COMPLETED' || v.status === 'LOCKED').length;
  res.json({
    success: true,
    count: visits.length,
    completedCount,
    data: visits,
  });
}));

router.get('/:caseId', asyncHandler(async (req: Request, res: Response) => {
  const consultation = await ConsultationService.getByCaseId(req.params.caseId);
  if (!consultation) {
    return res.status(404).json({ success: false, error: 'Consultation session not found' });
  }
  res.json({ success: true, data: consultation });
}));

router.post(
  '/:caseId/save-draft',
  requireRoles('DOCTOR', 'RECEPTION', 'NURSING'),
  asyncHandler(async (req: Request, res: Response) => {
    const saved = await ConsultationService.saveDraft(req.params.caseId, req.body);
    res.json({ success: true, message: 'Consultation draft saved', data: saved });
  })
);

router.post(
  '/:caseId/complete',
  requireRoles('DOCTOR'),
  asyncHandler(async (req: Request, res: Response) => {
    const result = await ConsultationService.completeEncounter(req.params.caseId, req.body);
    res.json({ success: true, message: 'Consultation finalized & completed', data: result });
  })
);

export default router;
