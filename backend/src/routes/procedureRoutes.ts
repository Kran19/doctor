import { Router, Request, Response } from 'express';
import { ProcedureService } from '../services/procedureService';

const router = Router();

router.get('/case/:caseId', async (req: Request, res: Response) => {
  try {
    const procedures = await ProcedureService.getByCaseId(req.params.caseId);
    res.json({ success: true, count: procedures.length, data: procedures });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/case/:caseId', async (req: Request, res: Response) => {
  try {
    const procedure = await ProcedureService.saveProcedure(req.params.caseId, req.body);
    res.json({ success: true, message: 'Clinical procedure record saved', data: procedure });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
