import { Router, Request, Response } from 'express';
import { AppointmentService } from '../services/appointmentService';
import { asyncHandler } from '../middleware/errorHandler';
import { requireFields } from '../middleware/validate';
import { requireRoles } from '../middleware/auth';
import { broadcastEvent } from '../realtime/wsHub';

const router = Router();

router.get('/', asyncHandler(async (req: Request, res: Response) => {
  const date = req.query.date as string;
  const doctorId = req.query.doctorId as string;
  const appointments = await AppointmentService.getAll(date, doctorId);
  res.json({ success: true, count: appointments.length, data: appointments });
}));

router.post(
  '/',
  requireRoles('RECEPTION', 'DOCTOR'),
  requireFields(['patient_id']),
  asyncHandler(async (req: Request, res: Response) => {
    const appt = await AppointmentService.create(req.body);
    broadcastEvent('APPOINTMENT_UPDATED', { id: appt.id, patientId: appt.patient_id, status: appt.status });
    res.status(201).json({ success: true, message: 'Appointment booked successfully', data: appt });
  })
);

router.patch(
  '/:id/status',
  requireRoles('RECEPTION', 'DOCTOR'),
  requireFields(['status']),
  asyncHandler(async (req: Request, res: Response) => {
    const { status } = req.body;
    const updated = await AppointmentService.updateStatus(req.params.id, status);
    if (!updated) return res.status(404).json({ success: false, error: 'Appointment not found' });
    broadcastEvent('APPOINTMENT_UPDATED', { id: updated.id, status: updated.status });
    res.json({ success: true, message: 'Appointment status updated', data: updated });
  })
);

export default router;
