import { Router, Request, Response } from 'express';
import { ProcedureService } from '../services/procedureService';
import { asyncHandler } from '../middleware/errorHandler';
import { requireRoles } from '../middleware/auth';

const router = Router();

router.get('/', asyncHandler(async (_req: Request, res: Response) => {
  const procedures = await ProcedureService.getAll();
  res.json({ success: true, count: procedures.length, data: procedures });
}));

router.get('/case/:caseId', asyncHandler(async (req: Request, res: Response) => {
  const procedures = await ProcedureService.getByCaseId(req.params.caseId);
  res.json({ success: true, count: procedures.length, data: procedures });
}));

router.post(
  '/case/:caseId',
  requireRoles('DOCTOR', 'NURSING'),
  asyncHandler(async (req: Request, res: Response) => {
    const procedure = await ProcedureService.saveProcedure(req.params.caseId, req.body);
    res.json({ success: true, message: 'Clinical procedure record saved', data: procedure });
  })
);

export default router;
