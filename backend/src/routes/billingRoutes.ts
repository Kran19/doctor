import { Router, Request, Response } from 'express';
import { BillingService } from '../services/billingService';
import { requireFields } from '../middleware/validate';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

router.get('/', asyncHandler(async (req: Request, res: Response) => {
  const status = req.query.status as string;
  const bills = await BillingService.getAll(status);
  res.json({ success: true, count: bills.length, data: bills });
}));

router.get('/case/:caseId', asyncHandler(async (req: Request, res: Response) => {
  const bill = await BillingService.getByCaseId(req.params.caseId);
  if (!bill) return res.status(404).json({ success: false, error: 'Bill not found for this case' });
  res.json({ success: true, data: bill });
}));

router.post('/', requireFields(['patient_id']), asyncHandler(async (req: Request, res: Response) => {
  const invoice = await BillingService.createInvoice(req.body);
  res.status(201).json({ success: true, message: 'Invoice generated successfully', data: invoice });
}));

router.post('/:invoiceId/payment', requireFields(['amount']), asyncHandler(async (req: Request, res: Response) => {
  const result = await BillingService.recordPayment(req.params.invoiceId, req.body);
  res.json({ success: true, message: 'Payment recorded successfully', ...result });
}));

export default router;
