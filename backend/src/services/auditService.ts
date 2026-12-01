import { query, isPostgresAvailable, getFallbackStore, saveFallbackStore } from '../config/database';

export interface AuditLogEntry {
  id?: string;
  userId?: string;
  userName?: string;
  action: string;
  resource: string;
  resourceId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
  createdAt?: string;
}

export class AuditService {
  static async log(entry: AuditLogEntry): Promise<void> {
    const now = new Date().toISOString();
    const record = {
      id: entry.id || `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      user_id: entry.userId || 'system',
      user_name: entry.userName || 'System',
      action: entry.action,
      resource: entry.resource,
      resource_id: entry.resourceId || null,
      details: entry.details || {},
      ip_address: entry.ipAddress || null,
      created_at: now,
    };

    if (isPostgresAvailable()) {
      try {
        await query(
          `INSERT INTO audit_logs (id, user_id, user_name, action, resource, resource_id, details, ip_address, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            record.id,
            record.user_id,
            record.user_name,
            record.action,
            record.resource,
            record.resource_id,
            JSON.stringify(record.details),
            record.ip_address,
            record.created_at,
          ]
        );
        return;
      } catch (err: any) {
        console.warn('[AuditService] Postgres log fallback:', err.message);
      }
    }

    const store = getFallbackStore();
    const logs = store.audit_logs || [];
    store.audit_logs = [record, ...logs].slice(0, 1000);
    saveFallbackStore(store);
  }

  static async getRecent(limit = 100): Promise<any[]> {
    const safeLimit = Math.min(500, Math.max(1, Number(limit) || 100));
    if (isPostgresAvailable()) {
      try {
        const res = await query(
          'SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT $1',
          [safeLimit]
        );
        return res.rows;
      } catch (err: any) {
        console.warn('[AuditService] Postgres getRecent fallback:', err.message);
      }
    }

    const store = getFallbackStore();
    return (store.audit_logs || []).slice(0, safeLimit);
  }
}
