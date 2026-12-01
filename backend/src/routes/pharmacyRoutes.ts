import { Router, Request, Response } from 'express';
import { PharmacyService } from '../services/pharmacyService';
import { asyncHandler } from '../middleware/errorHandler';
import { requireRoles } from '../middleware/auth';

const router = Router();

router.get('/inventory', asyncHandler(async (req: Request, res: Response) => {
  const search = req.query.search as string;
  const items = await PharmacyService.getInventory(search);
  res.json({ success: true, count: items.length, data: items });
}));

router.post(
  '/dispense',
  requireRoles('MEDICAL', 'DOCTOR'),
  asyncHandler(async (req: Request, res: Response) => {
    const record = await PharmacyService.dispense(req.body);
    res.status(201).json({ success: true, message: 'Prescription dispensed successfully', data: record });
  })
);

export default router;
