/**
 * MedFlow Clinical OS — Unified Frontend API Client
 * Connects frontend Zustand stores and React UI to the standalone PostgreSQL Backend API (Port 5001)
 */

const API_BASE_URL = typeof window !== 'undefined' && (window as any).__MEDFLOW_API_URL__
  ? (window as any).__MEDFLOW_API_URL__
  : (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001/api');

export function getWebSocketUrl(): string {
  const base = API_BASE_URL.replace(/\/api\/?$/, '');
  if (base.startsWith('https://')) return `${base.replace(/^https:\/\//, 'wss://')}/ws`;
  if (base.startsWith('http://')) return `${base.replace(/^http:\/\//, 'ws://')}/ws`;
  if (typeof window !== 'undefined') {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }
  return 'ws://localhost:5001/ws';
}

const AUTH_TOKEN_KEY = 'medflow_jwt_token';

export function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null) {
  if (typeof window === 'undefined') return;
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {}
}

async function apiRequest<T = any>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  const token = getAuthToken();
  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
    });

    if (!res.ok) {
      const errorBody = await res.json().catch(() => ({}));
      throw new Error(errorBody.error || `HTTP error ${res.status}: ${res.statusText}`);
    }

    return await res.json();
  } catch (err: any) {
    console.warn(`[ApiClient] Request to ${endpoint} failed:`, err.message);
    throw err;
  }
}

// 0. Authentication & Session
export const authApi = {
  login: async (email: string, password: string) => {
    const res = await apiRequest<{ success: boolean; token: string; user: any }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (res?.token) setAuthToken(res.token);
    return res;
  },
  me: () => apiRequest('/auth/me'),
  logout: async () => {
    setAuthToken(null);
    return apiRequest('/auth/logout', { method: 'POST' }).catch(() => ({ success: true }));
  },
};

// 1. Health & Database Connectivity
export const healthApi = {
  check: () => apiRequest('/health'),
};

// 2. Patients Master Directory
export const patientApi = {
  getAll: (search?: string) => {
    const qs = search ? `?search=${encodeURIComponent(search)}` : '';
    return apiRequest(`/patients${qs}`);
  },
  getById: (id: string) => apiRequest(`/patients/${id}`),
  getNextMrd: () => apiRequest('/patients/next-mrd'),
  create: (patientData: any) =>
    apiRequest('/patients', {
      method: 'POST',
      body: JSON.stringify(patientData),
    }),
  update: (id: string, updates: any) =>
    apiRequest(`/patients/${id}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    }),
};

// 3. Real-time OPD Queue & Token Flow
export const queueApi = {
  getAll: (doctorId?: string, status?: string) => {
    const params = new URLSearchParams();
    if (doctorId) params.append('doctorId', doctorId);
    if (status) params.append('status', status);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiRequest(`/queue${qs}`);
  },
  checkIn: (queueData: any) =>
    apiRequest('/queue/checkin', {
      method: 'POST',
      body: JSON.stringify(queueData),
    }),
  updateStatus: (id: string, status: string, extra: any = {}) =>
    apiRequest(`/queue/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, ...extra }),
    }),
};

// 4. Clinical Triage & Vital Signs
export const vitalsApi = {
  record: (vitalsData: any) =>
    apiRequest('/vitals', {
      method: 'POST',
      body: JSON.stringify(vitalsData),
    }),
  getByPatientId: (patientId: string) => apiRequest(`/vitals/patient/${patientId}`),
  getByCaseId: (caseId: string) => apiRequest(`/vitals/case/${caseId}`),
};

// 5. Doctor Consultations (7-Tab Encounters)
export const consultationApi = {
  getByCaseId: (caseId: string) => apiRequest(`/consultations/${caseId}`),
  getByPatientId: (patientId: string) => apiRequest(`/consultations/patient/${encodeURIComponent(patientId)}`),
  saveDraft: (caseId: string, data: any) =>
    apiRequest(`/consultations/${caseId}/save-draft`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  complete: (caseId: string, completionData: any) =>
    apiRequest(`/consultations/${caseId}/complete`, {
      method: 'POST',
      body: JSON.stringify(completionData),
    }),
};

// 5b. Treatment Protocols & Multi-Visit Sessions
export const treatmentProtocolApi = {
  getByCaseId: (caseId: string) =>
    apiRequest(`/treatment-protocol/${encodeURIComponent(caseId)}`),
  getByPatientId: (patientId: string) =>
    apiRequest(`/treatment-protocol/patient/${encodeURIComponent(patientId)}`),
  save: (caseId: string, payload: { patientId?: string; protocol: any; sessions: any[] }) =>
    apiRequest(`/treatment-protocol/${encodeURIComponent(caseId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

// 6. Billing & Invoices
export const billingApi = {
  getAll: (status?: string) => {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest(`/billing${qs}`);
  },
  getByCaseId: (caseId: string) => apiRequest(`/billing/case/${caseId}`),
  create: (invoiceData: any) =>
    apiRequest('/billing', {
      method: 'POST',
      body: JSON.stringify(invoiceData),
    }),
  recordPayment: (invoiceId: string, paymentData: any) =>
    apiRequest(`/billing/${invoiceId}/payment`, {
      method: 'POST',
      body: JSON.stringify(paymentData),
    }),
};

// 7. Appointments & Schedules
export const appointmentApi = {
  getAll: (date?: string, doctorId?: string) => {
    const params = new URLSearchParams();
    if (date) params.append('date', date);
    if (doctorId) params.append('doctorId', doctorId);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiRequest(`/appointments${qs}`);
  },
  create: (apptData: any) =>
    apiRequest('/appointments', {
      method: 'POST',
      body: JSON.stringify(apptData),
    }),
  updateStatus: (id: string, status: string) =>
    apiRequest(`/appointments/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
};

// 8. Pharmacy & Inventory
export const pharmacyApi = {
  getInventory: (search?: string) => {
    const qs = search ? `?search=${encodeURIComponent(search)}` : '';
    return apiRequest(`/pharmacy/inventory${qs}`);
  },
  getRequests: () => apiRequest('/pharmacy/requests'),
  upsertRequest: (requestData: any) =>
    apiRequest('/pharmacy/requests', {
      method: 'POST',
      body: JSON.stringify(requestData),
    }),
  updateRequestStatus: (caseId: string, status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED') =>
    apiRequest(`/pharmacy/requests/${encodeURIComponent(caseId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  dispense: (dispenseData: any) =>
    apiRequest('/pharmacy/dispense', {
      method: 'POST',
      body: JSON.stringify(dispenseData),
    }),
};

// 9. Clinical Procedures & Consent
export const procedureApi = {
  getByCaseId: (caseId: string) => apiRequest(`/procedures/case/${caseId}`),
  save: (caseId: string, data: any) =>
    apiRequest(`/procedures/case/${caseId}`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

// 10. Follow-up Recalls & Call Logs
export const followupApi = {
  getAll: (status?: string) => {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest(`/followup${qs}`);
  },
  create: (taskData: any) =>
    apiRequest('/followup', {
      method: 'POST',
      body: JSON.stringify(taskData),
    }),
  logCall: (taskId: string, logData: any) =>
    apiRequest(`/followup/${taskId}/call-log`, {
      method: 'POST',
      body: JSON.stringify(logData),
    }),
};
