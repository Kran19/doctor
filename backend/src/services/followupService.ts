import { query, isPostgresAvailable, getFallbackStore, saveFallbackStore } from '../config/database';

export class FollowupService {
  static async getAll(status?: string): Promise<any[]> {
    if (isPostgresAvailable()) {
      try {
        let sql = `
          SELECT t.*, 
            json_build_object('name', p.name, 'phone', p.phone, 'mrd_number', p.mrd_number) as patient
          FROM follow_up_tasks t
          LEFT JOIN patients p ON t.patient_id = p.id
          WHERE 1=1
        `;
        const params: any[] = [];
        if (status) {
          params.push(status);
          sql += ` AND t.status = $${params.length}`;
        }
        sql += ' ORDER BY t.due_date ASC';
        const res = await query(sql, params);
        return res.rows;
      } catch (e) {}
    }

    const store = getFallbackStore();
    let tasks = store.follow_up_tasks || [];
    const patients = store.patients || [];
    if (status) tasks = tasks.filter((t: any) => t.status === status);
    return tasks.map((t: any) => ({
      ...t,
      patient: patients.find((p: any) => p.id === t.patient_id) || null
    }));
  }

  static async create(data: any): Promise<any> {
    const id = data.id || (data.case_id ? `fu-${data.case_id}` : `task-${Date.now()}`);
    const now = new Date().toISOString();

    const task = {
      id,
      consultation_id: data.consultation_id || null,
      case_id: data.case_id || null,
      patient_id: data.patient_id,
      patient_name: data.patient_name || '',
      mrd_number: data.mrd_number || '',
      mobile: data.mobile || '',
      doctor_id: data.doctor_id || 'doc-1',
      doctor_name: data.doctor_name || 'Dr. Raj Valaki',
      original_visit_date: data.original_visit_date || now.split('T')[0],
      due_date: data.due_date || '',
      follow_up_days: Number(data.follow_up_days) || 7,
      return_interval: data.return_interval || `${Number(data.follow_up_days) || 7} days`,
      diagnosis: data.diagnosis || '',
      reason: data.reason || '',
      doctor_directives: data.doctor_directives || '',
      status: data.status || 'PENDING',
      priority: data.priority || 'Medium',
      created_at: now,
      updated_at: now,
    };

    if (isPostgresAvailable()) {
      try {
        const sql = `
          INSERT INTO follow_up_tasks (id, consultation_id, case_id, patient_id, doctor_id, doctor_name, due_date, return_interval, doctor_directives, status, priority, created_at, updated_at)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
          ON CONFLICT (id) DO UPDATE SET
            doctor_id = COALESCE(EXCLUDED.doctor_id, follow_up_tasks.doctor_id),
            doctor_name = COALESCE(EXCLUDED.doctor_name, follow_up_tasks.doctor_name),
            due_date = EXCLUDED.due_date,
            return_interval = EXCLUDED.return_interval,
            doctor_directives = EXCLUDED.doctor_directives,
            priority = EXCLUDED.priority,
            updated_at = EXCLUDED.updated_at
          RETURNING *;
        `;
        const res = await query(sql, [
          task.id, task.consultation_id, task.case_id, task.patient_id,
          task.doctor_id, task.doctor_name, task.due_date, task.return_interval,
          task.doctor_directives || task.reason, task.status, task.priority, task.created_at, task.updated_at
        ]);
        return { ...task, ...res.rows[0] };
      } catch (e: any) {
        console.warn('[FollowupService] Postgres upsert fallback:', e.message);
      }
    }

    const store = getFallbackStore();
    const list: any[] = store.follow_up_tasks || [];
    const existingIdx = list.findIndex(
      (t: any) => t.id === task.id || (task.case_id && t.case_id === task.case_id)
    );
    if (existingIdx >= 0) {
      const merged = {
        ...list[existingIdx],
        ...task,
        created_at: list[existingIdx].created_at || now,
        updated_at: now,
      };
      list[existingIdx] = merged;
      store.follow_up_tasks = list;
      saveFallbackStore(store);
      return merged;
    }

    store.follow_up_tasks = [task, ...list];
    saveFallbackStore(store);
    return task;
  }

  static async logCall(taskId: string, logData: any): Promise<any> {
    const id = `call-${Date.now()}`;
    const now = new Date().toISOString();

    const log = {
      id,
      task_id: taskId,
      patient_id: logData.patient_id,
      caller_name: logData.caller_name || 'Sister Mary',
      call_outcome: logData.call_outcome || 'CALLED',
      patient_response: logData.patient_response || '',
      new_followup_date: logData.new_followup_date || null,
      notes: logData.notes || '',
      called_at: now,
      created_at: now,
    };

    if (isPostgresAvailable()) {
      try {
        await query(`
          INSERT INTO follow_up_call_logs (id, task_id, patient_id, caller_name, call_outcome, patient_response, new_followup_date, notes, called_at, created_at)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        `, [log.id, log.task_id, log.patient_id, log.caller_name, log.call_outcome, log.patient_response, log.new_followup_date, log.notes, log.called_at, log.created_at]);

        await query('UPDATE follow_up_tasks SET status = $1, updated_at = NOW() WHERE id = $2', [log.call_outcome, taskId]);
      } catch (e: any) {}
    }

    const store = getFallbackStore();
    store.follow_up_call_logs = [log, ...(store.follow_up_call_logs || [])];
    const taskIdx = (store.follow_up_tasks || []).findIndex((t: any) => t.id === taskId);
    if (taskIdx >= 0) {
      store.follow_up_tasks[taskIdx].status = log.call_outcome;
      store.follow_up_tasks[taskIdx].updated_at = now;
    }
    saveFallbackStore(store);
    return log;
  }
}
