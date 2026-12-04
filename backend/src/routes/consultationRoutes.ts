import { Router, Request, Response } from 'express';
import { ConsultationService } from '../services/consultationService';
import { AuditService } from '../services/auditService';
import { asyncHandler } from '../middleware/errorHandler';
import { requireRoles, type AuthenticatedRequest } from '../middleware/auth';
import { broadcastEvent } from '../realtime/wsHub';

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
  res.json({ success: true, data: consultation || null });
}));

router.post(
  '/:caseId/save-draft',
  requireRoles('DOCTOR', 'RECEPTION', 'NURSING'),
  asyncHandler(async (req: Request, res: Response) => {
    const saved = await ConsultationService.saveDraft(req.params.caseId, req.body);
    broadcastEvent('CONSULTATION_UPDATED', {
      caseId: req.params.caseId,
      patientId: req.body?.patient_id,
      doctorName: req.body?.doctor_name,
    });
    res.json({ success: true, message: 'Consultation draft saved', data: saved });
  })
);

router.post(
  '/:caseId/complete',
  requireRoles('DOCTOR'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await ConsultationService.completeEncounter(req.params.caseId, req.body);
    await AuditService.log({
      userId: req.user?.sub,
      userName: req.user?.name || req.body?.doctor_name || 'Doctor',
      action: 'COMPLETE_CONSULTATION',
      resource: 'consultation',
      resourceId: req.params.caseId,
      details: { patientId: req.body?.patient_id },
      ipAddress: req.ip,
    }).catch(() => {});
    const queueStatus = req.body?.queue_status === 'COMPLETED' ? 'COMPLETED' : 'BILLING_PENDING';
    broadcastEvent('CONSULTATION_COMPLETED', {
      caseId: req.params.caseId,
      patientId: req.body?.patient_id,
      doctorName: req.body?.doctor_name || 'Consulting Doctor',
      queueStatus,
    });
    res.json({ success: true, message: 'Consultation finalized & completed', data: result });
  })
);

export default router;
