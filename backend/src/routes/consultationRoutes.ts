import { Router, Request, Response } from 'express';
import { ConsultationService } from '../services/consultationService';

const router = Router();

// Get all visits / consultation history for a specific patient
router.get('/patient/:patientId', async (req: Request, res: Response) => {
  try {
    const visits = await ConsultationService.getByPatientId(req.params.patientId);
    const completedCount = visits.filter((v: any) => v.status === 'COMPLETED' || v.status === 'LOCKED').length;
    res.json({
      success: true,
      count: visits.length,
      completedCount,
      data: visits,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/:caseId', async (req: Request, res: Response) => {
  try {
    const consultation = await ConsultationService.getByCaseId(req.params.caseId);
    if (!consultation) {
      return res.status(404).json({ success: false, error: 'Consultation session not found' });
    }
    res.json({ success: true, data: consultation });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/:caseId/save-draft', async (req: Request, res: Response) => {
  try {
    const saved = await ConsultationService.saveDraft(req.params.caseId, req.body);
    res.json({ success: true, message: 'Consultation draft saved', data: saved });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/:caseId/complete', async (req: Request, res: Response) => {
  try {
    const result = await ConsultationService.completeEncounter(req.params.caseId, req.body);
    res.json({ success: true, message: 'Consultation finalized & completed', data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
