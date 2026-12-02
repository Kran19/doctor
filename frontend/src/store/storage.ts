import { createJSONStorage } from 'zustand/middleware';

// SSR-Safe LocalStorage adapter for Next.js Turbopack
const isClient = typeof window !== 'undefined';

// Automatic clean slate migration: ensure old mock data and bloated storage entries are wiped from browser storage
if (isClient) {
  const CLEAN_SLATE_KEY = 'medflow_live_clean_slate_v10';
  try {
    if (!localStorage.getItem(CLEAN_SLATE_KEY)) {
      const keysToClear = [
        'doctor-patients', 'doctor-queue', 'doctor-appointments',
        'doctor-billing', 'doctor-clinical', 'doctor-lab', 'doctor-lab-orders',
        'doctor-inventory', 'doctor-investigation-catalog', 'doctor-procedure-catalog',
        'doctor-doctors', 'doctor-followup', 'doctor-leaves', 'doctor-chat',
        'doctor-consultation', 'doctor-pharmacy', 'doctor-admin', 'medflow-browser-state-v1'
      ];
      keysToClear.forEach(k => {
        try { localStorage.removeItem(k); } catch {}
      });
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('medflow_proc_') || k.startsWith('samples_') || k.includes('temp'))) {
          localStorage.removeItem(k);
        }
      }
      localStorage.setItem(CLEAN_SLATE_KEY, 'true');
    }

    // Proactively evict any oversized entries (> 200KB or containing base64 data)
    const rawConsultation = localStorage.getItem('doctor-consultation');
    if (rawConsultation && (rawConsultation.length > 200000 || rawConsultation.includes('data:image'))) {
      localStorage.removeItem('doctor-consultation');
    }
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith('medflow_proc_')) {
        const val = localStorage.getItem(k);
        if (val && (val.length > 100000 || val.includes('data:image'))) {
          localStorage.removeItem(k);
        }
      }
    }
  } catch {}
}

const dummyStorage = {
  getItem: (_key: string) => null,
  setItem: (_key: string, _value: string) => {},
  removeItem: (_key: string) => {},
};

export const safeLocalStorage = {
  getItem: (key: string): string | null => {
    if (!isClient) return null;
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key: string, value: string): void => {
    if (!isClient) return;
    try {
      localStorage.setItem(key, value);
      try {
        const rawDb = localStorage.getItem('medflow-browser-state-v1');
        const db = rawDb ? JSON.parse(rawDb) : { version: 1, slices: {} };
        if (!db.slices || typeof db.slices !== 'object') db.slices = {};
        db.slices[key] = JSON.parse(value);
        localStorage.setItem('medflow-browser-state-v1', JSON.stringify(db));
      } catch {}
    } catch (err: any) {
      console.warn(`[SafeStorage] localStorage.setItem failed for key "${key}" (quota exceeded). Evicting non-essential cache.`, err);
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && (k.startsWith('medflow_proc_') || k.startsWith('samples_') || k.includes('temp'))) {
            localStorage.removeItem(k);
          }
        }
        localStorage.setItem(key, value);
      } catch {
        // Quota still exceeded: suppress exception so Zustand set() and the app never crash
        console.warn(`[SafeStorage] Degraded gracefully without persisting key "${key}".`);
      }
    }
  },
  removeItem: (key: string): void => {
    if (!isClient) return;
    try {
      localStorage.removeItem(key);
    } catch {}
  },
};

export function safeSaveProceduresCache(caseId: string, procedures: any[]) {
  if (!isClient) return;
  try {
    if (!Array.isArray(procedures)) return;
    const sanitized = procedures.map(p => ({
      ...p,
      sessions: (p.sessions || []).map((s: any) => ({
        ...s,
        beforeImages: (s.beforeImages || []).filter((img: any) => !img?.url?.startsWith('data:')),
        afterImages: (s.afterImages || []).filter((img: any) => !img?.url?.startsWith('data:')),
        subSections: (s.subSections || []).map((sub: any) => ({
          ...sub,
          images: (sub.images || []).filter((img: any) => !img?.url?.startsWith('data:'))
        }))
      }))
    }));
    safeLocalStorage.setItem(`medflow_proc_${caseId}`, JSON.stringify(sanitized));
  } catch {}
}

export const CURRENT_TAB_ID = isClient ? `tab_${Date.now()}_${Math.random().toString(36).slice(2, 9)}` : '';

export const safeStorage = createJSONStorage(() => (isClient ? safeLocalStorage : dummyStorage));

export const notifyTabSync = (storeKey: string, eventData?: any) => {
  if (typeof window === 'undefined') return;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel('doctor_medflow_sync');
      bc.postMessage({ key: storeKey, tabId: CURRENT_TAB_ID, eventData, timestamp: Date.now() });
      bc.close();
    }
  } catch {}
};


export const playChimeTone = (type: 'calling' | 'session_ended' | 'ding') => {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const playTone = (freq: number, start: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
      gain.gain.setValueAtTime(0.25, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + dur);
    };

    if (type === 'session_ended') {
      // Dual-tone synthesizer audio cue
      // Tone 1: High C (1046.5 Hz) for 150ms
      // Tone 2: A5 (880.0 Hz) for 300ms
      playTone(1046.5, 0.0, 0.15);
      playTone(880.0, 0.18, 0.35);
    } else if (type === 'calling') {
      // 5-tone audible chime sequence
      playTone(523.25, 0.0, 0.2);
      playTone(659.25, 0.15, 0.2);
      playTone(783.99, 0.3, 0.2);
      playTone(1046.5, 0.45, 0.35);
      playTone(880.0, 0.65, 0.5);
    } else {
      playTone(1046.5, 0.0, 0.2);
    }
  } catch {}
};
