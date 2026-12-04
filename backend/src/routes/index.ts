import { Router, Request, Response } from 'express';
import { checkDatabaseConnection, isPostgresAvailable } from '../config/database';
import { getWsStats } from '../realtime/wsHub';
import patientRoutes from './patientRoutes';
import queueRoutes from './queueRoutes';
import vitalsRoutes from './vitalsRoutes';
import consultationRoutes from './consultationRoutes';
import billingRoutes from './billingRoutes';
import appointmentRoutes from './appointmentRoutes';
import pharmacyRoutes from './pharmacyRoutes';
import procedureRoutes from './procedureRoutes';
import followupRoutes from './followupRoutes';
import authRoutes from './authRoutes';
import treatmentProtocolRoutes from './treatmentProtocolRoutes';
import auditRoutes from './auditRoutes';

const router = Router();

// Health & System Status Check
router.get('/health', async (_req: Request, res: Response) => {
  const pgConnected = await checkDatabaseConnection();
  res.json({
    status: 'ONLINE',
    service: 'MedFlow Clinical OS Backend API',
    version: '1.0.0',
    database: {
      engine: 'PostgreSQL',
      connected: pgConnected,
      mode: pgConnected ? 'PostgreSQL Active (Port 5432)' : 'Resilient Local Cache (Postgres Waiting)',
    },
    websocket: getWsStats(),
    timestamp: new Date().toISOString(),
  });
});

// Mount modular clinical routes
router.use('/auth', authRoutes);
router.use('/patients', patientRoutes);
router.use('/queue', queueRoutes);
router.use('/vitals', vitalsRoutes);
router.use('/consultations', consultationRoutes);
router.use('/billing', billingRoutes);
router.use('/appointments', appointmentRoutes);
router.use('/pharmacy', pharmacyRoutes);
router.use('/procedures', procedureRoutes);
router.use('/followup', followupRoutes);
router.use('/treatment-protocol', treatmentProtocolRoutes);
router.use('/audit', auditRoutes);

export default router;
