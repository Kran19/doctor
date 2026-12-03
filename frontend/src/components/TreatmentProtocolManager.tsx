'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Zap, Calendar, Clock, Check, Ban, AlertCircle, CheckCircle2,
  Plus, X, RotateCcw, LayoutGrid, List, Sparkles,
  ArrowRight, ShieldCheck, RefreshCw, UserCheck, Stethoscope, Save, History
} from 'lucide-react';
import {
  useConsultationStore,
  useUIStore,
  ProcedureExecutionItem,
  TreatmentProtocol,
  SavedTreatmentProtocolEntry,
  createFreshTreatmentProtocol,
  formatToDDMMYYYY,
  parseAnyDate,
  addDaysToFormattedDate,
  notifyTabSync,
  CURRENT_TAB_ID
} from '@/store';
import { treatmentProtocolApi } from '@/services/apiClient';

function toIsoDateInput(dateStr?: string): string {
  if (!dateStr) return new Date().toISOString().split('T')[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const parsed = parseAnyDate(dateStr);
  if (isNaN(parsed.getTime())) return new Date().toISOString().split('T')[0];
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface TreatmentProtocolManagerProps {
  caseId?: string;
  patientId?: string;
  patientName?: string;
  mode?: 'doctor' | 'reception';
  onChanged?: () => void;
}

export default function TreatmentProtocolManager({
  caseId: initialCaseId,
  patientId,
  patientName,
  mode = 'doctor',
  onChanged
}: TreatmentProtocolManagerProps) {
  const { addNotification } = useUIStore();
  const consultationStore = useConsultationStore();

  // Resolve the current consultation visit Case ID
  const caseId = useMemo(() => {
    if (initialCaseId) return initialCaseId;
    if (patientId) {
      for (const [cId, sess] of Object.entries(consultationStore.sessions)) {
        if (sess.patientId === patientId) return cId;
      }
      if (consultationStore.activeSession?.patientId === patientId) {
        return consultationStore.activeSession.caseId;
      }
    }
    return `CASE-${Date.now()}`;
  }, [initialCaseId, patientId, consultationStore.sessions, consultationStore.activeSession]);

  const resolvedPatientId = useMemo(() => {
    if (patientId) return patientId;
    const sess = consultationStore.sessions[caseId] || consultationStore.activeSession;
    return sess?.patientId || '';
  }, [patientId, caseId, consultationStore.sessions, consultationStore.activeSession]);

  const defaultTherapistName = useMemo(() => {
    const sess = consultationStore.sessions[caseId] || consultationStore.activeSession;
    return sess?.doctorName || 'Dr. Raj Valaki';
  }, [caseId, consultationStore.sessions, consultationStore.activeSession]);

  // Multi-visit saved protocols list for this patient (across ALL visits/cases)
  const [patientProtocols, setPatientProtocols] = useState<SavedTreatmentProtocolEntry[]>([]);
  const [activeRecordKey, setActiveRecordKey] = useState<string>(caseId);
  const [activeSessions, setActiveSessions] = useState<ProcedureExecutionItem[]>([]);
  const [protocolForm, setProtocolForm] = useState<TreatmentProtocol>(() =>
    createFreshTreatmentProtocol(caseId, resolvedPatientId, defaultTherapistName)
  );

  // Sync / UI status state
  const [syncTick, setSyncTick] = useState<number>(Date.now());
  const [lastSyncTime, setLastSyncTime] = useState<string>('Ready');
  const [isSavingProtocol, setIsSavingProtocol] = useState<boolean>(false);
  const [saveBanner, setSaveBanner] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [showLevel2, setShowLevel2] = useState<boolean>(true);
  const saveDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRecordKeyRef = useRef<string>(activeRecordKey);
  activeRecordKeyRef.current = activeRecordKey;

  // Modals state
  const [cancelModalState, setCancelModalState] = useState<{
    isOpen: boolean;
    procedureId: string | null;
    reason: string;
    customNote: string;
    rescheduledDate: string;
    rate: number;
  }>({
    isOpen: false,
    procedureId: null,
    reason: 'NOT TACKEN - Not avelibal',
    customNote: 'NOT TACKEN - Not avelibal',
    rescheduledDate: formatToDDMMYYYY(new Date(Date.now() + 7 * 86400000)),
    rate: 0
  });

  const [delayModalState, setDelayModalState] = useState<{
    isOpen: boolean;
    procedureId: string | null;
    delayDays: number;
    reason: string;
  }>({
    isOpen: false,
    procedureId: null,
    delayDays: 12,
    reason: 'Client conflict - delay +12 days'
  });

  // Load clinical procedures for Images tab compatibility
  useEffect(() => {
    consultationStore.loadClinicalProcedures(caseId, resolvedPatientId);
  }, [caseId, resolvedPatientId]);

  // Hydrate current case + all historical protocols for this patient from Backend API + Zustand
  useEffect(() => {
    let cancelled = false;

    const collectLocalPatientProtocols = (): SavedTreatmentProtocolEntry[] => {
      const map = new Map<string, SavedTreatmentProtocolEntry>();
      const allSessions = Object.values(consultationStore.sessions || {});
      for (const s of allSessions) {
        if (!s) continue;
        const matchesPatient = resolvedPatientId ? s.patientId === resolvedPatientId : s.caseId === caseId;
        if (!matchesPatient) continue;
        const hasProtocol = Boolean(s.treatmentProtocol?.procedureName || (s.procedures && s.procedures.length > 0));
        if (!hasProtocol) continue;
        const proto: TreatmentProtocol = s.treatmentProtocol
          ? { ...s.treatmentProtocol, startDate: toIsoDateInput(s.treatmentProtocol.startDate) }
          : createFreshTreatmentProtocol(s.caseId, s.patientId, s.doctorName);
        map.set(s.caseId, {
          recordKey: s.caseId,
          caseId: s.caseId,
          patientId: s.patientId || resolvedPatientId,
          protocol: proto,
          sessions: Array.isArray(s.procedures) ? s.procedures : [],
          updatedAt: proto.updatedAt || new Date().toISOString(),
        });
      }
      return Array.from(map.values());
    };

    const hydrate = async () => {
      const localList = collectLocalPatientProtocols();
      const [caseRes, patRes] = await Promise.all([
        treatmentProtocolApi.getByCaseId(caseId).catch(() => null),
        resolvedPatientId ? treatmentProtocolApi.getByPatientId(resolvedPatientId).catch(() => null) : Promise.resolve(null),
      ]);
      if (cancelled) return;

      const mergedMap = new Map<string, SavedTreatmentProtocolEntry>();
      for (const item of localList) {
        mergedMap.set(item.recordKey, item);
      }

      const backendRecords: any[] = [];
      if (patRes?.success && Array.isArray(patRes.data)) {
        backendRecords.push(...patRes.data);
      }
      if (caseRes?.success && caseRes.protocol) {
        backendRecords.push({
          caseId: caseRes.caseId || caseId,
          patientId: caseRes.patientId || resolvedPatientId,
          protocol: caseRes.protocol,
          sessions: Array.isArray(caseRes.sessions) ? caseRes.sessions : [],
          updatedAt: caseRes.updatedAt,
        });
      }

      for (const rec of backendRecords) {
        const rKey = rec.caseId;
        if (!rKey) continue;
        const rawProto = rec.protocol || {};
        const normProto: TreatmentProtocol = {
          ...createFreshTreatmentProtocol(rKey.split('::')[0] || caseId, rec.patientId || resolvedPatientId, defaultTherapistName),
          ...rawProto,
          caseId: rawProto.caseId || rKey.split('::')[0] || caseId,
          patientId: rec.patientId || rawProto.patientId || resolvedPatientId,
          startDate: toIsoDateInput(rawProto.startDate),
          updatedAt: rec.updatedAt || rawProto.updatedAt || new Date().toISOString(),
        };
        const normSessions: ProcedureExecutionItem[] = Array.isArray(rec.sessions) ? rec.sessions : [];
        const existing = mergedMap.get(rKey);
        if (!existing || new Date(normProto.updatedAt || 0).getTime() >= new Date(existing.updatedAt || 0).getTime()) {
          mergedMap.set(rKey, {
            recordKey: rKey,
            caseId: normProto.caseId,
            patientId: normProto.patientId,
            protocol: normProto,
            sessions: normSessions,
            updatedAt: normProto.updatedAt || new Date().toISOString(),
          });
        }
      }

      // Deduplicate mirrored copies of the same protocol across multiple visits (by protocol.id)
      const dedupedByProtoId = new Map<string, SavedTreatmentProtocolEntry>();
      const rawSorted = Array.from(mergedMap.values()).sort(
        (a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
      );
      for (const entry of rawSorted) {
        const pid = entry.protocol?.id && entry.protocol.id !== 'proto-default'
          ? entry.protocol.id
          : entry.recordKey;
        const existing = dedupedByProtoId.get(pid);
        if (!existing) {
          dedupedByProtoId.set(pid, entry);
        } else {
          // Prefer the entry that has more sessions or a more recent update
          const entryDone = entry.sessions.filter(s => s.status === 'Done').length;
          const existDone = existing.sessions.filter(s => s.status === 'Done').length;
          if (entryDone > existDone || (entryDone === existDone && entry.sessions.length > existing.sessions.length)) {
            dedupedByProtoId.set(pid, entry);
          }
        }
      }

      const sortedList = Array.from(dedupedByProtoId.values()).sort(
        (a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
      );
      setPatientProtocols(sortedList);

      // Select protocol to show:
      // 1. Exact record for this visit caseId (if it exists)
      // 2. Otherwise the patient's most recent ongoing (incomplete) protocol from an earlier visit so Visit 2+ continues seamlessly!
      // 3. Otherwise the patient's most recent saved protocol
      // 4. Otherwise a fresh blank protocol for today's visit
      const exactForVisit = sortedList.find(p => p.recordKey === caseId);
      const ongoingFromEarlierVisit = sortedList.find(p =>
        p.sessions.length > 0 && p.sessions.some(s => s.status !== 'Done' && s.status !== 'Cancelled')
      );
      const chosen = exactForVisit || ongoingFromEarlierVisit || sortedList[0] || null;

      if (chosen) {
        setActiveRecordKey(chosen.recordKey);
        setProtocolForm(chosen.protocol);
        setActiveSessions(chosen.sessions);
        // Mirror into current consultationStore caseId so Consent, Billing, and Final Report tabs stay in sync
        consultationStore.setProtocolAndSessions(caseId, chosen.protocol, chosen.sessions);
        setLastSyncTime(new Date(chosen.updatedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
      } else {
        setActiveRecordKey(caseId);
        const fresh = createFreshTreatmentProtocol(caseId, resolvedPatientId, defaultTherapistName);
        setProtocolForm(fresh);
        setActiveSessions([]);
        setLastSyncTime('New Protocol');
      }
    };

    hydrate();
    return () => { cancelled = true; };
  }, [caseId, resolvedPatientId, syncTick]);

  // Unified sessionData view object (used throughout the template below)
  const sessionData = useMemo(() => ({
    protocol: protocolForm,
    procedures: activeSessions,
  }), [protocolForm, activeSessions]);

  // Real-time Cross-Tab BroadcastChannel & Storage Listener
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('doctor_medflow_sync');
        bc.onmessage = (event) => {
          if (event.data?.tabId === CURRENT_TAB_ID) return;
          if (event.data?.key === 'doctor-consultation' || event.data?.key === 'treatment-protocol') {
            setSyncTick(Date.now());
            if (onChanged) onChanged();
          }
        };
      }
    } catch {}

    const handleStorageEvent = (e: StorageEvent) => {
      if (e.key === 'doctor-consultation') {
        setSyncTick(Date.now());
        if (onChanged) onChanged();
      }
    };

    window.addEventListener('storage', handleStorageEvent);

    return () => {
      try { bc?.close(); } catch {}
      window.removeEventListener('storage', handleStorageEvent);
    };
  }, [onChanged]);

  // Persist protocol + sessions to Zustand, patientProtocols list, AND Backend PostgreSQL/API
  const persistProtocolState = useCallback(async (
    recordKey: string,
    nextProtocol: TreatmentProtocol,
    nextSessions: ProcedureExecutionItem[],
    showToastMessage?: string
  ) => {
    const nowIso = new Date().toISOString();
    const stampedProtocol: TreatmentProtocol = {
      ...nextProtocol,
      patientId: nextProtocol.patientId || resolvedPatientId,
      caseId: nextProtocol.caseId || recordKey.split('::')[0] || caseId,
      updatedAt: nowIso,
    };

    // 1. Update local state & patient protocol history list immediately
    setProtocolForm(stampedProtocol);
    setActiveSessions(nextSessions);
    setPatientProtocols(prev => {
      const entry: SavedTreatmentProtocolEntry = {
        recordKey,
        caseId: stampedProtocol.caseId,
        patientId: stampedProtocol.patientId,
        protocol: stampedProtocol,
        sessions: nextSessions,
        updatedAt: nowIso,
      };
      const filtered = prev.filter(p => p.recordKey !== recordKey);
      return [entry, ...filtered];
    });

    // 2. Sync to Zustand Consultation Store (for Consent, Billing, Print Center, Final Report)
    consultationStore.setProtocolAndSessions(caseId, stampedProtocol, nextSessions);
    if (recordKey !== caseId && !recordKey.includes('::')) {
      consultationStore.setProtocolAndSessions(recordKey, stampedProtocol, nextSessions);
    }

    // 3. Persist to Backend API
    setIsSavingProtocol(true);
    try {
      await treatmentProtocolApi.save(recordKey, {
        patientId: stampedProtocol.patientId,
        protocol: stampedProtocol,
        sessions: nextSessions,
      });
      const timeStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setLastSyncTime(`Saved ${timeStr}`);
      if (showToastMessage) {
        setSaveBanner(showToastMessage);
        setTimeout(() => setSaveBanner(prev => (prev === showToastMessage ? null : prev)), 4000);
        addNotification({ type: 'success', message: showToastMessage });
      }
    } catch (err: any) {
      console.warn('[TreatmentProtocol] Backend save warning (saved locally):', err?.message);
      const timeStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      setLastSyncTime(`Saved locally ${timeStr}`);
      if (showToastMessage) {
        setSaveBanner(`${showToastMessage} (local cache)`);
        setTimeout(() => setSaveBanner(null), 4000);
      }
    } finally {
      setIsSavingProtocol(false);
    }

    notifyTabSync('treatment-protocol');
    notifyTabSync('doctor-consultation');
    if (onChanged) onChanged();
  }, [caseId, resolvedPatientId, consultationStore, addNotification, onChanged]);

  // Debounced persist for rapid field keystrokes in cards/spreadsheet
  const scheduleDebouncedPersist = useCallback((
    recordKey: string,
    nextProtocol: TreatmentProtocol,
    nextSessions: ProcedureExecutionItem[]
  ) => {
    if (saveDebounceRef.current) clearTimeout(saveDebounceRef.current);
    saveDebounceRef.current = setTimeout(() => {
      persistProtocolState(recordKey, nextProtocol, nextSessions);
    }, 450);
  }, [persistProtocolState]);

  // Switch between any saved protocol in the patient's multi-visit history
  const handleSelectSavedProtocol = (entry: SavedTreatmentProtocolEntry) => {
    setActiveRecordKey(entry.recordKey);
    setProtocolForm({ ...entry.protocol, startDate: toIsoDateInput(entry.protocol.startDate) });
    setActiveSessions(entry.sessions || []);
    consultationStore.setProtocolAndSessions(caseId, entry.protocol, entry.sessions || []);
    setShowLevel2(true);
    setSaveBanner(`Loaded protocol "${entry.protocol.procedureName || 'Untitled'}" (${entry.caseId})`);
    setTimeout(() => setSaveBanner(null), 3000);
  };

  // Start a NEW protocol while keeping all old protocols & completed visits saved!
  const handleStartNewProtocol = async () => {
    // First make sure current protocol is saved if it has any name or sessions
    if (protocolForm.procedureName.trim() || activeSessions.length > 0) {
      await persistProtocolState(activeRecordKey, protocolForm, activeSessions);
    }
    const newRecordKey = patientProtocols.some(p => p.recordKey === caseId)
      ? `${caseId}::proto-${Date.now()}`
      : caseId;
    const fresh = createFreshTreatmentProtocol(caseId, resolvedPatientId, defaultTherapistName);
    setActiveRecordKey(newRecordKey);
    setProtocolForm(fresh);
    setActiveSessions([]);
    setShowLevel2(true);
    setSaveBanner('Previous protocol preserved in history. Configure your new protocol below and click Auto-Generate or Save.');
    setTimeout(() => setSaveBanner(null), 5000);
  };

  // Manual Save button for protocol configuration + sessions
  const handleSaveProtocolNow = async () => {
    if (!protocolForm.procedureName.trim()) {
      addNotification({ type: 'warning', message: 'Please enter a Procedure / Tech name before saving.' });
      return;
    }
    const count = Math.max(1, Number(protocolForm.totalSessions) || 1);
    const disc = Number(protocolForm.discountPercent) || 0;
    const actual = Number(protocolForm.actualPrice) || 0;
    const after = Math.round(actual * (1 - disc / 100));
    const rate = Math.round(after / count);
    const normalized: TreatmentProtocol = {
      ...protocolForm,
      totalSessions: count,
      discountPercent: disc,
      actualPrice: actual,
      afterDiscountPrice: after,
      total: after,
      ratePerSession: rate,
      billingMode: protocolForm.billingMode || 'session_wise',
    };
    await persistProtocolState(
      activeRecordKey,
      normalized,
      activeSessions,
      `Protocol "${normalized.procedureName}" saved (${activeSessions.length} sessions preserved).`
    );
  };

  // Level 1: Auto-generate future schedule dates (preserving already-Done sessions!)
  const liveCalculatedFutureDates = useMemo(() => {
    const count = Math.max(1, protocolForm.totalSessions || 1);
    const interval = Math.max(1, protocolForm.intervalDays || 20);
    const startStr = protocolForm.startDate || new Date().toISOString().split('T')[0];
    const parsedStart = parseAnyDate(startStr);
    let curr = formatToDDMMYYYY(parsedStart);

    const dates: string[] = [];
    for (let i = 0; i < count; i++) {
      const existingDone = activeSessions[i];
      if (existingDone && (existingDone.status === 'Done' || existingDone.paymentStatus === 'Done' || existingDone.paymentStatus === 'Paid')) {
        const doneDate = existingDone.performanceDate || existingDone.scheduledDate || curr;
        dates.push(doneDate);
        curr = addDaysToFormattedDate(doneDate, interval);
      } else {
        dates.push(curr);
        curr = addDaysToFormattedDate(curr, interval);
      }
    }
    return dates;
  }, [protocolForm.startDate, protocolForm.intervalDays, protocolForm.totalSessions, activeSessions]);

  // Execute Auto-Generate Schedule while PRESERVING all completed/paid sessions from earlier visits
  const handleApplyAutoGeneratedSchedule = async () => {
    const procName = protocolForm.procedureName.trim() || 'Clinical Procedure';
    const existingLockedCount = activeSessions.filter(
      p => p.status === 'Done' || p.paymentStatus === 'Done' || p.paymentStatus === 'Paid'
    ).length;
    const count = Math.max(existingLockedCount, Math.max(1, Number(protocolForm.totalSessions) || 1));
    const interval = Math.max(1, Number(protocolForm.intervalDays) || 20);
    const disc = Number(protocolForm.discountPercent) || 0;
    const actual = Number(protocolForm.actualPrice) || 0;
    const after = Math.round(actual * (1 - disc / 100));
    const rate = Math.round(after / count);
    const bMode = protocolForm.billingMode || 'session_wise';

    const updatedProtocol: TreatmentProtocol = {
      ...protocolForm,
      procedureName: procName,
      totalSessions: count,
      intervalDays: interval,
      discountPercent: disc,
      actualPrice: actual,
      afterDiscountPrice: after,
      total: after,
      ratePerSession: rate,
      billingMode: bMode,
      caseId: protocolForm.caseId || caseId,
      patientId: protocolForm.patientId || resolvedPatientId,
    };

    // Build merged schedule: preserve all Done/Paid sessions, generate/update pending sessions
    const startParsed = parseAnyDate(updatedProtocol.startDate || new Date().toISOString().split('T')[0]);
    let nextDate = formatToDDMMYYYY(startParsed);
    const mergedSessions: ProcedureExecutionItem[] = [];

    for (let i = 1; i <= count; i++) {
      const prev = activeSessions[i - 1];
      const isLocked = Boolean(
        prev && (prev.status === 'Done' || prev.paymentStatus === 'Done' || prev.paymentStatus === 'Paid')
      );
      if (isLocked && prev) {
        mergedSessions.push({
          ...prev,
          sessionNumber: i,
          totalSessions: count,
          sessionsCount: `${i}/${count}`,
          intervalDays: interval,
        });
        const anchor = prev.performanceDate || prev.scheduledDate || nextDate;
        nextDate = addDaysToFormattedDate(anchor, interval);
      } else {
        mergedSessions.push({
          ...(prev || {}),
          id: prev?.id || `proc-${activeRecordKey}-${i}-${Date.now().toString(36)}`,
          caseId: updatedProtocol.caseId,
          patientId: updatedProtocol.patientId,
          procedureName: procName,
          scheduledDate: nextDate,
          performanceDate: prev?.performanceDate || '',
          sessionsCount: `${i}/${count}`,
          sessionNumber: i,
          totalSessions: count,
          therapist: updatedProtocol.therapist || prev?.therapist || defaultTherapistName,
          bodyPart: updatedProtocol.bodyPart || prev?.bodyPart || '',
          intervalDays: interval,
          status: prev?.status === 'Delayed' ? 'Delayed' : 'Pending',
          paymentStatus: prev?.paymentStatus === 'Partially Paid' ? 'Partially Paid' : 'Pending',
          rate,
          price: rate,
          skinType: prev?.skinType ?? '',
          unit: prev?.unit ?? '',
          power: prev?.power ?? '',
          waveLength: prev?.waveLength ?? '',
          pulseDuration: prev?.pulseDuration ?? '',
          spotSize: prev?.spotSize ?? '',
          pulseImpulse: prev?.pulseImpulse ?? '',
          thickness: prev?.thickness ?? '',
          density: prev?.density ?? '',
          dotDensity: prev?.dotDensity ?? '',
          shotsFired: prev?.shotsFired ?? '',
          remark: prev?.remark || `Session ${i} scheduled (${interval}d interval).`,
        });
        nextDate = addDaysToFormattedDate(nextDate, interval);
      }
    }

    consultationStore.updateBilling({ procedureBillingMode: bMode });
    setShowLevel2(true);

    const preservedMsg = existingLockedCount > 0
      ? ` (${existingLockedCount} completed session${existingLockedCount > 1 ? 's' : ''} preserved)`
      : '';
    await persistProtocolState(
      activeRecordKey,
      updatedProtocol,
      mergedSessions,
      `Schedule updated & saved: ${count} session(s) for "${procName}"${preservedMsg}.`
    );

    setTimeout(() => {
      const el = document.getElementById('level-2-execution-section');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 150);
  };

  // Add a single extra session without touching any existing completed/pending sessions
  const [isAddingSession, setIsAddingSession] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const handleAddNewSession = async () => {
    if (isAddingSession) return;
    setIsAddingSession(true);
    setSessionError(null);
    try {
      const procedureName = protocolForm.procedureName.trim() || 'Clinical Procedure';
      const nextNum = activeSessions.length + 1;
      const interval = Math.max(1, protocolForm.intervalDays || 20);
      const lastSession = activeSessions[activeSessions.length - 1];
      const nextDate = lastSession
        ? addDaysToFormattedDate(lastSession.performanceDate || lastSession.scheduledDate || formatToDDMMYYYY(new Date()), interval)
        : formatToDDMMYYYY(parseAnyDate(protocolForm.startDate || new Date().toISOString().split('T')[0]));
      const rate = Number(protocolForm.ratePerSession) || (protocolForm.total ? Math.round(protocolForm.total / nextNum) : 0);

      const newItem: ProcedureExecutionItem = {
        id: `proc-${activeRecordKey}-${nextNum}-${Date.now().toString(36)}`,
        caseId: protocolForm.caseId || caseId,
        patientId: protocolForm.patientId || resolvedPatientId,
        procedureName,
        scheduledDate: nextDate,
        performanceDate: '',
        sessionsCount: `${nextNum}/${nextNum}`,
        sessionNumber: nextNum,
        totalSessions: nextNum,
        therapist: protocolForm.therapist || defaultTherapistName,
        bodyPart: protocolForm.bodyPart || '',
        intervalDays: interval,
        status: 'Pending',
        paymentStatus: 'Pending',
        rate,
        price: rate,
        remark: `Session ${nextNum} scheduled.`,
      };

      const updatedSessions = [...activeSessions, newItem].map((item, idx, arr) => ({
        ...item,
        sessionNumber: idx + 1,
        totalSessions: arr.length,
        sessionsCount: `${idx + 1}/${arr.length}`,
      }));

      const updatedProtocol: TreatmentProtocol = {
        ...protocolForm,
        procedureName,
        totalSessions: Math.max(protocolForm.totalSessions || 0, updatedSessions.length),
      };

      await persistProtocolState(
        activeRecordKey,
        updatedProtocol,
        updatedSessions,
        `Session ${nextNum} added & saved to "${procedureName}".`
      );

      // Mirror into clinicalProcedures in background so Images tab stays aligned
      try {
        const activeSess = consultationStore.sessions[caseId] || consultationStore.activeSession;
        const clinProcs = activeSess?.clinicalProcedures || [];
        let targetProc = clinProcs.find(p => p.name.toLowerCase() === procedureName.toLowerCase());
        if (!targetProc) {
          targetProc = await consultationStore.createClinicalProcedure(caseId, {
            name: procedureName,
            therapist: updatedProtocol.therapist || defaultTherapistName,
            bodyPart: updatedProtocol.bodyPart || '',
            category: 'Clinical Procedure'
          });
        } else {
          await consultationStore.createClinicalSession(caseId, targetProc.id, {
            sessionNumber: nextNum,
            date: nextDate,
            therapist: updatedProtocol.therapist || defaultTherapistName,
            bodyPart: updatedProtocol.bodyPart || '',
            status: 'Pending'
          });
        }
      } catch {}
    } catch (err: any) {
      console.error('Failed to create session in Procedure Tab:', err);
      const msg = `Failed to create session: ${err?.message || 'Server error'}`;
      setSessionError(msg);
      addNotification({ type: 'danger', message: msg });
    } finally {
      setIsAddingSession(false);
    }
  };

  // Helper: cascade downstream unexecuted session dates when a session is marked Done or has performanceDate updated
  const applySessionUpdate = (
    list: ProcedureExecutionItem[],
    procedureId: string,
    updates: Partial<ProcedureExecutionItem>
  ): ProcedureExecutionItem[] => {
    const next = [...list];
    const idx = next.findIndex(p => p.id === procedureId);
    if (idx === -1) return next;

    const oldProc = next[idx];
    next[idx] = { ...oldProc, ...updates };

    if (updates.status === 'Done' || updates.performanceDate) {
      const perfDateStr = updates.performanceDate || oldProc.performanceDate || formatToDDMMYYYY(new Date());
      let prevDate = perfDateStr;
      for (let i = idx + 1; i < next.length; i++) {
        if (next[i].status !== 'Done' && next[i].status !== 'Cancelled') {
          const interval = next[i].intervalDays || protocolForm.intervalDays || 20;
          const newSchedDate = addDaysToFormattedDate(prevDate, interval);
          next[i] = {
            ...next[i],
            scheduledDate: newSchedDate,
          };
          prevDate = newSchedDate;
        } else {
          prevDate = next[i].performanceDate || next[i].scheduledDate;
        }
      }
    }
    return next;
  };

  // Modify any session field directly (cards or 22-col spreadsheet) with auto-save to backend
  const handleSessionFieldChange = (procedureId: string, updates: Partial<ProcedureExecutionItem>) => {
    const nextSessions = applySessionUpdate(activeSessions, procedureId, updates);
    setActiveSessions(nextSessions);
    consultationStore.setProtocolAndSessions(caseId, protocolForm, nextSessions);
    scheduleDebouncedPersist(activeRecordKey, protocolForm, nextSessions);
  };

  // Delay +12 Days Cascade Action
  const handleExecuteDelay12Days = async (procedureId: string, delayDays: number = 12, reason?: string) => {
    const next = [...activeSessions];
    const idx = next.findIndex(p => p.id === procedureId);
    if (idx === -1) return;

    const target = next[idx];
    const oldDate = target.scheduledDate || formatToDDMMYYYY(new Date());
    const newTargetDate = addDaysToFormattedDate(oldDate, delayDays);

    next[idx] = {
      ...target,
      status: 'Delayed',
      scheduledDate: newTargetDate,
      remark: reason || `Delayed by +${delayDays} days (shifted from ${oldDate})`,
    };

    for (let i = idx + 1; i < next.length; i++) {
      if (next[i].status !== 'Done' && next[i].status !== 'Cancelled') {
        next[i] = {
          ...next[i],
          scheduledDate: addDaysToFormattedDate(next[i].scheduledDate || newTargetDate, delayDays),
        };
      }
    }

    const sessionNum = target.sessionNumber || (idx + 1);
    await persistProtocolState(
      activeRecordKey,
      protocolForm,
      next,
      `Session ${sessionNum} delayed by +${delayDays}d — downstream pending dates shifted & saved.`
    );
  };

  // Mark Session Done Action (records which visit caseId executed it & recalculates future visits)
  const handleMarkSessionDone = async (procedureId: string) => {
    const todayFormatted = formatToDDMMYYYY(new Date());
    const existing = activeSessions.find(p => p.id === procedureId);
    const updates: Partial<ProcedureExecutionItem> = {
      status: 'Done',
      performanceDate: todayFormatted,
      performedInCaseId: caseId,
      paymentStatus: protocolForm.billingMode === 'full_package' ? 'Paid' : 'Done',
      completedInClinic: true,
      remark: existing?.remark && !existing.remark.includes('scheduled')
        ? existing.remark
        : `Session executed on ${todayFormatted} (Visit ${caseId}).`
    };
    const nextSessions = applySessionUpdate(activeSessions, procedureId, updates);
    const allDone = nextSessions.length > 0 && nextSessions.every(s => s.status === 'Done' || s.status === 'Cancelled');
    const nextProtocol: TreatmentProtocol = {
      ...protocolForm,
      status: allDone ? 'COMPLETED' : 'ACTIVE',
    };

    await persistProtocolState(
      activeRecordKey,
      nextProtocol,
      nextSessions,
      `Session ${existing?.sessionNumber || ''} marked Done (${todayFormatted}) & saved to patient history.`
    );
  };

  // Cancel / Reschedule Session with Reason Action
  const handleConfirmCancelSession = async () => {
    if (!cancelModalState.procedureId) return;
    const isReschedule = cancelModalState.reason.toLowerCase().includes('f/u date') || cancelModalState.reason.toLowerCase().includes('reschedule');

    const updates: Partial<ProcedureExecutionItem> = {
      status: isReschedule ? 'Delayed' : 'Cancelled',
      paymentStatus: isReschedule ? 'Pending' : 'Cancelled',
      scheduledDate: (isReschedule && cancelModalState.rescheduledDate) ? cancelModalState.rescheduledDate : undefined,
      rate: cancelModalState.rate,
      price: cancelModalState.rate,
      remark: cancelModalState.customNote || cancelModalState.reason
    };

    const nextSessions = applySessionUpdate(activeSessions, cancelModalState.procedureId, updates);
    setCancelModalState(s => ({ ...s, isOpen: false }));

    await persistProtocolState(
      activeRecordKey,
      protocolForm,
      nextSessions,
      isReschedule
        ? `Session rescheduled to ${cancelModalState.rescheduledDate} & saved.`
        : `Session cancellation recorded (${cancelModalState.reason}) & saved.`
    );
  };

  return (
    <div style={{
      background: '#FFFFFF',
      borderRadius: 12,
      border: '1.5px solid #0284C7',
      boxShadow: '0 4px 20px rgba(2, 132, 199, 0.08)',
      overflow: 'hidden',
      marginBottom: 24,
      width: '100%',
      maxWidth: '100%',
      minWidth: 0,
      boxSizing: 'border-box'
    }}>
      {/* Synchronization Status Bar */}
      <div style={{
        background: 'linear-gradient(90deg, #0369A1 0%, #0284C7 50%, #0369A1 100%)',
        padding: '10px 18px',
        color: '#FFFFFF',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 10
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13.5, fontWeight: 800, letterSpacing: 0.2 }}>
            Treatment Protocol &amp; Sessions
          </span>
          {activeRecordKey !== caseId && (
            <span style={{
              fontSize: 11, fontWeight: 800, background: 'rgba(255,255,255,0.2)',
              color: '#FFFFFF', padding: '2px 9px', borderRadius: 999
            }}>
              Continuing from {protocolForm.caseId || activeRecordKey.split('::')[0]}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleSaveProtocolNow}
            disabled={isSavingProtocol}
            className="btn btn-sm"
            style={{
              background: '#10B981',
              color: '#FFFFFF',
              border: 'none',
              fontWeight: 800,
              fontSize: 11.5,
              padding: '4px 11px',
              borderRadius: 6,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              cursor: isSavingProtocol ? 'not-allowed' : 'pointer'
            }}
          >
            <Save size={13} /> {isSavingProtocol ? 'Saving...' : 'Save Protocol'}
          </button>
          <button
            type="button"
            onClick={handleStartNewProtocol}
            className="btn btn-sm"
            style={{
              background: 'rgba(255,255,255,0.16)',
              color: '#FFFFFF',
              border: '1px solid rgba(255,255,255,0.4)',
              fontWeight: 800,
              fontSize: 11.5,
              padding: '4px 11px',
              borderRadius: 6,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              cursor: 'pointer'
            }}
            title="Keep current protocol and all completed sessions saved in history, and start a fresh protocol"
          >
            <Plus size={13} /> New Protocol (Keep Old)
          </button>
          <span style={{ fontSize: 11, color: '#E0F2FE', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <RefreshCw size={12} /> {lastSyncTime}
          </span>
        </div>
      </div>

      {/* Multi-Visit Saved Protocols History Strip */}
      {patientProtocols.length > 0 && (
        <div style={{
          padding: '10px 18px',
          background: '#EFF6FF',
          borderBottom: '1px solid #BFDBFE',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap'
        }}>
          <span style={{
            fontSize: 11.5,
            fontWeight: 800,
            color: '#1E40AF',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            marginRight: 4
          }}>
            <History size={14} /> Saved Protocols ({patientProtocols.length}):
          </span>
          {patientProtocols.map((entry) => {
            const isSelected = entry.recordKey === activeRecordKey;
            const doneCount = (entry.sessions || []).filter(s => s.status === 'Done').length;
            const totalCount = entry.sessions?.length || entry.protocol.totalSessions || 0;
            const isCompleted = totalCount > 0 && doneCount >= totalCount;
            return (
              <button
                key={entry.recordKey}
                type="button"
                onClick={() => handleSelectSavedProtocol(entry)}
                style={{
                  border: isSelected ? '1.5px solid #0369A1' : '1px solid #CBD5E1',
                  background: isSelected ? '#0369A1' : '#FFFFFF',
                  color: isSelected ? '#FFFFFF' : '#0F172A',
                  borderRadius: 8,
                  padding: '5px 11px',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  boxShadow: isSelected ? '0 2px 6px rgba(3, 105, 161, 0.25)' : 'none'
                }}
              >
                <span>{entry.protocol.procedureName || 'Untitled Protocol'}</span>
                <span style={{
                  fontSize: 10.5,
                  fontWeight: 800,
                  padding: '1px 6px',
                  borderRadius: 999,
                  background: isSelected ? 'rgba(255,255,255,0.22)' : (isCompleted ? '#DCFCE7' : '#FEF3C7'),
                  color: isSelected ? '#FFFFFF' : (isCompleted ? '#15803D' : '#B45309')
                }}>
                  {doneCount}/{totalCount} Done
                </span>
                <span style={{ fontSize: 10, opacity: isSelected ? 0.85 : 0.65, fontFamily: 'monospace' }}>
                  {entry.caseId}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Live Inline Save / Status Confirmation Banner */}
      {saveBanner && (
        <div
          role="status"
          style={{
            padding: '8px 18px',
            background: '#ECFDF5',
            borderBottom: '1px solid #A7F3D0',
            color: '#065F46',
            fontSize: 12,
            fontWeight: 800,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={15} color="#059669" /> {saveBanner}
          </span>
          <button
            type="button"
            onClick={() => setSaveBanner(null)}
            style={{ background: 'none', border: 'none', color: '#065F46', cursor: 'pointer', padding: 2 }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* ============================================================ */}
      {/* LEVEL 1: TREATMENT PROTOCOL */}
      {/* ============================================================ */}
      <div style={{ padding: '16px 20px', background: '#F8FAFC', borderBottom: '1.5px solid #E2E8F0', width: '100%', maxWidth: '100%', minWidth: 0, boxSizing: 'border-box' }}>
        
        {/* Protocol Control Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10, width: '100%', maxWidth: '100%', minWidth: 0 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 8 }}>
              Protocol Configuration ({protocolForm.totalSessions} Sessions)
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleApplyAutoGeneratedSchedule}
              className="btn btn-sm"
              style={{
                background: '#F59E0B',
                color: '#FFFFFF',
                border: 'none',
                fontWeight: 900,
                fontSize: 12,
                padding: '7px 15px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                borderRadius: 7,
                boxShadow: '0 2px 8px rgba(245, 158, 11, 0.4)',
                cursor: 'pointer'
              }}
              title="Recalculate and update the sessions schedule from first session date"
            >
              <Zap size={14} /> ⚡ Auto-Generate Schedule
            </button>
          </div>
        </div>

        {/* Level 1 Grid: All Directly Writable Fields */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))',
          gap: 12,
          alignItems: 'flex-end',
          background: '#FFFFFF',
          padding: '14px 16px',
          borderRadius: 8,
          border: '1px solid #CBD5E1'
        }}>
          {/* 1. Treatment / Procedure */}
          <div style={{ minWidth: 0 }}>
            <label style={{ fontSize: 11, fontWeight: 800, color: '#334155', display: 'block', marginBottom: 4 }}>
              Procedure / Tech *
            </label>
            <input
              type="text"
              className="form-input"
              value={protocolForm.procedureName}
              onChange={e => setProtocolForm({ ...protocolForm, procedureName: e.target.value })}
              placeholder="HAIR REMOVAL - DIODE"
              style={{ fontSize: 12, fontWeight: 800, height: 36, color: '#0369A1' }}
            />
          </div>

          {/* 2. First Session Date */}
          <div>
            <label style={{ fontSize: 11, fontWeight: 800, color: '#334155', display: 'block', marginBottom: 4 }}>
              First Session Date *
            </label>
            <input
              type="date"
              className="form-input"
              value={toIsoDateInput(protocolForm.startDate)}
              onChange={e => setProtocolForm({ ...protocolForm, startDate: e.target.value })}
              style={{ fontSize: 12, fontWeight: 800, height: 36, fontFamily: 'monospace' }}
            />
          </div>

          {/* 3. Number of Sessions */}
          <div style={{ maxWidth: 110 }}>
            <label style={{ fontSize: 11, fontWeight: 800, color: '#334155', display: 'block', marginBottom: 4 }}>
              Sessions *
            </label>
            <input
              type="number"
              min={1}
              max={16}
              className="form-input"
              value={protocolForm.totalSessions}
              onChange={e => {
                const count = parseInt(e.target.value) || 1;
                const after = protocolForm.afterDiscountPrice || 9000;
                setProtocolForm({
                  ...protocolForm,
                  totalSessions: count,
                  ratePerSession: Math.round(after / count)
                });
              }}
              style={{ fontSize: 12.5, fontWeight: 900, textAlign: 'center', height: 36 }}
            />
          </div>

          {/* 4. Follow-Up Interval Days */}
          <div style={{ maxWidth: 110 }}>
            <label style={{ fontSize: 11, fontWeight: 800, color: '#334155', display: 'block', marginBottom: 4 }}>
              Interval (Days) *
            </label>
            <input
              type="number"
              min={1}
              className="form-input"
              value={protocolForm.intervalDays}
              onChange={e => {
                const days = parseInt(e.target.value) || 1;
                setProtocolForm({ ...protocolForm, intervalDays: days });
              }}
              style={{ fontSize: 12.5, fontWeight: 900, textAlign: 'center', height: 36, color: '#0369A1' }}
            />
          </div>

          {/* 5. Therapist / By */}
          <div>
            <label style={{ fontSize: 11, fontWeight: 800, color: '#334155', display: 'block', marginBottom: 4 }}>
              Therapist / By *
            </label>
            <input
              type="text"
              className="form-input"
              value={protocolForm.therapist}
              onChange={e => setProtocolForm({ ...protocolForm, therapist: e.target.value })}
              placeholder="Dr Valaki"
              style={{ fontSize: 12, fontWeight: 700, height: 36 }}
            />
          </div>

          {/* 6. Body Part */}
          <div>
            <label style={{ fontSize: 11, fontWeight: 800, color: '#334155', display: 'block', marginBottom: 4 }}>
              Body Part *
            </label>
            <input
              type="text"
              className="form-input"
              value={protocolForm.bodyPart}
              onChange={e => setProtocolForm({ ...protocolForm, bodyPart: e.target.value })}
              placeholder="FACE"
              style={{ fontSize: 12, fontWeight: 800, height: 36, color: '#0369A1' }}
            />
          </div>

          {/* 7. Actual Price */}
          <div>
            <label style={{ fontSize: 11, fontWeight: 800, color: '#334155', display: 'block', marginBottom: 4 }}>
              Actual Price (₹)
            </label>
            <input
              type="number"
              className="form-input"
              value={protocolForm.actualPrice}
              onChange={e => {
                const val = parseFloat(e.target.value) || 0;
                const disc = protocolForm.discountPercent || 0;
                const after = Math.round(val * (1 - disc / 100));
                const rate = Math.round(after / Math.max(1, protocolForm.totalSessions));
                setProtocolForm({
                  ...protocolForm,
                  actualPrice: val,
                  afterDiscountPrice: after,
                  total: after,
                  ratePerSession: rate
                });
              }}
              style={{ fontSize: 12.5, fontWeight: 900, height: 36 }}
            />
          </div>

          {/* 8. Discount % */}
          <div style={{ maxWidth: 95 }}>
            <label style={{ fontSize: 11, fontWeight: 800, color: '#DC2626', display: 'block', marginBottom: 4 }}>
              Discount %
            </label>
            <input
              type="number"
              min={0}
              max={100}
              className="form-input"
              value={protocolForm.discountPercent}
              onChange={e => {
                const disc = parseFloat(e.target.value) || 0;
                const after = Math.round(protocolForm.actualPrice * (1 - disc / 100));
                const rate = Math.round(after / Math.max(1, protocolForm.totalSessions));
                setProtocolForm({
                  ...protocolForm,
                  discountPercent: disc,
                  afterDiscountPrice: after,
                  total: after,
                  ratePerSession: rate
                });
              }}
              style={{ fontSize: 12.5, fontWeight: 900, textAlign: 'center', height: 36, color: '#DC2626' }}
            />
          </div>

          {/* 9. After-Discount Amount */}
          <div>
            <label style={{ fontSize: 11, fontWeight: 800, color: '#0369A1', display: 'block', marginBottom: 4 }}>
              After Discount
            </label>
            <div style={{ height: 36, display: 'flex', alignItems: 'center', fontWeight: 900, color: '#0369A1', fontSize: 13, background: '#F0F9FF', padding: '0 10px', borderRadius: 6, border: '1.5px solid #BAE6FD' }}>
              ₹{protocolForm.afterDiscountPrice?.toLocaleString('en-IN') || 0}
            </div>
          </div>

          {/* 10. Total */}
          <div>
            <label style={{ fontSize: 11, fontWeight: 800, color: '#059669', display: 'block', marginBottom: 4 }}>
              Total (₹)
            </label>
            <div style={{ height: 36, display: 'flex', alignItems: 'center', fontWeight: 900, color: '#059669', fontSize: 13.5, background: '#ECFDF5', padding: '0 10px', borderRadius: 6, border: '1.5px solid #A7F3D0' }}>
              ₹{protocolForm.total?.toLocaleString('en-IN') || 0}
            </div>
          </div>

          {/* 11. Payment / Billing Collection Mode */}
          <div className="protocol-billing-mode-col" style={{ gridColumn: '1 / -1', minWidth: 0 }}>
            <label style={{ fontSize: 11, fontWeight: 800, color: '#1E293B', display: 'block', marginBottom: 4 }}>
              Billing / Payment Mode *
            </label>
            <div className="protocol-billing-toggle" style={{ display: 'flex', flexWrap: 'wrap', gap: 4, minHeight: 38, maxWidth: 440, width: '100%', background: '#F1F5F9', padding: 4, borderRadius: 8, border: '1px solid #CBD5E1', boxSizing: 'border-box' }}>
              <button
                type="button"
                onClick={() => setProtocolForm({ ...protocolForm, billingMode: 'session_wise' })}
                style={{
                  flex: '1 1 160px',
                  minWidth: 0,
                  border: 'none',
                  borderRadius: 6,
                  padding: '7px 12px',
                  fontSize: 11.5,
                  fontWeight: 800,
                  lineHeight: 1.25,
                  whiteSpace: 'nowrap',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                  cursor: 'pointer',
                  background: (protocolForm.billingMode ?? 'session_wise') === 'session_wise' ? '#0369A1' : 'transparent',
                  color: (protocolForm.billingMode ?? 'session_wise') === 'session_wise' ? '#FFFFFF' : '#475569',
                  boxShadow: (protocolForm.billingMode ?? 'session_wise') === 'session_wise' ? '0 1px 4px rgba(3, 105, 161, 0.3)' : 'none',
                  transition: 'all 0.15s ease'
                }}
                title="Charge only for today's completed session. Remaining sessions paid at future visits."
              >
                ⚡ Session-Wise (₹{(protocolForm.ratePerSession || Math.round((protocolForm.afterDiscountPrice || 0) / Math.max(1, protocolForm.totalSessions))).toLocaleString('en-IN')})
              </button>
              <button
                type="button"
                onClick={() => setProtocolForm({ ...protocolForm, billingMode: 'full_package' })}
                style={{
                  flex: '1 1 160px',
                  minWidth: 0,
                  border: 'none',
                  borderRadius: 6,
                  padding: '7px 12px',
                  fontSize: 11.5,
                  fontWeight: 800,
                  lineHeight: 1.25,
                  whiteSpace: 'nowrap',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                  cursor: 'pointer',
                  background: protocolForm.billingMode === 'full_package' ? '#059669' : 'transparent',
                  color: protocolForm.billingMode === 'full_package' ? '#FFFFFF' : '#475569',
                  boxShadow: protocolForm.billingMode === 'full_package' ? '0 1px 4px rgba(5, 150, 105, 0.3)' : 'none',
                  transition: 'all 0.15s ease'
                }}
                title="Charge full protocol package upfront today"
              >
                📦 Full Package (₹{(protocolForm.total || 0).toLocaleString('en-IN')})
              </button>
            </div>
          </div>
        </div>

        {/* Pre & Post Procedure Clinical Instructions */}
        <div style={{ marginTop: 12, background: '#FFFFFF', padding: '12px 14px', borderRadius: 8, border: '1px solid #CBD5E1' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <label style={{ fontSize: 11.5, fontWeight: 800, color: '#0369A1', display: 'flex', alignItems: 'center', gap: 6, margin: 0 }}>
              <Sparkles size={14} color="#0284C7" />
              Note (Pre &amp; Post Procedure Clinical Instructions)
            </label>
          </div>
          <textarea
            className="form-input"
            rows={2}
            value={protocolForm.note || ''}
            onChange={e => setProtocolForm({ ...protocolForm, note: e.target.value })}
            placeholder="Pre & post procedure clinical instructions..."
            style={{ fontSize: 12, lineHeight: 1.45, borderRadius: 6, resize: 'vertical', minHeight: 48 }}
          />
        </div>

        {/* Live Auto-Generated Schedule Flowchart Ribbon */}
        <div style={{
          marginTop: 12,
          padding: '10px 14px',
          background: 'linear-gradient(180deg, #F0F9FF 0%, #E0F2FE 100%)',
          borderRadius: 8,
          border: '1px solid #BAE6FD',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          fontSize: 12,
          width: '100%',
          maxWidth: '100%',
          minWidth: 0,
          boxSizing: 'border-box'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#0369A1', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800, color: '#0C4A6E' }}>
              <Clock size={15} color="#0284C7" />
              <span>Live Recalculated Schedule:</span>
            </div>
            <span style={{ fontFamily: 'monospace', fontWeight: 800, color: '#0369A1', background: '#FFFFFF', padding: '3px 8px', borderRadius: 5, border: '1px solid #BAE6FD' }}>
              Interval: {protocolForm.intervalDays} Days
            </span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
              {liveCalculatedFutureDates.map((dateStr, i) => {
                const existingSess = activeSessions[i];
                const isDoneSess = existingSess?.status === 'Done';
                const firstPendingIdx = activeSessions.findIndex(s => s.status !== 'Done' && s.status !== 'Cancelled');
                const isNextSess = activeSessions.length > 0 ? i === firstPendingIdx : i === 0;
                return (
                  <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    {i > 0 && <span style={{ color: '#0284C7', fontWeight: 900 }}>→</span>}
                    <span style={{
                      background: isDoneSess ? '#DCFCE7' : isNextSess ? '#DBEAFE' : '#FFFFFF',
                      color: isDoneSess ? '#15803D' : isNextSess ? '#0369A1' : '#0F172A',
                      fontWeight: 800,
                      fontFamily: 'monospace',
                      padding: '3px 9px',
                      borderRadius: 5,
                      border: isDoneSess ? '1.5px solid #86EFAC' : isNextSess ? '1.5px solid #38BDF8' : '1px solid #CBD5E1',
                      fontSize: 11.5
                    }}>
                      {isDoneSess ? '✓ ' : isNextSess ? '→ ' : ''}Session {i + 1}: {dateStr}
                    </span>
                  </span>
                );
              })}
            </div>
          </div>

          <span className="badge" style={{
            background: (protocolForm.billingMode ?? 'session_wise') === 'session_wise' ? '#0284C7' : '#059669',
            color: '#FFFFFF',
            fontSize: 11,
            fontWeight: 800,
            padding: '5px 10px'
          }}>
            {(protocolForm.billingMode ?? 'session_wise') === 'session_wise'
              ? `⚡ Session-Wise: ₹${(protocolForm.ratePerSession || Math.round((protocolForm.afterDiscountPrice || 0) / Math.max(1, protocolForm.totalSessions))).toLocaleString('en-IN')} / session`
              : `📦 Full Package: ₹${(protocolForm.total || 0).toLocaleString('en-IN')} Upfront (All ${protocolForm.totalSessions} Sessions)`}
          </span>
        </div>

        {/* Highlighted Primary Action Spotlight: ✓ Done — Auto Upgrade Schedule */}
        {(() => {
          const doneCount = activeSessions.filter(s => s.status === 'Done').length;
          const needsInitialBuild = activeSessions.length === 0;
          return (
            <div style={{
              marginTop: 12,
              padding: '12px 16px',
              borderRadius: 10,
              background: 'linear-gradient(135deg, #ECFDF5 0%, #F0FDFA 50%, #EFF6FF 100%)',
              border: '2px solid #10B981',
              boxShadow: '0 4px 16px rgba(16, 185, 129, 0.14)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: '#10B981',
                  boxShadow: '0 0 0 4px rgba(16, 185, 129, 0.25)',
                  flexShrink: 0,
                  animation: needsInitialBuild ? 'pulse 1.5s infinite' : undefined
                }} />
                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 900, color: '#065F46' }}>
                    {needsInitialBuild
                      ? `Confirm & Create ${protocolForm.totalSessions} Scheduled Session${protocolForm.totalSessions > 1 ? 's' : ''}`
                      : `Schedule Upgrade Ready (${doneCount}/${activeSessions.length} Completed Preserved)`}
                  </div>
                  <div style={{ fontSize: 11.5, color: '#047857', marginTop: 1 }}>
                    {needsInitialBuild
                      ? 'Saves protocol to patient history and unlocks session cards below.'
                      : 'Updates pending dates & pricing automatically while keeping all completed visits locked.'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleApplyAutoGeneratedSchedule}
                style={{
                  background: 'linear-gradient(135deg, #059669 0%, #0D9488 55%, #0284C7 100%)',
                  color: '#FFFFFF',
                  border: '1.5px solid rgba(255, 255, 255, 0.35)',
                  fontWeight: 900,
                  fontSize: 13.5,
                  letterSpacing: '0.01em',
                  padding: '10px 22px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  borderRadius: 10,
                  boxShadow: '0 0 0 3px rgba(16, 185, 129, 0.22), 0 8px 20px rgba(5, 150, 105, 0.35)',
                  cursor: 'pointer',
                  transition: 'transform 0.15s ease, box-shadow 0.15s ease'
                }}
              >
                <Sparkles size={16} />
                <span>✓ Done — Auto Upgrade Schedule</span>
                <span style={{
                  background: 'rgba(255, 255, 255, 0.22)',
                  padding: '2px 8px',
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 900
                }}>
                  {protocolForm.totalSessions} Sessions
                </span>
              </button>
            </div>
          );
        })()}
      </div>

      {/* ============================================================ */}
      {/* LEVEL 2: SESSION EXECUTION (Unlocked when schedule is confirmed) */}
      {/* ============================================================ */}
      {showLevel2 && (
        <div id="level-2-execution-section" style={{ padding: '18px 20px', background: '#FFFFFF', width: '100%', maxWidth: '100%', minWidth: 0, boxSizing: 'border-box' }}>
          {/* Header & View Switcher */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10, width: '100%', maxWidth: '100%', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h3 style={{ fontSize: 15, fontWeight: 800, color: '#0F172A', margin: 0 }}>
                Sessions ({sessionData.procedures.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowLevel2(false)}
                className="btn btn-ghost btn-sm"
                style={{ fontSize: 11.5, color: '#64748B', fontWeight: 700, padding: '3px 9px', border: '1px solid #CBD5E1', borderRadius: 6 }}
              >
                Edit Protocol
              </button>
              <button
                type="button"
                id="btn-treatment-add-session"
                onClick={handleAddNewSession}
                disabled={isAddingSession}
                className="btn btn-sm"
                style={{
                  background: '#036d92',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: 12,
                  padding: '5px 14px',
                  borderRadius: 6,
                  border: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  cursor: isAddingSession ? 'not-allowed' : 'pointer',
                  opacity: isAddingSession ? 0.7 : 1
                }}
                title="Add new session to this clinical procedure"
              >
                <Plus size={14} strokeWidth={2.5} />
                <span>{isAddingSession ? 'Adding Session...' : `+ Add Session ${sessionData.procedures.length + 1}`}</span>
              </button>
            </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ display: 'inline-flex', background: '#F1F5F9', padding: 3, borderRadius: 8, border: '1px solid #CBD5E1' }}>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                style={{
                  border: 'none',
                  background: viewMode === 'cards' ? '#0369A1' : 'transparent',
                  color: viewMode === 'cards' ? '#FFFFFF' : '#475569',
                  fontSize: 11.5,
                  fontWeight: 800,
                  padding: '5px 12px',
                  borderRadius: 6,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5
                }}
              >
                <LayoutGrid size={13} /> Full Session Cards
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                style={{
                  border: 'none',
                  background: viewMode === 'table' ? '#0369A1' : 'transparent',
                  color: viewMode === 'table' ? '#FFFFFF' : '#475569',
                  fontSize: 11.5,
                  fontWeight: 800,
                  padding: '5px 12px',
                  borderRadius: 6,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5
                }}
              >
                <List size={13} /> 22-Col Spreadsheet
              </button>
            </div>
          </div>
        </div>

        {/* ============================================================ */}
        {/* VIEW 1: FULL SESSION CARDS */}
        {/* ============================================================ */}
        {viewMode === 'cards' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {sessionError && (
              <div
                className="session-error-banner"
                data-testid="session-error-banner"
                style={{
                  padding: '10px 14px',
                  background: '#FEE2E2',
                  border: '1.5px solid #FCA5A5',
                  borderRadius: 8,
                  color: '#991B1B',
                  fontSize: 12.5,
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8
                }}
              >
                <AlertCircle size={16} />
                <span>{sessionError}</span>
              </div>
            )}
            {sessionData.procedures.length === 0 && (
              <div style={{
                padding: '22px 18px',
                borderRadius: 10,
                border: '1.5px dashed #CBD5E1',
                background: '#F8FAFC',
                textAlign: 'center',
                color: '#475569',
                fontSize: 13
              }}>
                <div style={{ fontWeight: 800, color: '#0F172A', marginBottom: 4 }}>
                  No sessions created for this protocol yet
                </div>
                <div style={{ fontSize: 12, color: '#64748B' }}>
                  Fill in the protocol details above and click <strong>⚡ Auto-Generate Schedule</strong> (or <strong>+ Add Session 1</strong>) to create and save sessions. Completed sessions are always preserved across future visits.
                </div>
              </div>
            )}
            {sessionData.procedures.map((session, idx) => {
              const isDone = session.status === 'Done';
              const isConfirmed = session.status === 'Confirmed';
              const isDelayed = session.status === 'Delayed';
              const isCancelled = session.status === 'Cancelled';
              const firstPendingIdx = sessionData.procedures.findIndex(p => p.status !== 'Done' && p.status !== 'Cancelled');
              const hasEarlierDone = sessionData.procedures.some(p => p.status === 'Done');
              const isNextDueVisit = hasEarlierDone && idx === firstPendingIdx;

              const cardBorder = isDone ? '#86EFAC' : isNextDueVisit ? '#0284C7' : isConfirmed ? '#7DD3FC' : isDelayed ? '#FDE047' : isCancelled ? '#FCA5A5' : '#CBD5E1';
              const headerBg = isDone ? 'linear-gradient(180deg, #F0FDF4 0%, #DCFCE7 100%)' :
                               isNextDueVisit ? 'linear-gradient(180deg, #EFF6FF 0%, #DBEAFE 100%)' :
                               isConfirmed ? 'linear-gradient(180deg, #F0F9FF 0%, #E0F2FE 100%)' :
                               isDelayed ? 'linear-gradient(180deg, #FEFCE8 0%, #FEF9C3 100%)' :
                               isCancelled ? 'linear-gradient(180deg, #FEF2F2 0%, #FEE2E2 100%)' :
                               'linear-gradient(180deg, #FFFFFF 0%, #F8FAFC 100%)';

              const isSession2 = session.sessionNumber === 2 || idx === 1;

              return (
                <div
                  key={session.id || idx}
                  className="treatment-session-card"
                  data-testid="treatment-session-card"
                  data-session-id={session.id}
                  style={{
                    background: '#FFFFFF',
                    borderRadius: 10,
                    border: `${isNextDueVisit ? '2px' : '1.5px'} solid ${cardBorder}`,
                    boxShadow: isNextDueVisit ? '0 4px 14px rgba(2, 132, 199, 0.14)' : '0 2px 8px rgba(0, 0, 0, 0.04)',
                    overflow: 'hidden'
                  }}
                >
                  {/* Card Header */}
                  <div style={{
                    padding: '10px 16px',
                    background: headerBg,
                    borderBottom: `1.5px solid ${cardBorder}`,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 10
                  }}>
                    {/* Left: Identity */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <span style={{
                        background: isDone ? '#15803D' : isConfirmed ? '#0284C7' : isDelayed ? '#B45309' : isCancelled ? '#B91C1C' : '#0369A1',
                        color: '#FFFFFF',
                        fontWeight: 900,
                        fontSize: 12.5,
                        padding: '3px 10px',
                        borderRadius: 6,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5
                      }}>
                        <Zap size={13} />
                        SESSION {session.sessionsCount || `${idx + 1}/${sessionData.procedures.length}`}
                      </span>

                      {isNextDueVisit && (
                        <span style={{
                          background: '#0284C7',
                          color: '#FFFFFF',
                          fontWeight: 900,
                          fontSize: 11,
                          padding: '3px 9px',
                          borderRadius: 999
                        }}>
                          → Next Up (Current Visit)
                        </span>
                      )}

                      <span style={{ fontWeight: 800, fontSize: 13, color: '#0F172A' }}>
                        {session.procedureName || protocolForm.procedureName}
                      </span>
                      <span style={{ color: '#94A3B8' }}>•</span>
                      <span style={{ fontWeight: 800, fontSize: 12, color: '#0369A1' }}>
                        {session.bodyPart || protocolForm.bodyPart}
                      </span>
                      <span style={{ color: '#94A3B8' }}>•</span>
                      <span style={{ fontSize: 12, color: '#64748B' }}>
                        By: <strong style={{ color: '#334155' }}>{session.therapist || protocolForm.therapist}</strong>
                      </span>
                    </div>

                    {/* Right: Quick Action Buttons */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                      {/* Done Indicator */}
                      {isDone && (
                        <span className="badge" style={{ background: '#DCFCE7', color: '#15803D', fontWeight: 900, fontSize: 11, padding: '4px 10px', border: '1px solid #86EFAC' }}>
                          ✓ Done ({session.performanceDate || 'Recorded'}{session.performedInCaseId ? ` • Visit ${session.performedInCaseId}` : ''})
                        </span>
                      )}

                      {/* Cancelled Indicator */}
                      {isCancelled && (
                        <span className="badge" style={{ background: '#FEE2E2', color: '#991B1B', fontWeight: 900, fontSize: 11, padding: '4px 10px', border: '1px solid #FCA5A5' }}>
                          ✕ Cancelled: {session.remark || 'NOT TACKEN - Not avelibal'}
                        </span>
                      )}

                      {/* Mark Done Button */}
                      {!isDone && !isCancelled && (
                        <button
                          type="button"
                          onClick={() => handleMarkSessionDone(session.id)}
                          className="btn btn-sm"
                          style={{
                            background: '#10B981',
                            color: '#FFFFFF',
                            border: 'none',
                            fontSize: 11.5,
                            fontWeight: 800,
                            padding: '4px 10px',
                            borderRadius: 6,
                            height: 28,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4
                          }}
                        >
                          <Check size={13} /> ✓ Done
                        </button>
                      )}

                      {/* Delay +12d Action Button */}
                      {!isDone && !isCancelled && (
                        <button
                          type="button"
                          onClick={() => handleExecuteDelay12Days(session.id, 12, 'DALY BY 12 DAY AUTO UPDATE')}
                          className="btn btn-sm"
                          style={{
                            background: '#D97706',
                            color: '#FFFFFF',
                            border: 'none',
                            fontSize: 11.5,
                            fontWeight: 900,
                            padding: '4px 12px',
                            borderRadius: 6,
                            height: 28,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            boxShadow: '0 1px 5px rgba(217, 119, 6, 0.35)'
                          }}
                          title="Delay +12d: Shifts this session date by 12 days and automatically shifts all downstream scheduled dates!"
                        >
                          <Clock size={13} />
                          {isSession2 ? '⏱ Delay +12d (Session 2 Auto-Shift)' : '⏱ Delay +12d'}
                        </button>
                      )}

                      {/* Cancel Action Button */}
                      {!isCancelled && !isDone && (
                        <button
                          type="button"
                          onClick={() => setCancelModalState({
                            isOpen: true,
                            procedureId: session.id,
                            reason: 'NOT TACKEN - Not avelibal',
                            customNote: session.remark || 'NOT TACKEN - Not avelibal',
                            rescheduledDate: '20/04/2026',
                            rate: session.rate || 2250
                          })}
                          className="btn btn-sm"
                          style={{
                            background: '#EF4444',
                            color: '#FFFFFF',
                            border: 'none',
                            fontSize: 11,
                            fontWeight: 800,
                            padding: '4px 10px',
                            borderRadius: 6,
                            height: 28,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4
                          }}
                        >
                          <Ban size={13} /> ✕ Cancel
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Card Body: 3 Structured Rows */}
                  <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                    
                    {/* ROW 1: SCHEDULE & CLINICAL DEMOGRAPHICS */}
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))',
                      gap: 10,
                      background: '#F8FAFC',
                      padding: '10px 12px',
                      borderRadius: 8,
                      border: '1px solid #E2E8F0'
                    }}>
                      <div>
                        <label style={{ fontSize: 10, fontWeight: 800, color: '#0369A1', display: 'block', marginBottom: 2 }}>
                          1. F/U DATE *
                        </label>
                        <input
                          type="text"
                          className="form-input session-date-input"
                          data-testid="session-date-input"
                          value={session.scheduledDate}
                          onChange={e => handleSessionFieldChange(session.id, { scheduledDate: e.target.value })}
                          style={{ height: 32, fontSize: 12, fontWeight: 800, fontFamily: 'monospace' }}
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: 10, fontWeight: 800, color: isDone ? '#15803D' : '#64748B', display: 'block', marginBottom: 2 }}>
                          2. PERFORMANCE DATE
                        </label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder={isDone ? '24/09/2026' : 'Pending execution'}
                          value={session.performanceDate || ''}
                          onChange={e => handleSessionFieldChange(session.id, { performanceDate: e.target.value })}
                          style={{
                            height: 32, fontSize: 12, fontWeight: 800, fontFamily: 'monospace',
                            color: isDone ? '#15803D' : '#0F172A',
                            background: isDone ? '#F0FDF4' : '#FFFFFF'
                          }}
                        />
                      </div>

                      <div style={{ minWidth: 0 }}>
                        <label style={{ fontSize: 10, fontWeight: 800, color: '#334155', display: 'block', marginBottom: 2 }}>
                          3. PROCEDURE / TECH
                        </label>
                        <input
                          type="text"
                          className="form-input"
                          value={session.procedureName}
                          onChange={e => handleSessionFieldChange(session.id, { procedureName: e.target.value })}
                          style={{ height: 32, fontSize: 12, fontWeight: 800 }}
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: 10, fontWeight: 800, color: '#334155', display: 'block', marginBottom: 2 }}>
                          4. THERAPIST / BY
                        </label>
                        <input
                          type="text"
                          className="form-input"
                          value={session.therapist || protocolForm.therapist}
                          onChange={e => handleSessionFieldChange(session.id, { therapist: e.target.value })}
                          style={{ height: 32, fontSize: 12, fontWeight: 700 }}
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: 10, fontWeight: 800, color: '#334155', display: 'block', marginBottom: 2 }}>
                          5. BODY PART
                        </label>
                        <input
                          type="text"
                          className="form-input"
                          value={session.bodyPart || protocolForm.bodyPart}
                          onChange={e => handleSessionFieldChange(session.id, { bodyPart: e.target.value })}
                          style={{ height: 32, fontSize: 12, fontWeight: 900, textAlign: 'center', color: '#0369A1' }}
                        />
                      </div>
                    </div>

                    {/* ROW 2: ⚡ LASER MACHINE SETTINGS (ALL 11 PARAMETERS) */}
                    <div style={{
                      background: '#FFFBEB',
                      padding: '10px 12px',
                      borderRadius: 8,
                      border: '1.5px solid #FDE68A'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                        <span style={{ fontSize: 10.5, fontWeight: 900, color: '#92400E', textTransform: 'uppercase', letterSpacing: 0.5, display: 'flex', alignItems: 'center', gap: 5 }}>
                          <Zap size={13} color="#D97706" />
                          ⚡ Laser Machine Settings (All 11 Parameters Directly Writable)
                        </span>
                        <span style={{ fontSize: 10, color: '#B45309', fontWeight: 700 }}>
                          Diode 808nm / Alexandrite Calibrated
                        </span>
                      </div>

                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(78px, 1fr))',
                        gap: 6
                      }}>
                        {/* 1. Skin Type */}
                        <div>
                          <label style={{ fontSize: 9.5, fontWeight: 800, color: '#78350F', display: 'block', marginBottom: 1 }}>Skin Type</label>
                          <input
                            type="text"
                            className="form-input"
                            value={session.skinType ?? '2'}
                            onChange={e => handleSessionFieldChange(session.id, { skinType: e.target.value })}
                            style={{ height: 30, fontSize: 11, textAlign: 'center', fontWeight: 900, background: '#FFFFFF' }}
                          />
                        </div>

                        {/* 2. Unit */}
                        <div>
                          <label style={{ fontSize: 9.5, fontWeight: 800, color: '#78350F', display: 'block', marginBottom: 1 }}>Unit</label>
                          <input
                            type="text"
                            className="form-input"
                            value={session.unit ?? '0'}
                            onChange={e => handleSessionFieldChange(session.id, { unit: e.target.value })}
                            style={{ height: 30, fontSize: 11, textAlign: 'center', fontWeight: 900, background: '#FFFFFF' }}
                          />
                        </div>

                        {/* 3. Power */}
                        <div>
                          <label style={{ fontSize: 9.5, fontWeight: 800, color: '#78350F', display: 'block', marginBottom: 1 }}>Power (J)</label>
                          <input
                            type="text"
                            className="form-input"
                            value={session.power ?? '10'}
                            onChange={e => handleSessionFieldChange(session.id, { power: e.target.value })}
                            style={{ height: 30, fontSize: 11, textAlign: 'center', fontWeight: 900, background: '#FFFFFF', color: '#B45309' }}
                          />
                        </div>

                        {/* 4. Wavelength */}
                        <div style={{ minWidth: 85 }}>
                          <label style={{ fontSize: 9.5, fontWeight: 800, color: '#78350F', display: 'block', marginBottom: 1 }}>Wavelength</label>
                          <input
                            type="text"
                            className="form-input"
                            value={session.waveLength ?? '100 hz'}
                            onChange={e => handleSessionFieldChange(session.id, { waveLength: e.target.value })}
                            style={{ height: 30, fontSize: 11, textAlign: 'center', fontWeight: 900, background: '#FFFFFF' }}
                          />
                        </div>

                        {/* 5. Pulse Duration */}
                        <div>
                          <label style={{ fontSize: 9.5, fontWeight: 800, color: '#78350F', display: 'block', marginBottom: 1 }}>Pulse Dur</label>
                          <input
                            type="text"
                            className="form-input"
                            value={session.pulseDuration ?? '10'}
                            onChange={e => handleSessionFieldChange(session.id, { pulseDuration: e.target.value })}
                            style={{ height: 30, fontSize: 11, textAlign: 'center', fontWeight: 900, background: '#FFFFFF' }}
                          />
                        </div>

                        {/* 6. Spot Size */}
                        <div>
                          <label style={{ fontSize: 9.5, fontWeight: 800, color: '#78350F', display: 'block', marginBottom: 1 }}>Spot Size</label>
                          <input
                            type="text"
                            className="form-input"
                            value={session.spotSize ?? '2.2'}
                            onChange={e => handleSessionFieldChange(session.id, { spotSize: e.target.value })}
                            style={{ height: 30, fontSize: 11, textAlign: 'center', fontWeight: 900, background: '#FFFFFF' }}
                          />
                        </div>

                        {/* 7. Pulse Impulse */}
                        <div>
                          <label style={{ fontSize: 9.5, fontWeight: 800, color: '#78350F', display: 'block', marginBottom: 1 }}>Pulse Imp</label>
                          <input
                            type="text"
                            className="form-input"
                            value={session.pulseImpulse ?? '25'}
                            onChange={e => handleSessionFieldChange(session.id, { pulseImpulse: e.target.value })}
                            style={{ height: 30, fontSize: 11, textAlign: 'center', fontWeight: 900, background: '#FFFFFF' }}
                          />
                        </div>

                        {/* 8. Thickness */}
                        <div>
                          <label style={{ fontSize: 9.5, fontWeight: 800, color: '#78350F', display: 'block', marginBottom: 1 }}>Thickness</label>
                          <input
                            type="text"
                            className="form-input"
                            value={session.thickness ?? '10'}
                            onChange={e => handleSessionFieldChange(session.id, { thickness: e.target.value })}
                            style={{ height: 30, fontSize: 11, textAlign: 'center', fontWeight: 900, background: '#FFFFFF' }}
                          />
                        </div>

                        {/* 9. Density */}
                        <div>
                          <label style={{ fontSize: 9.5, fontWeight: 800, color: '#78350F', display: 'block', marginBottom: 1 }}>Density</label>
                          <input
                            type="text"
                            className="form-input"
                            value={session.density ?? '.5'}
                            onChange={e => handleSessionFieldChange(session.id, { density: e.target.value })}
                            style={{ height: 30, fontSize: 11, textAlign: 'center', fontWeight: 900, background: '#FFFFFF' }}
                          />
                        </div>

                        {/* 10. Dot Density */}
                        <div>
                          <label style={{ fontSize: 9.5, fontWeight: 800, color: '#78350F', display: 'block', marginBottom: 1 }}>Dot Density</label>
                          <input
                            type="text"
                            className="form-input"
                            value={session.dotDensity ?? '10'}
                            onChange={e => handleSessionFieldChange(session.id, { dotDensity: e.target.value })}
                            style={{ height: 30, fontSize: 11, textAlign: 'center', fontWeight: 900, background: '#FFFFFF' }}
                          />
                        </div>

                        {/* 11. Shots Fired */}
                        <div>
                          <label style={{ fontSize: 9.5, fontWeight: 800, color: '#78350F', display: 'block', marginBottom: 1 }}>Shots Fired</label>
                          <input
                            type="text"
                            className="form-input"
                            value={session.shotsFired ?? (isDone ? '100' : '')}
                            placeholder={isDone ? '100' : '—'}
                            onChange={e => handleSessionFieldChange(session.id, { shotsFired: e.target.value })}
                            style={{ height: 30, fontSize: 11, textAlign: 'center', fontWeight: 900, background: '#FFFFFF', color: isDone ? '#15803D' : '#334155' }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* ROW 3: STATUS, REMARKS, RATE & PAYMENT STATUS */}
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))',
                      gap: 10,
                      alignItems: 'flex-end',
                      background: '#F0FDF4',
                      padding: '10px 12px',
                      borderRadius: 8,
                      border: '1.5px solid #BBF7D0'
                    }}>
                      {/* STATUS Dropdown */}
                      <div>
                        <label style={{ fontSize: 10, fontWeight: 800, color: '#166534', display: 'block', marginBottom: 2 }}>
                          STATUS *
                        </label>
                        <select
                          className="form-select"
                          value={session.status || 'Pending'}
                          onChange={e => {
                            const val = e.target.value as any;
                            if (val === 'Cancelled') {
                              setCancelModalState({
                                isOpen: true,
                                procedureId: session.id,
                                reason: 'NOT TACKEN - Not avelibal',
                                customNote: 'NOT TACKEN - Not avelibal',
                                rescheduledDate: '20/04/2026',
                                rate: session.rate || 2250
                              });
                            } else if (val === 'Done') {
                              handleMarkSessionDone(session.id);
                            } else {
                              handleSessionFieldChange(session.id, { status: val });
                            }
                          }}
                          style={{
                            height: 32, fontSize: 11.5, fontWeight: 900,
                            background: isDone ? '#DCFCE7' : isConfirmed ? '#E0F2FE' : isDelayed ? '#FEF9C3' : isCancelled ? '#FEE2E2' : '#FFFFFF',
                            color: isDone ? '#166534' : isConfirmed ? '#0369A1' : isDelayed ? '#854D0E' : isCancelled ? '#991B1B' : '#334155'
                          }}
                        >
                          <option value="Done">✓ Done</option>
                          <option value="Confirmed">✓ Confirmed</option>
                          <option value="Delayed">⏱ Delayed</option>
                          <option value="Cancelled">✕ Cancelled</option>
                          <option value="Pending">⌛ Pending</option>
                        </select>
                      </div>

                      {/* REMARK / CLINICAL REASON */}
                      <div className="protocol-span-2" style={{ minWidth: 0 }}>
                        <label style={{ fontSize: 10, fontWeight: 800, color: '#166534', display: 'block', marginBottom: 2 }}>
                          REMARKS / CLINICAL REASON
                        </label>
                        <input
                          type="text"
                          className="form-input"
                          value={session.remark || ''}
                          placeholder="Clinical observation, delay notes, or cancellation reason..."
                          onChange={e => handleSessionFieldChange(session.id, { remark: e.target.value })}
                          style={{ height: 32, fontSize: 12, fontWeight: 600, background: '#FFFFFF' }}
                        />
                      </div>

                      {/* RATE (₹) */}
                      <div>
                        <label style={{ fontSize: 10, fontWeight: 800, color: '#166534', display: 'block', marginBottom: 2 }}>
                          RATE (₹) *
                        </label>
                        <input
                          type="number"
                          className="form-input"
                          value={session.rate || session.price || 2250}
                          onChange={e => {
                            const r = parseFloat(e.target.value) || 0;
                            handleSessionFieldChange(session.id, { rate: r, price: r });
                          }}
                          style={{ height: 32, fontSize: 12.5, fontWeight: 900, textAlign: 'center', color: '#0369A1', background: '#FFFFFF' }}
                        />
                      </div>

                      {/* PAYMENT STATUS */}
                      <div>
                        <label style={{ fontSize: 10, fontWeight: 800, color: '#166534', display: 'block', marginBottom: 2 }}>
                          PAYMENT STATUS *
                        </label>
                        <select
                          className="form-select"
                          value={session.paymentStatus || (isDone ? 'Done' : 'Pending')}
                          onChange={e => handleSessionFieldChange(session.id, { paymentStatus: e.target.value as any })}
                          style={{
                            height: 32, fontSize: 11.5, fontWeight: 900,
                            background: (session.paymentStatus === 'Done' || session.paymentStatus === 'Paid') ? '#DCFCE7' :
                                        session.paymentStatus === 'Partially Paid' ? '#FEF9C3' :
                                        session.paymentStatus === 'Cancelled' ? '#FEE2E2' : '#FFFFFF',
                            color: (session.paymentStatus === 'Done' || session.paymentStatus === 'Paid') ? '#166534' :
                                   session.paymentStatus === 'Partially Paid' ? '#854D0E' :
                                   session.paymentStatus === 'Cancelled' ? '#991B1B' : '#334155'
                          }}
                        >
                          <option value="Done">Done</option>
                          <option value="Paid">Paid</option>
                          <option value="Partially Paid">Partially Paid</option>
                          <option value="Pending">Pending</option>
                          <option value="Cancelled">Cancelled</option>
                          <option value="Done/pending">Done/pending</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
              <button
                type="button"
                id="btn-treatment-add-session-bottom"
                onClick={handleAddNewSession}
                disabled={isAddingSession}
                className="btn btn-outline"
                style={{
                  background: '#F0F9FF',
                  borderColor: '#0284C7',
                  color: '#0369A1',
                  fontWeight: 800,
                  fontSize: 12.5,
                  padding: '8px 20px',
                  borderRadius: 8,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  cursor: isAddingSession ? 'not-allowed' : 'pointer'
                }}
              >
                <Plus size={15} strokeWidth={2.5} />
                <span>{isAddingSession ? 'Adding Session...' : `+ Add Session ${sessionData.procedures.length + 1}`}</span>
              </button>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* VIEW 2: 22-COLUMN SPREADSHEET TABLE */}
        {/* ============================================================ */}
        {viewMode === 'table' && (
          <div style={{
            overflowX: 'auto',
            border: '1.5px solid #CBD5E1',
            borderRadius: 8,
            width: '100%',
            maxWidth: '100%',
            minWidth: 0,
            WebkitOverflowScrolling: 'touch',
            boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.04)',
            background: '#FFFFFF'
          }}>
            <table style={{ width: '100%', minWidth: 1600, borderCollapse: 'collapse', fontSize: 11.5 }}>
              <thead>
                <tr style={{ background: '#0369A1', color: '#FFFFFF', textAlign: 'left', fontWeight: 800 }}>
                  <th style={{ padding: '8px 10px', position: 'sticky', left: 0, zIndex: 3, background: '#0369A1', minWidth: 65, boxShadow: '2px 0 5px rgba(0,0,0,0.1)' }}>SESSION</th>
                  <th style={{ padding: '8px 10px' }}>F/U DATE</th>
                  <th style={{ padding: '8px 10px' }}>PERFORMANCE DATE</th>
                  <th style={{ padding: '8px 10px' }}>PROCEDURE</th>
                  <th style={{ padding: '8px 10px' }}>THERAPIST</th>
                  <th style={{ padding: '8px 10px' }}>BODY PART</th>
                  <th style={{ padding: '8px 6px', textAlign: 'center' }}>SKIN</th>
                  <th style={{ padding: '8px 6px', textAlign: 'center' }}>UNIT</th>
                  <th style={{ padding: '8px 6px', textAlign: 'center' }}>POWER</th>
                  <th style={{ padding: '8px 6px', textAlign: 'center' }}>WAVELEN</th>
                  <th style={{ padding: '8px 6px', textAlign: 'center' }}>PULSE DUR</th>
                  <th style={{ padding: '8px 6px', textAlign: 'center' }}>SPOT</th>
                  <th style={{ padding: '8px 6px', textAlign: 'center' }}>IMPULSE</th>
                  <th style={{ padding: '8px 6px', textAlign: 'center' }}>THICK</th>
                  <th style={{ padding: '8px 6px', textAlign: 'center' }}>DENSITY</th>
                  <th style={{ padding: '8px 6px', textAlign: 'center' }}>DOT</th>
                  <th style={{ padding: '8px 6px', textAlign: 'center' }}>SHOTS</th>
                  <th style={{ padding: '8px 10px' }}>STATUS</th>
                  <th style={{ padding: '8px 10px', minWidth: 160 }}>REMARK</th>
                  <th style={{ padding: '8px 10px', textAlign: 'right' }}>RATE (₹)</th>
                  <th style={{ padding: '8px 10px' }}>PAYMENT</th>
                  <th style={{ padding: '8px 10px', textAlign: 'center' }}>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {sessionData.procedures.length === 0 && (
                  <tr>
                    <td colSpan={22} style={{ padding: '22px 18px', textAlign: 'center', color: '#64748B', fontSize: 12.5 }}>
                      No sessions created yet. Click <strong>⚡ Auto-Generate Schedule</strong> or <strong>+ Add Session 1</strong> to create and save sessions.
                    </td>
                  </tr>
                )}
                {sessionData.procedures.map((session, idx) => {
                  const isDone = session.status === 'Done';
                  const rowBg = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
                  return (
                    <tr key={session.id || idx} style={{ borderBottom: '1px solid #E2E8F0', background: rowBg }}>
                      <td style={{
                        padding: '6px 10px',
                        fontWeight: 900,
                        color: '#0369A1',
                        position: 'sticky',
                        left: 0,
                        zIndex: 2,
                        background: rowBg,
                        borderRight: '1.5px solid #CBD5E1',
                        boxShadow: '2px 0 5px rgba(0,0,0,0.05)',
                        minWidth: 65
                      }}>
                        {session.sessionsCount || `${idx + 1}/4`}
                      </td>
                      <td style={{ padding: '6px 8px' }}>
                        <input
                          type="text"
                          className="form-input"
                          value={session.scheduledDate}
                          onChange={e => handleSessionFieldChange(session.id, { scheduledDate: e.target.value })}
                          style={{ height: 28, fontSize: 11, fontWeight: 700, width: 90 }}
                        />
                      </td>
                      <td style={{ padding: '6px 8px' }}>
                        <input
                          type="text"
                          className="form-input"
                          value={session.performanceDate || ''}
                          placeholder={isDone ? '24/09/2026' : '—'}
                          onChange={e => handleSessionFieldChange(session.id, { performanceDate: e.target.value })}
                          style={{ height: 28, fontSize: 11, fontWeight: 700, width: 90, color: isDone ? '#15803D' : '#0F172A' }}
                        />
                      </td>
                      <td style={{ padding: '6px 8px' }}>
                        <input
                          type="text"
                          className="form-input"
                          value={session.procedureName}
                          onChange={e => handleSessionFieldChange(session.id, { procedureName: e.target.value })}
                          style={{ height: 28, fontSize: 11, width: 140 }}
                        />
                      </td>
                      <td style={{ padding: '6px 8px' }}>
                        <input
                          type="text"
                          className="form-input"
                          value={session.therapist || protocolForm.therapist}
                          onChange={e => handleSessionFieldChange(session.id, { therapist: e.target.value })}
                          style={{ height: 28, fontSize: 11, width: 90 }}
                        />
                      </td>
                      <td style={{ padding: '6px 8px' }}>
                        <input
                          type="text"
                          className="form-input"
                          value={session.bodyPart || protocolForm.bodyPart}
                          onChange={e => handleSessionFieldChange(session.id, { bodyPart: e.target.value })}
                          style={{ height: 28, fontSize: 11, width: 75, textAlign: 'center', fontWeight: 800 }}
                        />
                      </td>
                      {/* Laser Machine Settings */}
                      <td style={{ padding: '6px 4px' }}><input type="text" className="form-input" value={session.skinType ?? '2'} onChange={e => handleSessionFieldChange(session.id, { skinType: e.target.value })} style={{ height: 28, width: 45, fontSize: 11, textAlign: 'center' }} /></td>
                      <td style={{ padding: '6px 4px' }}><input type="text" className="form-input" value={session.unit ?? '0'} onChange={e => handleSessionFieldChange(session.id, { unit: e.target.value })} style={{ height: 28, width: 45, fontSize: 11, textAlign: 'center' }} /></td>
                      <td style={{ padding: '6px 4px' }}><input type="text" className="form-input" value={session.power ?? '10'} onChange={e => handleSessionFieldChange(session.id, { power: e.target.value })} style={{ height: 28, width: 45, fontSize: 11, textAlign: 'center', fontWeight: 800, color: '#B45309' }} /></td>
                      <td style={{ padding: '6px 4px' }}><input type="text" className="form-input" value={session.waveLength ?? '100 hz'} onChange={e => handleSessionFieldChange(session.id, { waveLength: e.target.value })} style={{ height: 28, width: 65, fontSize: 11, textAlign: 'center' }} /></td>
                      <td style={{ padding: '6px 4px' }}><input type="text" className="form-input" value={session.pulseDuration ?? '10'} onChange={e => handleSessionFieldChange(session.id, { pulseDuration: e.target.value })} style={{ height: 28, width: 50, fontSize: 11, textAlign: 'center' }} /></td>
                      <td style={{ padding: '6px 4px' }}><input type="text" className="form-input" value={session.spotSize ?? '2.2'} onChange={e => handleSessionFieldChange(session.id, { spotSize: e.target.value })} style={{ height: 28, width: 45, fontSize: 11, textAlign: 'center' }} /></td>
                      <td style={{ padding: '6px 4px' }}><input type="text" className="form-input" value={session.pulseImpulse ?? '25'} onChange={e => handleSessionFieldChange(session.id, { pulseImpulse: e.target.value })} style={{ height: 28, width: 45, fontSize: 11, textAlign: 'center' }} /></td>
                      <td style={{ padding: '6px 4px' }}><input type="text" className="form-input" value={session.thickness ?? '10'} onChange={e => handleSessionFieldChange(session.id, { thickness: e.target.value })} style={{ height: 28, width: 45, fontSize: 11, textAlign: 'center' }} /></td>
                      <td style={{ padding: '6px 4px' }}><input type="text" className="form-input" value={session.density ?? '.5'} onChange={e => handleSessionFieldChange(session.id, { density: e.target.value })} style={{ height: 28, width: 45, fontSize: 11, textAlign: 'center' }} /></td>
                      <td style={{ padding: '6px 4px' }}><input type="text" className="form-input" value={session.dotDensity ?? '10'} onChange={e => handleSessionFieldChange(session.id, { dotDensity: e.target.value })} style={{ height: 28, width: 45, fontSize: 11, textAlign: 'center' }} /></td>
                      <td style={{ padding: '6px 4px' }}><input type="text" className="form-input" value={session.shotsFired ?? (isDone ? '100' : '')} placeholder={isDone ? '100' : '—'} onChange={e => handleSessionFieldChange(session.id, { shotsFired: e.target.value })} style={{ height: 28, width: 55, fontSize: 11, textAlign: 'center' }} /></td>

                      {/* Status */}
                      <td style={{ padding: '6px 8px' }}>
                        <select
                          className="form-select"
                          value={session.status || 'Pending'}
                          onChange={e => handleSessionFieldChange(session.id, { status: e.target.value as any })}
                          style={{ height: 28, fontSize: 11, fontWeight: 800, width: 95 }}
                        >
                          <option value="Done">✓ Done</option>
                          <option value="Confirmed">✓ Confirmed</option>
                          <option value="Delayed">⏱ Delayed</option>
                          <option value="Cancelled">✕ Cancel</option>
                          <option value="Pending">Pending</option>
                        </select>
                      </td>

                      {/* Remark */}
                      <td style={{ padding: '6px 8px' }}>
                        <input
                          type="text"
                          className="form-input"
                          value={session.remark || ''}
                          onChange={e => handleSessionFieldChange(session.id, { remark: e.target.value })}
                          style={{ height: 28, fontSize: 11, width: '100%' }}
                        />
                      </td>

                      {/* Rate */}
                      <td style={{ padding: '6px 8px' }}>
                        <input
                          type="number"
                          className="form-input"
                          value={session.rate || session.price || 2250}
                          onChange={e => {
                            const r = parseFloat(e.target.value) || 0;
                            handleSessionFieldChange(session.id, { rate: r, price: r });
                          }}
                          style={{ height: 28, fontSize: 11.5, width: 75, textAlign: 'right', fontWeight: 800 }}
                        />
                      </td>

                      {/* Payment */}
                      <td style={{ padding: '6px 8px' }}>
                        <select
                          className="form-select"
                          value={session.paymentStatus || 'Pending'}
                          onChange={e => handleSessionFieldChange(session.id, { paymentStatus: e.target.value as any })}
                          style={{ height: 28, fontSize: 11, fontWeight: 800, width: 95 }}
                        >
                          <option value="Done">Done</option>
                          <option value="Paid">Paid</option>
                          <option value="Partially Paid">Partially</option>
                          <option value="Pending">Pending</option>
                          <option value="Cancelled">Cancelled</option>
                        </select>
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '6px 8px', textAlign: 'center' }}>
                        <div style={{ display: 'flex', gap: 4, justifyContent: 'center' }}>
                          <button
                            type="button"
                            onClick={() => handleExecuteDelay12Days(session.id, 12, 'DALY BY 12 DAY AUTO UPDATE')}
                            className="btn btn-sm"
                            style={{ background: '#D97706', color: '#FFFFFF', padding: '2px 6px', fontSize: 10, height: 24 }}
                            title="Delay +12d"
                          >
                            +12d
                          </button>
                          {!isDone && (
                            <button
                              type="button"
                              onClick={() => handleMarkSessionDone(session.id)}
                              className="btn btn-sm"
                              style={{ background: '#10B981', color: '#FFFFFF', padding: '2px 6px', fontSize: 10, height: 24 }}
                              title="Mark Done"
                            >
                              ✓
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Level 2 Financial Summary Strip (Dynamic to generated sessions & billing mode) */}
        {(() => {
          const paidSessions = sessionData.procedures.filter(
            p => p.status === 'Done' || p.paymentStatus === 'Done' || p.paymentStatus === 'Paid'
          );
          const sessionSum = sessionData.procedures.reduce((s, p) => s + (Number(p.rate) || Number(p.price) || 0), 0);
          const totalVal = Number(protocolForm.total) || sessionSum || 0;
          const collected = protocolForm.billingMode === 'full_package' && paidSessions.length > 0
            ? totalVal
            : paidSessions.reduce((s, p) => s + (Number(p.rate) || Number(p.price) || 0), 0);
          const pending = Math.max(0, totalVal - collected);
          const collectedPct = totalVal > 0 ? Math.min(100, Math.round((collected / totalVal) * 100)) : 0;
          const executedCount = sessionData.procedures.filter(p => p.status === 'Done').length;

          return (
            <div style={{
              marginTop: 18,
              padding: '12px 16px',
              background: '#F8FAFC',
              borderRadius: 8,
              border: '1px solid #CBD5E1',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
              width: '100%',
              maxWidth: '100%',
              minWidth: 0,
              boxSizing: 'border-box'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: '#0F172A' }}>
                  📊 Execution Progress: <strong style={{ color: '#059669' }}>{executedCount} / {sessionData.procedures.length} Sessions Executed</strong>
                </span>
                <span style={{ fontSize: 12, color: '#64748B' }}>
                  Collected: <strong style={{ color: '#059669' }}>₹{collected.toLocaleString('en-IN')}</strong> ({collectedPct}%)
                </span>
                <span style={{ fontSize: 12, color: '#64748B' }}>
                  Pending: <strong style={{ color: '#0284C7' }}>₹{pending.toLocaleString('en-IN')}</strong> ({100 - collectedPct}%)
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="badge badge-success" style={{ fontSize: 11, fontWeight: 900 }}>
                  Total Package: ₹{totalVal.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          );
        })()}
      </div>
      )}

      {/* Cancellation Reason Modal */}
      {cancelModalState.isOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: 20
        }}>
          <div style={{
            background: '#FFFFFF',
            borderRadius: 12,
            maxWidth: 480,
            width: '100%',
            boxShadow: '0 20px 40px rgba(0,0,0,0.25)',
            border: '1.5px solid #EF4444',
            overflow: 'hidden'
          }}>
            <div style={{
              background: '#FEE2E2',
              padding: '14px 18px',
              borderBottom: '1.5px solid #FECACA',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div style={{ fontWeight: 900, fontSize: 14, color: '#991B1B', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Ban size={16} /> Cancel / Reschedule Session Record
              </div>
              <button
                type="button"
                onClick={() => setCancelModalState(s => ({ ...s, isOpen: false }))}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#991B1B' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 800, color: '#334155', display: 'block', marginBottom: 4 }}>
                  Select Cancellation / Reschedule Reason:
                </label>
                <select
                  className="form-select"
                  value={cancelModalState.reason}
                  onChange={e => {
                    const r = e.target.value;
                    setCancelModalState(s => ({
                      ...s,
                      reason: r,
                      customNote: r
                    }));
                  }}
                  style={{ fontSize: 12, fontWeight: 700 }}
                >
                  <option value="NOT TACKEN - Not avelibal">NOT TACKEN - Not avelibal (Patient unavailable)</option>
                  <option value="Not tacken further interested">Not tacken further interested (Discontinued treatment)</option>
                  <option value="20/04/2026 f/u date">Reschedule: 20/04/2026 follow-up date</option>
                  <option value="Client travelling / out of town">Client travelling / out of town</option>
                  <option value="Medical contraindication / skin irritation">Medical contraindication / skin irritation</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 800, color: '#334155', display: 'block', marginBottom: 4 }}>
                  Clinical Note / Remarks:
                </label>
                <textarea
                  className="form-textarea"
                  rows={2}
                  value={cancelModalState.customNote}
                  onChange={e => setCancelModalState(s => ({ ...s, customNote: e.target.value }))}
                  style={{ fontSize: 12 }}
                />
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 800, color: '#334155', display: 'block', marginBottom: 4 }}>
                  Session Rate (₹):
                </label>
                <input
                  type="number"
                  className="form-input"
                  value={cancelModalState.rate}
                  onChange={e => setCancelModalState(s => ({ ...s, rate: parseFloat(e.target.value) || 0 }))}
                  style={{ fontSize: 12, fontWeight: 800 }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
                <button
                  type="button"
                  onClick={() => setCancelModalState(s => ({ ...s, isOpen: false }))}
                  className="btn btn-ghost btn-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmCancelSession}
                  className="btn btn-danger btn-sm"
                  style={{ fontWeight: 800 }}
                >
                  Confirm &amp; Record Status
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
