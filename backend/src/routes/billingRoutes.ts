import { Router, Request, Response } from 'express';
import { BillingService } from '../services/billingService';

const router = Router();

router.get('/', async (req: Request, res: Response) => {
  try {
    const status = req.query.status as string;
    const bills = await BillingService.getAll(status);
    res.json({ success: true, count: bills.length, data: bills });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/case/:caseId', async (req: Request, res: Response) => {
  try {
    const bill = await BillingService.getByCaseId(req.params.caseId);
    if (!bill) return res.status(404).json({ success: false, error: 'Bill not found for this case' });
    res.json({ success: true, data: bill });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const invoice = await BillingService.createInvoice(req.body);
    res.status(201).json({ success: true, message: 'Invoice generated successfully', data: invoice });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/:invoiceId/payment', async (req: Request, res: Response) => {
  try {
    const result = await BillingService.recordPayment(req.params.invoiceId, req.body);
    res.json({ success: true, message: 'Payment recorded successfully', ...result });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
