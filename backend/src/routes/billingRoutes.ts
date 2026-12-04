import { Router, Request, Response } from 'express';
import { BillingService } from '../services/billingService';
import { AuditService } from '../services/auditService';
import { requireFields } from '../middleware/validate';
import { asyncHandler } from '../middleware/errorHandler';
import { requireRoles, type AuthenticatedRequest } from '../middleware/auth';
import { broadcastEvent } from '../realtime/wsHub';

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
  broadcastEvent('BILLING_UPDATED', {
    billId: invoice.id,
    caseId: invoice.case_id,
    patientId: invoice.patient_id,
    status: invoice.payment_status,
    netAmount: invoice.net_amount,
    balanceAmount: invoice.balance_amount,
  });
  res.status(201).json({ success: true, message: 'Invoice generated successfully', data: invoice });
}));

router.post(
  '/:invoiceId/payment',
  requireRoles('RECEPTION', 'DOCTOR'),
  requireFields(['amount']),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await BillingService.recordPayment(req.params.invoiceId, req.body);
    await AuditService.log({
      userId: req.user?.sub,
      userName: req.user?.name || req.body?.received_by || 'Cashier',
      action: 'SETTLE_PAYMENT',
      resource: 'billing_invoice',
      resourceId: req.params.invoiceId,
      details: { amount: req.body?.amount, mode: req.body?.payment_mode || 'CASH' },
      ipAddress: req.ip,
    }).catch(() => {});
    broadcastEvent('PAYMENT_RECORDED', {
      invoiceId: req.params.invoiceId,
      amount: req.body?.amount,
      mode: req.body?.payment_mode || 'CASH',
    });
    res.json({ success: true, message: 'Payment recorded successfully', ...result });
  })
);

export default router;
