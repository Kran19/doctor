import { Router, Request, Response } from 'express';
import { PharmacyService } from '../services/pharmacyService';
import { asyncHandler } from '../middleware/errorHandler';
import { requireRoles } from '../middleware/auth';
import { broadcastEvent } from '../realtime/wsHub';

const router = Router();

router.get('/inventory', asyncHandler(async (req: Request, res: Response) => {
  const search = req.query.search as string;
  const items = await PharmacyService.getInventory(search);
  res.json({ success: true, count: items.length, data: items });
}));

router.get('/requests', asyncHandler(async (_req: Request, res: Response) => {
  const items = await PharmacyService.getRequests();
  res.json({ success: true, count: items.length, data: items });
}));

router.post(
  '/requests',
  requireRoles('DOCTOR', 'MEDICAL', 'RECEPTION', 'NURSING'),
  asyncHandler(async (req: Request, res: Response) => {
    const record = await PharmacyService.upsertRequest(req.body);
    broadcastEvent('PHARMACY_REQUEST_UPDATED', {
      caseId: record.caseId,
      patientName: record.patientName,
      status: record.status,
    });
    res.status(201).json({ success: true, message: 'Pharmacy request sent successfully', data: record });
  })
);

router.patch(
  '/requests/:caseId/status',
  requireRoles('MEDICAL', 'DOCTOR'),
  asyncHandler(async (req: Request, res: Response) => {
    const { status } = req.body || {};
    const updated = await PharmacyService.updateRequestStatus(req.params.caseId, status);
    broadcastEvent('PHARMACY_REQUEST_UPDATED', {
      caseId: req.params.caseId,
      status: updated?.status || status,
    });
    res.json({ success: true, data: updated });
  })
);

router.post(
  '/dispense',
  requireRoles('MEDICAL', 'DOCTOR'),
  asyncHandler(async (req: Request, res: Response) => {
    const record = await PharmacyService.dispense(req.body);
    res.status(201).json({ success: true, message: 'Prescription dispensed successfully', data: record });
  })
);

export default router;
