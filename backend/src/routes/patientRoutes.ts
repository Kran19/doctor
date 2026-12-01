import { Router, Request, Response } from 'express';
import { PatientService } from '../services/patientService';

const router = Router();

router.get('/', async (req: Request, res: Response) => {
  try {
    const search = req.query.search as string;
    const patients = await PatientService.getAll(search);
    res.json({ success: true, count: patients.length, data: patients });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/next-mrd', async (_req: Request, res: Response) => {
  try {
    const nextMrd = await PatientService.getNextMrd();
    res.json({ success: true, nextMrd });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/:id', async (req: Request, res: Response) => {
  try {
    const patient = await PatientService.getById(req.params.id);
    if (!patient) return res.status(404).json({ success: false, error: 'Patient not found' });
    res.json({ success: true, data: patient });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const patient = await PatientService.create(req.body);
    res.status(201).json({ success: true, message: 'Patient registered successfully', data: patient });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const updated = await PatientService.update(req.params.id, req.body);
    if (!updated) return res.status(404).json({ success: false, error: 'Patient not found' });
    res.json({ success: true, message: 'Patient record updated', data: updated });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
