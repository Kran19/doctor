import { Router, Request, Response } from 'express';
import { PharmacyService } from '../services/pharmacyService';

const router = Router();

router.get('/inventory', async (req: Request, res: Response) => {
  try {
    const search = req.query.search as string;
    const items = await PharmacyService.getInventory(search);
    res.json({ success: true, count: items.length, data: items });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/dispense', async (req: Request, res: Response) => {
  try {
    const record = await PharmacyService.dispense(req.body);
    res.status(201).json({ success: true, message: 'Prescription dispensed successfully', data: record });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
