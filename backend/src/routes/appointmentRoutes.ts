import { Router, Request, Response } from 'express';
import { AppointmentService } from '../services/appointmentService';

const router = Router();

router.get('/', async (req: Request, res: Response) => {
  try {
    const date = req.query.date as string;
    const doctorId = req.query.doctorId as string;
    const appointments = await AppointmentService.getAll(date, doctorId);
    res.json({ success: true, count: appointments.length, data: appointments });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const appt = await AppointmentService.create(req.body);
    res.status(201).json({ success: true, message: 'Appointment booked successfully', data: appt });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.patch('/:id/status', async (req: Request, res: Response) => {
  try {
    const { status } = req.body;
    const updated = await AppointmentService.updateStatus(req.params.id, status);
    if (!updated) return res.status(404).json({ success: false, error: 'Appointment not found' });
    res.json({ success: true, message: 'Appointment status updated', data: updated });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
