import { Router, Request, Response } from 'express';
import { PatientService } from '../services/patientService';
import { asyncHandler } from '../middleware/errorHandler';
import { requireRoles, type AuthenticatedRequest } from '../middleware/auth';
import { broadcastEvent } from '../realtime/wsHub';

const router = Router();

router.get('/', asyncHandler(async (req: Request, res: Response) => {
  const search = req.query.search as string;
  const patients = await PatientService.getAll(search);
  res.json({ success: true, count: patients.length, data: patients });
}));

router.get('/next-mrd', asyncHandler(async (_req: Request, res: Response) => {
  const nextMrd = await PatientService.getNextMrd();
  res.json({ success: true, nextMrd });
}));

router.get('/:id', asyncHandler(async (req: Request, res: Response) => {
  const patient = await PatientService.getById(req.params.id);
  if (!patient) return res.status(404).json({ success: false, error: 'Patient not found' });
  res.json({ success: true, data: patient });
}));

router.post(
  '/',
  requireRoles('RECEPTION', 'DOCTOR', 'NURSING'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const firstName = req.body?.first_name || req.body?.firstName;
    if (!firstName || String(firstName).trim() === '') {
      return res.status(400).json({ success: false, error: 'Missing required field: first_name' });
    }
    const body = { ...(req.body || {}) };
    if (req.user && req.user.role !== 'DOCTOR') {
      delete body.is_foc;
      delete body.isFoc;
    }
    const patient = await PatientService.create(body);
    broadcastEvent('PATIENT_CREATED', { patientId: patient.id, name: patient.name, mrdNumber: patient.mrd_number });
    res.status(201).json({ success: true, message: 'Patient registered successfully', data: patient });
  })
);

router.put(
  '/:id',
  requireRoles('RECEPTION', 'DOCTOR', 'NURSING'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const body = { ...(req.body || {}) };
    if (req.user && req.user.role !== 'DOCTOR') {
      delete body.is_foc;
      delete body.isFoc;
    }
    const updated = await PatientService.update(req.params.id, body);
    if (!updated) return res.status(404).json({ success: false, error: 'Patient not found' });
    broadcastEvent('PATIENT_UPDATED', { patientId: updated.id, name: updated.name });
    res.json({ success: true, message: 'Patient record updated', data: updated });
  })
);

router.delete(
  '/:id',
  requireRoles('ADMIN'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const deleted = await PatientService.deleteById(req.params.id);
    if (!deleted) return res.status(404).json({ success: false, error: 'Patient not found' });
    broadcastEvent('PATIENT_UPDATED', { patientId: deleted.id, deleted: true });
    res.json({ success: true, message: 'Patient record deleted', data: deleted });
  })
);

export default router;
