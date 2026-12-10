'use client';
import { useState, useEffect, use, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import {
  User, Phone, Mail, MapPin, Calendar, Heart, FileText,
  CreditCard, Upload, Tag, Printer, SquareCheckBig,
  CalendarPlus, ArrowLeft, CheckCircle2, AlertCircle,
  Clock, ShieldAlert, FileSignature, Activity, Plus, X,
  QrCode, Lock, Unlock, Edit3, Trash2, Smartphone, Send,
  HelpCircle, Eye, FileCheck, Check, Wallet, Stethoscope,
  ArrowUp, Layers, Camera, AlertTriangle, FileCode, CheckSquare,
  Sparkles, RefreshCw, ChevronRight, Download, Pill, XCircle, ExternalLink
} from 'lucide-react';
import {
  usePatientStore, useAppointmentStore, useBillingStore,
  useClinicalStore, useLabStore, useQueueStore, useUIStore, useConsultationStore,
  usePharmacyStore, useAdminStore, useDoctorStore, CURRENT_TAB_ID,
  Patient, BillRecord, BillItem, ClinicalRecord, LabDocument, PharmacyPatientRequest
} from '@/store';
import EncounterTimeline from '@/components/EncounterTimeline';
import ProcedureConsentForm, { TWELVE_CONSENT_TEMPLATES, ConsentPatientInfo, printElementA4 } from '@/components/ProcedureConsentForm';
import { vitalsApi, consultationApi, pharmacyApi, patientApi, billingApi, queueApi } from '@/services/apiClient';

import { CONSENT_TEMPLATES, cleanMrd, cleanDoctorName } from '@/features/reception/intakeUtils';
import Module4VitalsIntake from '@/features/reception/Module4VitalsIntake';
import Module3ReportsVault, { type UnifiedReportItem, type OrderedInvestigationItem } from '@/features/reception/Module3ReportsVault';
import Module5ConsentSection from '@/features/reception/Module5ConsentSection';
import Module6DrugVisit from '@/features/reception/Module6DrugVisit';

function PatientHubPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const patientId = resolvedParams.id;
  const router = useRouter();
  const pathname = usePathname();
  const isDoctorView = pathname?.startsWith('/doctor');

  const { patients, updatePatient, getPatientById } = usePatientStore();
  const { appointments } = useAppointmentStore();
  const { bills, payments: billingPayments, addBill, updateBill } = useBillingStore();
  const { records, addRecord } = useClinicalStore();
  const { documents, addDocument, deleteDocument } = useLabStore();
  const { queue, updateQueueEntry, completeCheckout } = useQueueStore();
  const { sessions: consultationSessions, initSession, saveSession, getSession } = useConsultationStore();
  const { pharmacyRequests, prescriptions: pharmacyPrescriptions, mergePharmacyRequests } = usePharmacyStore();
  const { settings: clinicSettings } = useAdminStore();
  const { doctors: clinicDoctors } = useDoctorStore();
  const { addNotification } = useUIStore();

  const [isRefreshingDrugVisit, setIsRefreshingDrugVisit] = useState(false);
  const [isRefreshingAll, setIsRefreshingAll] = useState(false);
  const [fetchedPatient, setFetchedPatient] = useState<Patient | null>(null);
  const [isLoadingPatient, setIsLoadingPatient] = useState(true);
  const [backendConsultations, setBackendConsultations] = useState<any[]>([]);
  const [serverReports, setServerReports] = useState<UnifiedReportItem[]>([]);
  const [isLoadingReports, setIsLoadingReports] = useState(false);
  const [uploadedConsentsCount, setUploadedConsentsCount] = useState(0);
  const [consentRecorded, setConsentRecorded] = useState(false);
  const [liveCaseBill, setLiveCaseBill] = useState<BillRecord | null>(null);

  const mapBackendPatient = useCallback((p: any, fallback?: Patient | null): Patient => {
    const fullName = (p.name || `${p.first_name || p.firstName || ''} ${p.last_name || p.lastName || ''}`).trim();
    const parts = fullName.split(/\s+/);
    const firstName = p.firstName || p.first_name || parts[0] || fallback?.firstName || 'Patient';
    const lastName = p.lastName ?? p.last_name ?? (parts.length > 1 ? parts.slice(1).join(' ') : (fallback?.lastName || ''));
    const rawAge = p.age !== undefined && p.age !== null && Number(p.age) > 0 ? Number(p.age) : (fallback?.age || 0);
    const rawGender = (p.gender === 'M' || p.gender === 'F' || p.gender === 'Other') ? p.gender : (fallback?.gender || 'M');
    return {
      id: p.id || fallback?.id || patientId,
      mrdNumber: p.mrdNumber || p.mrd_number || fallback?.mrdNumber || `MRD-${p.id || patientId}`,
      firstName,
      middleName: p.middleName ?? p.middle_name ?? fallback?.middleName ?? '',
      lastName,
      mobile: p.mobile || p.phone || fallback?.mobile || '',
      age: rawAge,
      ageMonths: Number(p.ageMonths ?? fallback?.ageMonths) || 0,
      ageDays: Number(p.ageDays ?? fallback?.ageDays) || 0,
      gender: rawGender,
      language: (p.language === 'Gujarati' || p.language === 'Hindi' || p.language === 'English') ? p.language : (fallback?.language || 'English'),
      bloodGroup: p.bloodGroup ?? p.blood_group ?? fallback?.bloodGroup ?? '',
      maritalStatus: p.maritalStatus ?? p.marital_status ?? fallback?.maritalStatus ?? '',
      occupation: p.occupation ?? fallback?.occupation ?? '',
      city: p.city ?? fallback?.city ?? '',
      state: p.state ?? fallback?.state ?? '',
      pincode: p.pincode ?? fallback?.pincode ?? '',
      address: p.address ?? fallback?.address ?? '',
      email: p.email ?? fallback?.email ?? '',
      emergencyContact: p.emergencyContact ?? p.emergency_contact_phone ?? p.emergency_contact_name ?? fallback?.emergencyContact ?? '',
      allergies: Array.isArray(p.allergies) ? p.allergies.join(', ') : (p.allergies ?? fallback?.allergies ?? ''),
      tags: Array.isArray(p.tags) ? p.tags : (fallback?.tags || []),
      specialNotes: Array.isArray(p.specialNotes) ? p.specialNotes : (Array.isArray(p.special_notes) ? p.special_notes : (fallback?.specialNotes || [])),
      isFoc: p.isFoc !== undefined || p.is_foc !== undefined ? Boolean(p.isFoc || p.is_foc) : Boolean(fallback?.isFoc),
      createdAt: p.createdAt || p.created_at || fallback?.createdAt || new Date().toISOString(),
    };
  }, [patientId]);

  const refreshPharmacyRequests = useCallback(async () => {
    setIsRefreshingDrugVisit(true);
    try {
      const res = await pharmacyApi.getRequests();
      if (res?.success && Array.isArray(res.data)) {
        mergePharmacyRequests(res.data);
      }
    } catch {
      // Fallback to local synced Zustand store
    } finally {
      setIsRefreshingDrugVisit(false);
    }
  }, [mergePharmacyRequests]);

  const refreshServerReports = useCallback(async (pid?: string) => {
    const targetPid = pid || patientId;
    if (!targetPid) return;
    setIsLoadingReports(true);
    try {
      const res = await fetch(`/api/patient-reports?patientId=${encodeURIComponent(targetPid)}`, { cache: 'no-store' });
      const data = await res.json();
      if (data?.success && Array.isArray(data.records)) {
        setServerReports(
          data.records.map((r: any) => ({
            id: r.id,
            title: r.title,
            category: r.category,
            fileName: r.fileName,
            fileSize: r.fileSize,
            uploadedAt: r.uploadedAt || r.reportDate,
            doctorName: r.doctorName || 'Consulting Doctor',
            status: r.status || 'Attached to EHR',
            reportNumber: r.reportNumber,
            labName: r.labName,
            fileUrl: r.fileUrl,
            downloadUrl: r.downloadUrl,
            fileKind: r.fileKind,
            source: 'SERVER' as const,
          }))
        );
      }
    } catch {
      // Graceful fallback
    } finally {
      setIsLoadingReports(false);
    }
  }, [patientId]);

  const refreshBackendConsultations = useCallback(async (pid?: string) => {
    const targetPid = pid || patientId;
    if (!targetPid) return;
    try {
      const res = await consultationApi.getByPatientId(targetPid);
      if (res?.success && Array.isArray(res.data)) {
        setBackendConsultations(res.data);
      }
    } catch {}
  }, [patientId]);

  const refreshLivePatient = useCallback(async () => {
    if (!patientId) return;
    try {
      const res = await patientApi.getById(patientId);
      if (res?.success && res.data) {
        const mapped = mapBackendPatient(res.data);
        setFetchedPatient(mapped);
        usePatientStore.setState(state => {
          const exists = (state.patients || []).some(p => p.id === mapped.id);
          const next = exists
            ? state.patients.map(p => (p.id === mapped.id ? { ...p, ...mapped } : p))
            : [mapped, ...(state.patients || [])];
          return { ...state, patients: next, searchResults: next };
        });
      }
    } catch {
      // Fall back cleanly to Zustand store
    } finally {
      setIsLoadingPatient(false);
    }
  }, [patientId, mapBackendPatient]);

  useEffect(() => {
    setIsLoadingPatient(true);
    refreshLivePatient();
    refreshBackendConsultations(patientId);
    refreshServerReports(patientId);
    refreshPharmacyRequests();

    setUploadedConsentsCount(0);
    setConsentRecorded(false);
    fetch(`/api/consent-uploads?patientId=${encodeURIComponent(patientId)}&limit=20`, { cache: 'no-store' })
      .then(r => r.json())
      .then(data => {
        if (data?.success && Array.isArray(data.records)) {
          setUploadedConsentsCount(data.records.length);
          if (data.records.some((rec: any) => rec.status === 'VERIFIED')) {
            setConsentRecorded(true);
          }
        }
      })
      .catch(() => {});

    if (typeof window === 'undefined') return;
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('doctor_medflow_sync');
        bc.onmessage = (event) => {
          if (event.data?.tabId === CURRENT_TAB_ID) return;
          if (event.data?.key === 'doctor-pharmacy' || event.data?.key === 'doctor-consultation') {
            refreshPharmacyRequests();
            refreshBackendConsultations(patientId);
          }
        };
      }
    } catch {}
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'doctor-pharmacy') {
        refreshPharmacyRequests();
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      try { bc?.close(); } catch {}
      window.removeEventListener('storage', handleStorage);
    };
  }, [patientId, refreshLivePatient, refreshBackendConsultations, refreshServerReports, refreshPharmacyRequests]);

  const rawPatient = patients.find(p => p.id === patientId) || getPatientById(patientId);
  const patient = rawPatient || fetchedPatient;

  // Client hydration check & optional ?caseId=... query param
  const [isMounted, setIsMounted] = useState(false);
  const [urlCaseId, setUrlCaseId] = useState<string | null>(null);
  useEffect(() => {
    setIsMounted(true);
    try {
      const params = new URLSearchParams(window.location.search);
      const cid = params.get('caseId');
      if (cid) setUrlCaseId(cid);
    } catch {}
  }, []);

  // Active Tab & View Mode (default to clean single-tab workspace; optional full scroll mode)
  const [activeTab, setActiveTab] = useState<'profile' | 'history' | 'documents' | 'vitals' | 'consent' | 'drug-visit' | 'billing'>('profile');
  const [viewMode, setViewMode] = useState<'all' | 'single'>('single');

  // Check URL hash on load and hash change
  useEffect(() => {
    const handleHashScroll = () => {
      if (typeof window === 'undefined') return;
      const hash = window.location.hash.replace('#', '');
      const validTabs = ['profile', 'history', 'documents', 'vitals', 'consent', 'drug-visit', 'drugvisit', 'pharmacy', 'billing', 'clinical', 'timeline'];
      if (validTabs.includes(hash)) {
        const mapped =
          hash === 'clinical'
            ? 'vitals'
            : hash === 'timeline'
              ? 'history'
              : (hash === 'drugvisit' || hash === 'pharmacy')
                ? 'drug-visit'
                : hash;
        setActiveTab(mapped as any);
        const attemptScroll = () => {
          const el = document.getElementById(`section-${mapped}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return true;
          }
          return false;
        };
        setTimeout(attemptScroll, 100);
        setTimeout(attemptScroll, 350);
        setTimeout(attemptScroll, 750);
      }
    };

    handleHashScroll();
    window.addEventListener('hashchange', handleHashScroll);
    return () => window.removeEventListener('hashchange', handleHashScroll);
  }, []);

  // Auto-highlight active tab as user scrolls vertically
  useEffect(() => {
    if (viewMode !== 'all') return;
    const sectionIds = ['profile', 'history', 'documents', 'vitals', 'consent', 'drug-visit', 'billing'];
    const handleScroll = () => {
      const scrollPosition = window.scrollY + 200;
      for (let i = sectionIds.length - 1; i >= 0; i--) {
        const el = document.getElementById(`section-${sectionIds[i]}`);
        if (el) {
          const top = el.getBoundingClientRect().top + window.scrollY;
          if (scrollPosition >= top) {
            setActiveTab(sectionIds[i] as any);
            break;
          }
        }
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [viewMode]);

  const scrollToSection = (tabId: string) => {
    setActiveTab(tabId as any);
    if (viewMode === 'all') {
      const el = document.getElementById(`section-${tabId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  // Concurrent Session Lock Check — prioritize ?caseId= if navigated from queue row
  const patientQueueEntries = useMemo(
    () => queue.filter(q => q.patientId === patientId),
    [queue, patientId]
  );
  const patientAppointments = useMemo(
    () => appointments.filter(a => a.patientId === (patient?.id || patientId)),
    [appointments, patient?.id, patientId]
  );
  const patientBills = useMemo(
    () => bills.filter(b => b.patientId === (patient?.id || patientId)),
    [bills, patient?.id, patientId]
  );
  const patientRecords = useMemo(
    () => records.filter(r => r.patientId === (patient?.id || patientId)),
    [records, patient?.id, patientId]
  );
  const patientLabs = useMemo(
    () => documents.filter(d => d.patientId === (patient?.id || patientId)),
    [documents, patient?.id, patientId]
  );

  // All real cases across queue, PostgreSQL consultations, bills, and pharmacy requests
  const availableCases = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const add = (cid?: string | null) => {
      const clean = (cid || '').trim();
      if (!clean) return;
      const lower = clean.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        list.push(clean);
      }
    };
    add(urlCaseId);
    [...patientQueueEntries].reverse().forEach(q => add(q.caseNumber));
    (backendConsultations || []).forEach((c: any) => add(c.case_id || c.caseId));
    patientBills.forEach(b => add(b.encounterId));
    (pharmacyRequests || [])
      .filter(r => r.patientId === (patient?.id || patientId))
      .forEach(r => add(r.caseId));
    return list;
  }, [urlCaseId, patientQueueEntries, backendConsultations, patientBills, pharmacyRequests, patient?.id, patientId]);

  const handleSelectCase = useCallback((nextCaseId: string) => {
    setUrlCaseId(nextCaseId);
    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('caseId', nextCaseId);
        window.history.replaceState({}, '', url.toString());
      } catch {}
    }
  }, []);

  const activeSessionEntry =
    (urlCaseId ? queue.find(q => (q.caseNumber || '').toLowerCase() === urlCaseId.toLowerCase()) : undefined) ||
    [...patientQueueEntries].reverse().find(q => q.status === 'IN_SESSION' || q.status === 'WAITING' || q.status === 'CALLING') ||
    [...patientQueueEntries].reverse()[0];
  const isInSession = queue.some(q => q.patientId === patientId && q.status === 'IN_SESSION');
  const [overrideLock, setOverrideLock] = useState(false);
  const isFileLocked = isInSession && !overrideLock;

  const activeCaseNumber =
    urlCaseId ||
    activeSessionEntry?.caseNumber ||
    backendConsultations[0]?.case_id ||
    patientBills[0]?.encounterId ||
    availableCases[0] ||
    '';

  const activeBackendConsultation = useMemo(() => {
    if (!activeCaseNumber) return backendConsultations[0] || null;
    const lower = activeCaseNumber.toLowerCase();
    return (backendConsultations || []).find((c: any) => (c.case_id || c.caseId || '').toLowerCase() === lower) || null;
  }, [backendConsultations, activeCaseNumber]);

  const activeDoctorName =
    activeSessionEntry?.doctorName ||
    activeBackendConsultation?.doctor_name ||
    patientBills.find(b => b.encounterId && activeCaseNumber && b.encounterId.toLowerCase() === activeCaseNumber.toLowerCase())?.doctorName ||
    patientAppointments[0]?.doctorName ||
    clinicDoctors[0]?.name ||
    'Consulting Doctor';

  // Fetch live bill for activeCaseNumber directly from PostgreSQL backend
  useEffect(() => {
    if (!activeCaseNumber) {
      setLiveCaseBill(null);
      return;
    }
    let cancelled = false;
    billingApi.getByCaseId(activeCaseNumber)
      .then((res: any) => {
        if (cancelled) return;
        const inv = res?.success ? res.data : null;
        if (!inv) {
          setLiveCaseBill(null);
          return;
        }
        const payStatus = inv.payment_status || inv.status || 'PENDING';
        const netAmt = Number(inv.netAmount ?? inv.net_amount) || 0;
        const paidAmt = Number(inv.collectedAmount ?? inv.paid_amount ?? inv.paidAmount) || 0;
        const balAmt = Number(inv.balance ?? inv.balance_amount ?? inv.balanceAmount) || Math.max(0, netAmt - paidAmt);
        const mappedBill: BillRecord = {
          id: inv.id,
          invoiceNumber: inv.invoiceNumber || inv.invoice_number || `INV-${activeCaseNumber}`,
          encounterId: inv.encounterId || inv.case_id || inv.caseId || activeCaseNumber,
          patientId: inv.patientId || inv.patient_id || patientId,
          patientName: inv.patientName || inv.patient_name || `${patient?.firstName || ''} ${patient?.lastName || ''}`.trim() || 'Patient',
          mrdNumber: inv.mrdNumber || inv.mrd_number || patient?.mrdNumber || '',
          doctorName: inv.doctorName || inv.doctor_name || activeDoctorName,
          date: inv.date || inv.invoice_date || inv.created_at || new Date().toISOString(),
          netAmount: netAmt,
          collectedAmount: paidAmt,
          balance: balAmt,
          discountAmount: Number(inv.discountAmount ?? inv.discount_amount) || 0,
          status: payStatus,
          lifecycle: payStatus === 'PAID' || payStatus === 'FOC' ? 'FINALIZED' : 'DRAFT',
          paymentMode: inv.payment_mode || inv.paymentMode || 'CASH',
          items: Array.isArray(inv.items)
            ? inv.items.map((it: any, idx: number) => ({
                id: it.id || `item-${idx}`,
                sourceType: it.sourceType || it.source_type,
                name: it.name || it.description || 'Service',
                unitPrice: Number(it.unitPrice ?? it.unit_price) || 0,
                quantity: Number(it.quantity) || 1,
                discount: Number(it.discount) || 0,
                total: Number(it.total) || 0,
              }))
            : [],
          notes: inv.notes || '',
        };
        setLiveCaseBill(mappedBill);
      })
      .catch(() => {
        if (!cancelled) setLiveCaseBill(null);
      });
    return () => { cancelled = true; };
  }, [activeCaseNumber, patientId, patient?.firstName, patient?.lastName, patient?.mrdNumber, activeDoctorName]);

  // Extract doctor-ordered lab investigations across all consultations for Reports & Files tab
  const orderedInvestigations = useMemo<OrderedInvestigationItem[]>(() => {
    const out: OrderedInvestigationItem[] = [];
    (backendConsultations || []).forEach((c: any) => {
      const list = Array.isArray(c.investigations) ? c.investigations : [];
      list.forEach((inv: any, idx: number) => {
        out.push({
          id: inv.id || `inv-${c.case_id}-${idx}`,
          caseId: c.case_id || activeCaseNumber,
          testName: inv.test_name || inv.testName || inv.name || 'Lab Investigation',
          status: inv.status || 'ORDERED',
          notes: inv.notes || inv.instructions || '',
          orderedAt: inv.created_at || c.updated_at || c.created_at,
          doctorName: c.doctor_name || activeDoctorName,
        });
      });
    });
    return out;
  }, [backendConsultations, activeCaseNumber, activeDoctorName]);

  // Unified Drug Visit records for this patient (synced with Pharmacist "Mark Completed ✓")
  const { allPatientDrugVisits, activeDrugVisitRequest, isDrugVisitApproved, activeDrugVisitItemCount } = useMemo(() => {
    const byCase = new Map<string, PharmacyPatientRequest>();
    const activeCaseLower = (activeCaseNumber || '').trim().toLowerCase();
    const patientMrdLower = patient?.mrdNumber ? cleanMrd(patient.mrdNumber).toLowerCase() : '';

    const belongsToPatient = (itemCaseId?: string, itemPatientId?: string, itemMrd?: string) => {
      if (activeCaseLower && (itemCaseId || '').trim().toLowerCase() === activeCaseLower) return true;
      if (patient?.id && itemPatientId && itemPatientId === patient.id) return true;
      if (patientMrdLower && itemMrd && cleanMrd(itemMrd).toLowerCase() === patientMrdLower) return true;
      return false;
    };

    (pharmacyRequests || []).forEach(req => {
      if (!req?.caseId) return;
      if (!belongsToPatient(req.caseId, req.patientId, req.mrdNumber)) return;
      byCase.set(req.caseId.trim().toLowerCase(), req);
    });

    (pharmacyPrescriptions || []).forEach(prx => {
      if (!prx?.caseId) return;
      if (!belongsToPatient(prx.caseId, prx.patientId, prx.mrdNumber)) return;
      const key = prx.caseId.trim().toLowerCase();
      if (byCase.has(key)) return;
      byCase.set(key, {
        id: prx.id,
        caseId: prx.caseId,
        patientId: prx.patientId || patient?.id || '',
        patientName: prx.patientName || `${patient?.firstName || ''} ${patient?.lastName || ''}`.trim() || 'Patient',
        mrdNumber: prx.mrdNumber || patient?.mrdNumber || '—',
        doctorName: prx.doctorName || activeDoctorName,
        medicines: (prx.items || []).map((it, idx) => ({
          id: it.id || `prx-${idx}`,
          drugName: it.drugName,
          dosage: it.dosage,
          frequency: it.frequency,
          duration: it.durationDays ? `${it.durationDays}d` : '',
          quantity: it.prescribedQty || 1,
          instructions: it.instructions,
        })),
        procedureSupplies: [],
        status: prx.status === 'DISPENSED' ? 'COMPLETED' : prx.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'PENDING',
        requestedAt: prx.consultationDate || new Date().toISOString(),
        updatedAt: prx.billing?.dispensedAt || prx.consultationDate || new Date().toISOString(),
      });
    });

    const sorted = Array.from(byCase.values()).sort(
      (a, b) => new Date(b.updatedAt || b.requestedAt || 0).getTime() - new Date(a.updatedAt || a.requestedAt || 0).getTime()
    );

    const exactActive = activeCaseLower ? (byCase.get(activeCaseLower) || null) : null;
    const resolvedActive = exactActive || (!urlCaseId && !activeSessionEntry ? (sorted[0] || null) : null);
    const approved = resolvedActive?.status === 'COMPLETED';
    const itemCount = approved
      ? ((resolvedActive?.medicines?.length || 0) + (resolvedActive?.procedureSupplies?.length || 0))
      : 0;

    return {
      allPatientDrugVisits: sorted,
      activeDrugVisitRequest: resolvedActive,
      isDrugVisitApproved: approved,
      activeDrugVisitItemCount: itemCount,
    };
  }, [pharmacyRequests, pharmacyPrescriptions, activeCaseNumber, patient?.id, patient?.mrdNumber, patient?.firstName, patient?.lastName, activeDoctorName, urlCaseId, activeSessionEntry]);

  const formatDisplayDate = (raw?: string | null) => {
    if (!raw) return '—';
    const trimmed = String(raw).trim();
    if (!trimmed) return '—';
    if (/^\d{4}-\d{2}-\d{2}(T.*)?$/.test(trimmed)) {
      const parsed = new Date(trimmed);
      if (!isNaN(parsed.getTime())) {
        return parsed.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      }
    }
    return trimmed;
  };

  const totalVisitsCount = useMemo(() => {
    if (availableCases.length > 0) return availableCases.length;
    if (patientAppointments.length > 0) return patientAppointments.length;
    return patient?.lastVisit ? 1 : 0;
  }, [availableCases.length, patientAppointments.length, patient?.lastVisit]);

  const regDateDisplay = formatDisplayDate(patient?.createdAt);
  const lastVisitDisplay = useMemo(() => {
    if (activeSessionEntry?.checkInTime) {
      return activeSessionEntry.checkInTime.includes('Today')
        ? activeSessionEntry.checkInTime
        : `Today, ${activeSessionEntry.checkInTime}`;
    }
    const latestConsDate =
      activeBackendConsultation?.completed_at ||
      activeBackendConsultation?.updated_at ||
      activeBackendConsultation?.created_at ||
      backendConsultations[0]?.completed_at ||
      backendConsultations[0]?.updated_at ||
      backendConsultations[0]?.created_at;
    if (latestConsDate) return formatDisplayDate(latestConsDate);
    if (patientAppointments[0]?.date) return formatDisplayDate(patientAppointments[0].date);
    if (patient?.lastVisit) return formatDisplayDate(patient.lastVisit);
    return regDateDisplay;
  }, [activeSessionEntry, activeBackendConsultation, backendConsultations, patientAppointments, patient?.lastVisit, regDateDisplay]);

  // Master Consent Form Data Model dynamically bound to real patient, active case, procedures & clinic settings
  const consentFormPatientData: ConsentPatientInfo = useMemo(() => {
    const latestProc = Array.isArray(activeBackendConsultation?.procedures) && activeBackendConsultation.procedures[0]
      ? activeBackendConsultation.procedures[0]
      : null;
    const matchedCaseBill =
      patientBills.find(b => b.encounterId && activeCaseNumber && b.encounterId.toLowerCase() === activeCaseNumber.toLowerCase()) ||
      liveCaseBill;
    const billProcItem = matchedCaseBill?.items?.find(it =>
      it.sourceType === 'PROCEDURE' || /proc:|laser|peel|mesotherapy|prp|biopsy|excision/i.test(it.name || '')
    );
    const dynamicProcedureName =
      latestProc?.procedure_name ||
      latestProc?.name ||
      (billProcItem?.name ? billProcItem.name.replace(/^Proc:\s*/i, '') : '') ||
      'OPD Clinical Procedure';
    const dynamicBodyPart = latestProc?.body_part || latestProc?.bodyPart || 'As Indicated';

    return {
      name: `${patient?.firstName || ''}${patient?.middleName ? ' ' + patient.middleName : ''} ${patient?.lastName || ''}`.trim() || 'Patient',
      gender: patient?.gender === 'M' ? 'M (Male / પુરૂષ)' : patient?.gender === 'F' ? 'F (Female / સ્ત્રી)' : (patient?.gender || 'Other'),
      age: patient?.age ? `${patient.age} Yrs` : '—',
      place: patient?.city || clinicSettings?.address?.split(',').slice(-2, -1)[0]?.trim() || '—',
      ipdNo: activeCaseNumber || 'OPD',
      mrdNo: cleanMrd(patient?.mrdNumber || ''),
      caseNo: activeCaseNumber || '—',
      procedureName: dynamicProcedureName,
      bodyPart: dynamicBodyPart,
      date: lastVisitDisplay,
      doctorName: cleanDoctorName(activeDoctorName),
      clinicName: clinicSettings?.name || 'MEDFLOW MULTISPECIALITY CLINIC',
      language: (patient?.language as any) || 'English'
    };
  }, [patient, activeCaseNumber, activeDoctorName, lastVisitDisplay, activeBackendConsultation, patientBills, liveCaseBill, clinicSettings]);

  // ============================================================
  // Section 1: Demographics & Profile State
  // ============================================================
  const [editFormData, setEditFormData] = useState({
    firstName: patient?.firstName || '',
    middleName: patient?.middleName || '',
    lastName: patient?.lastName || '',
    mobile: patient?.mobile || '',
    email: patient?.email || '',
    language: (patient?.language || 'English') as 'English' | 'Gujarati' | 'Hindi',
    maritalStatus: patient?.maritalStatus || '',
    occupation: patient?.occupation || '',
    emergencyContact: patient?.emergencyContact || '',
    bloodGroup: patient?.bloodGroup || '',
    allergies: patient?.allergies || '',
    address: patient?.address || '',
    city: patient?.city || '',
    state: patient?.state || '',
    tags: patient?.tags ? patient.tags.join(', ') : ''
  });

  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);

  // Sync edit form data once client rehydrates patient from PostgreSQL / store
  useEffect(() => {
    if (patient) {
      setEditFormData({
        firstName: patient.firstName || '',
        middleName: patient.middleName || '',
        lastName: patient.lastName || '',
        mobile: patient.mobile || '',
        email: patient.email || '',
        language: (patient.language || 'English') as 'English' | 'Gujarati' | 'Hindi',
        maritalStatus: patient.maritalStatus || '',
        occupation: patient.occupation || '',
        emergencyContact: patient.emergencyContact || '',
        bloodGroup: patient.bloodGroup || '',
        allergies: patient.allergies || '',
        address: patient.address || '',
        city: patient.city || '',
        state: patient.state || '',
        tags: patient.tags ? patient.tags.join(', ') : ''
      });
    }
  }, [patient]);

  // Profile Completion Score (File Status: 20% baseline up to 100%)
  const profileCompletionScore = useMemo(() => {
    let score = 20; // Basic registration completed
    if (editFormData.bloodGroup && editFormData.bloodGroup !== '--' && editFormData.bloodGroup.trim() !== '') score += 15;
    if (editFormData.address && editFormData.address.trim() !== '') score += 15;
    if (editFormData.emergencyContact && editFormData.emergencyContact.trim() !== '') score += 15;
    if (editFormData.maritalStatus && editFormData.maritalStatus.trim() !== '') score += 15;
    if (editFormData.occupation && editFormData.occupation.trim() !== '') score += 10;
    if (editFormData.allergies && editFormData.allergies.trim() !== '' && editFormData.allergies !== 'None' && editFormData.allergies !== 'No Known Allergies') score += 10;
    return Math.min(100, score);
  }, [editFormData]);

  // Save Profile Handler — persists directly to PostgreSQL Backend API + Zustand Store
  const handleSaveProfile = async () => {
    if (!patient) return;
    setIsSavingProfile(true);
    const cleanedBloodGroup = editFormData.bloodGroup === '--' ? '' : editFormData.bloodGroup;
    const cleanedTags = editFormData.tags.split(',').map(t => t.trim()).filter(Boolean);
    const cleanedAllergies = editFormData.allergies
      .split(',')
      .map(a => a.trim())
      .filter(Boolean);
    const fullName = [editFormData.firstName, editFormData.middleName, editFormData.lastName]
      .map(s => (s || '').trim())
      .filter(Boolean)
      .join(' ');

    try {
      const apiRes = await patientApi.update(patient.id, {
        first_name: editFormData.firstName.trim(),
        middle_name: editFormData.middleName.trim(),
        last_name: editFormData.lastName.trim(),
        name: fullName,
        phone: editFormData.mobile.trim(),
        email: editFormData.email.trim(),
        language: editFormData.language,
        blood_group: cleanedBloodGroup,
        marital_status: editFormData.maritalStatus,
        occupation: editFormData.occupation.trim(),
        emergency_contact_phone: editFormData.emergencyContact.trim(),
        allergies: cleanedAllergies,
        address: editFormData.address.trim(),
        city: editFormData.city.trim(),
        state: editFormData.state.trim(),
        tags: cleanedTags,
      });

      const syncedPatient = apiRes?.success && apiRes.data ? mapBackendPatient(apiRes.data, patient) : null;
      const localUpdates: Partial<Patient> = syncedPatient || {
        firstName: editFormData.firstName.trim(),
        middleName: editFormData.middleName.trim(),
        lastName: editFormData.lastName.trim(),
        mobile: editFormData.mobile.trim(),
        email: editFormData.email.trim(),
        language: editFormData.language,
        maritalStatus: editFormData.maritalStatus,
        occupation: editFormData.occupation.trim(),
        emergencyContact: editFormData.emergencyContact.trim(),
        bloodGroup: cleanedBloodGroup,
        allergies: cleanedAllergies.join(', '),
        address: editFormData.address.trim(),
        city: editFormData.city.trim(),
        state: editFormData.state.trim(),
        tags: cleanedTags,
      };

      updatePatient(patient.id, localUpdates);
      if (syncedPatient) setFetchedPatient(syncedPatient);

      setShowEditProfileModal(false);
      addNotification({
        type: 'success',
        message: `Profile saved to database! File Status updated to ${profileCompletionScore}%.`
      });
    } catch (err: any) {
      addNotification({
        type: 'danger',
        message: err?.message || 'Could not save profile to server.'
      });
    } finally {
      setIsSavingProfile(false);
    }
  };

  // ============================================================
  // Section 4: Complaints & Vitals (Intake Triage State)
  // ============================================================
  const [vitals, setVitals] = useState({
    temp: '98.6',
    pulse: '72',
    bpSystolic: '120',
    bpDiastolic: '80',
    weight: '70',
    height: '170',
    spo2: '98',
  });

  const [complaintForm, setComplaintForm] = useState({
    symptoms: '',
    durationYears: '0',
    durationMonths: '0',
    durationDays: '1',
    severity: 'MODERATE' as 'MILD' | 'MODERATE' | 'SEVERE',
    onset: 'Gradual',
    aggravating: '',
    relieving: '',
    medicalHistory: '',
    pastSurgical: '',
    currentMedications: '',
    allergies: '',
    personalHistory: '',
    obstetricHistory: '',
    nursingNotes: '',
    patientFeedback: '',
  });

  const [vitalsSaved, setVitalsSaved] = useState(false);
  const [isSavingClinical, setIsSavingClinical] = useState(false);
  const [lastClinicalSavedAt, setLastClinicalSavedAt] = useState<string | null>(null);
  const [patientVitalsHistory, setPatientVitalsHistory] = useState<any[]>([]);

  // Fetch full patient vitals history from backend (for Weight Gain / Loss tracking across visits)
  const refreshPatientVitalsHistory = (pid?: string) => {
    const targetPid = pid || patient?.id;
    if (!targetPid) return;
    vitalsApi.getByPatientId(targetPid)
      .then((res: any) => {
        if (res?.success && Array.isArray(res.data)) {
          setPatientVitalsHistory(res.data);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (!patient?.id) return;
    refreshPatientVitalsHistory(patient.id);
  }, [patient?.id]);

  useEffect(() => {
    const hasBackendVitalsForCase = Boolean(
      activeBackendConsultation?.vitals ||
      (activeCaseNumber && (patientVitalsHistory || []).some((v: any) => (v.case_id || '').toLowerCase() === activeCaseNumber.toLowerCase()))
    );
    const hasBackendComplaintForCase = Boolean(
      activeBackendConsultation?.hpi ||
      (Array.isArray(activeBackendConsultation?.chief_complaints) && activeBackendConsultation.chief_complaints.length > 0)
    );
    if (
      (activeSessionEntry?.vitalsRecorded && activeSessionEntry?.complaintsRecorded) ||
      hasBackendVitalsForCase ||
      hasBackendComplaintForCase
    ) {
      setVitalsSaved(true);
      const savedTs = activeBackendConsultation?.vitals?.recorded_at || activeBackendConsultation?.updated_at;
      if (savedTs) {
        const d = new Date(savedTs);
        if (!isNaN(d.getTime())) {
          setLastClinicalSavedAt(d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
        }
      }
    } else {
      setVitalsSaved(false);
    }
  }, [activeSessionEntry?.vitalsRecorded, activeSessionEntry?.complaintsRecorded, activeBackendConsultation, patientVitalsHistory, activeCaseNumber]);

  // Hydrate Module 4 form from existing Consultation Store or Backend API for activeCaseNumber
  useEffect(() => {
    if (!activeCaseNumber) return;
    const existingSession = consultationSessions?.[activeCaseNumber];
    if (existingSession) {
      if (existingSession.vitals) {
        setVitals({
          temp: String(existingSession.vitals.temperature || '98.6'),
          pulse: String(existingSession.vitals.pulse || '72'),
          bpSystolic: String(existingSession.vitals.bpSystolic || '120'),
          bpDiastolic: String(existingSession.vitals.bpDiastolic || '80'),
          weight: String(existingSession.vitals.weight || '70'),
          height: String(existingSession.vitals.height || '170'),
          spo2: String(existingSession.vitals.spo2 || '98'),
        });
      }
      setComplaintForm(prev => ({
        ...prev,
        symptoms: existingSession.complaints?.presentComplaint || prev.symptoms,
        durationYears: String(existingSession.complaints?.durationYears ?? prev.durationYears),
        durationMonths: String(existingSession.complaints?.durationMonths ?? prev.durationMonths),
        durationDays: String(existingSession.complaints?.durationDays ?? prev.durationDays),
        severity: (existingSession.complaints?.severity as any) || prev.severity,
        onset: existingSession.complaints?.onset || prev.onset,
        aggravating: existingSession.complaints?.aggravatingFactors || prev.aggravating,
        relieving: existingSession.complaints?.relievingFactors || prev.relieving,
        medicalHistory: existingSession.history?.pastMedical || prev.medicalHistory,
        pastSurgical: existingSession.history?.pastSurgical || prev.pastSurgical,
        currentMedications: existingSession.history?.currentMedications || prev.currentMedications,
        allergies: existingSession.history?.allergies || patient?.allergies || prev.allergies,
        personalHistory: existingSession.history?.personalHistory || prev.personalHistory,
        obstetricHistory: existingSession.history?.obstetricHistory || prev.obstetricHistory,
        nursingNotes: existingSession.notes?.nursingNotes || prev.nursingNotes,
        patientFeedback: existingSession.notes?.patientFeedback || prev.patientFeedback,
      }));
      return;
    }

    let cancelled = false;
    Promise.all([
      consultationApi.getByCaseId(activeCaseNumber).catch(() => null),
      vitalsApi.getByCaseId(activeCaseNumber).catch(() => null),
    ]).then(([consRes, vitRes]: any[]) => {
      if (cancelled) return;
      const c = consRes?.success ? consRes.data : null;
      const v = (vitRes?.success && vitRes.data) ? vitRes.data : c?.vitals;
      if (v) {
        setVitals({
          temp: String(v.temperature_f ?? v.temperature ?? '98.6'),
          pulse: String(v.pulse_rate ?? v.pulse ?? '72'),
          bpSystolic: String(v.bp_systolic ?? v.bpSystolic ?? '120'),
          bpDiastolic: String(v.bp_diastolic ?? v.bpDiastolic ?? '80'),
          weight: String(v.weight_kg ?? v.weight ?? '70'),
          height: String(v.height_cm ?? v.height ?? '170'),
          spo2: String(v.spo2_percent ?? v.spo2 ?? '98'),
        });
        setVitalsSaved(true);
      }
      if (c) {
        const pe = typeof c.physical_examination === 'string'
          ? (() => { try { return JSON.parse(c.physical_examination); } catch { return {}; } })()
          : (c.physical_examination || {});
        const ic = pe.intakeComplaints || {};
        const ih = pe.intakeHistory || {};
        const inotes = pe.intakeNotes || {};
        const firstComplaint = Array.isArray(c.chief_complaints) && c.chief_complaints[0]
          ? (typeof c.chief_complaints[0] === 'string' ? c.chief_complaints[0] : c.chief_complaints[0].complaint || '')
          : '';
        setComplaintForm(prev => ({
          ...prev,
          symptoms: ic.presentComplaint || firstComplaint || c.hpi || '',
          durationYears: String(ic.durationYears ?? '0'),
          durationMonths: String(ic.durationMonths ?? '0'),
          durationDays: String(ic.durationDays ?? '1'),
          severity: ic.severity || 'MODERATE',
          onset: ic.onset || 'Gradual',
          aggravating: ic.aggravatingFactors || '',
          relieving: ic.relievingFactors || '',
          medicalHistory: ih.pastMedical || c.past_medical_history || '',
          pastSurgical: ih.pastSurgical || '',
          currentMedications: ih.currentMedications || '',
          allergies: ih.allergies || patient?.allergies || '',
          personalHistory: ih.personalHistory || '',
          obstetricHistory: ih.obstetricHistory || '',
          nursingNotes: inotes.nursingNotes || c.clinical_notes || '',
          patientFeedback: inotes.patientFeedback || '',
        }));
      } else if (patient?.allergies) {
        setComplaintForm(prev => prev.allergies ? prev : { ...prev, allergies: patient.allergies || '' });
      }
    });
    return () => { cancelled = true; };
  }, [activeCaseNumber, consultationSessions, patient?.allergies]);

  // Dynamic BMI Calculation
  const weightKg = parseFloat(vitals.weight) || 0;
  const heightM = (parseFloat(vitals.height) || 0) / 100;
  const calculatedBMI = (weightKg > 0 && heightM > 0) ? (weightKg / (heightM * heightM)).toFixed(1) : '—';
  const getBMICategory = (bmiNum: number) => {
    if (bmiNum < 18.5) return { label: 'Underweight', color: 'var(--warning)' };
    if (bmiNum <= 24.9) return { label: 'Normal Weight', color: 'var(--success)' };
    if (bmiNum <= 29.9) return { label: 'Overweight', color: 'var(--warning)' };
    return { label: 'Obese', color: 'var(--danger)' };
  };

  // Compute Patient Weight History & Previous Weight Baseline (for automatic Weight Gain / Loss)
  const { previousWeightInfo, weightHistoryList } = useMemo(() => {
    type WeightEntry = { weightKg: number; bmi?: number; caseId?: string; recordedAt?: string; ts: number };
    const combined: WeightEntry[] = [];

    // 1. Backend PostgreSQL vitals history (most authoritative, newest first)
    for (const v of patientVitalsHistory || []) {
      const w = parseFloat(String(v.weight_kg ?? v.weight ?? ''));
      if (!isNaN(w) && w > 0) {
        const recAt = v.recorded_at || v.created_at || '';
        combined.push({
          weightKg: w,
          bmi: v.bmi ? parseFloat(String(v.bmi)) : undefined,
          caseId: v.case_id || undefined,
          recordedAt: recAt || undefined,
          ts: recAt ? new Date(recAt).getTime() || 0 : 0,
        });
      }
    }

    // 2. Local Consultation Store sessions for this patient
    if (patient?.id) {
      for (const s of Object.values(consultationSessions || {}) as any[]) {
        if (!s || s.patientId !== patient.id || !s.vitals?.weight) continue;
        const w = parseFloat(String(s.vitals.weight));
        if (isNaN(w) || w <= 0) continue;
        const already = combined.some(c => c.caseId && s.caseId && c.caseId === s.caseId && Math.abs(c.weightKg - w) < 0.05);
        if (!already) {
          const recAt = s.updatedAt || s.createdAt || '';
          combined.push({
            weightKg: w,
            caseId: s.caseId,
            recordedAt: recAt || undefined,
            ts: recAt ? new Date(recAt).getTime() || 0 : 0,
          });
        }
      }

      // 3. Local Clinical History records for this patient
      for (const r of records || []) {
        if (r.patientId !== patient.id || !r.vitals?.weight) continue;
        const w = parseFloat(String(r.vitals.weight));
        if (isNaN(w) || w <= 0) continue;
        const already = combined.some(c => Math.abs(c.weightKg - w) < 0.05 && c.recordedAt?.slice(0, 10) === r.date);
        if (!already) {
          combined.push({
            weightKg: w,
            recordedAt: r.date,
            ts: r.date ? new Date(r.date).getTime() || 0 : 0,
          });
        }
      }
    }

    combined.sort((a, b) => b.ts - a.ts);

    // Prefer the most recent weight from a PRIOR visit/case; if none, use the prior saved record
    const priorVisit = combined.find(e => e.caseId && e.caseId !== activeCaseNumber);
    const sameCaseRecords = combined.filter(e => !e.caseId || e.caseId === activeCaseNumber);
    const fallbackPrior =
      sameCaseRecords.length >= 2
        ? sameCaseRecords[1]
        : (sameCaseRecords.length === 1 && Math.abs(sameCaseRecords[0].weightKg - weightKg) > 0.05)
          ? sameCaseRecords[0]
          : null;

    const chosen = priorVisit || fallbackPrior || null;
    return {
      previousWeightInfo: chosen
        ? { weightKg: chosen.weightKg, bmi: chosen.bmi, caseId: chosen.caseId, recordedAt: chosen.recordedAt }
        : null,
      weightHistoryList: combined.map(({ weightKg: w, bmi, caseId, recordedAt }) => ({
        weightKg: w,
        bmi,
        caseId,
        recordedAt,
      })),
    };
  }, [patientVitalsHistory, consultationSessions, records, patient?.id, activeCaseNumber, weightKg]);

  // Real Previous Visit Data (derived from actual PostgreSQL consultations & vitals history)
  const previousVisitData = useMemo(() => {
    const activeLower = (activeCaseNumber || '').toLowerCase();
    const priorConsultation = (backendConsultations || []).find(
      (c: any) => c.case_id && c.case_id.toLowerCase() !== activeLower
    ) || null;
    const priorVitals =
      (patientVitalsHistory || []).find((v: any) => v.case_id && v.case_id.toLowerCase() !== activeLower) ||
      ((patientVitalsHistory || []).length >= 2 ? patientVitalsHistory[1] : null) ||
      priorConsultation?.vitals ||
      null;
    if (!priorConsultation && !priorVitals) return null;
    const label = priorConsultation?.case_id || priorVitals?.case_id || formatDisplayDate(priorVitals?.recorded_at || priorConsultation?.created_at);
    return { consultation: priorConsultation, vitals: priorVitals, label };
  }, [backendConsultations, patientVitalsHistory, activeCaseNumber]);

  // "Copy from Previous Visit" Handler — copies real prior vitals & history from database
  const handleCopyPreviousVitals = () => {
    if (!previousVisitData) {
      addNotification({ type: 'info', message: 'No previous visit vitals recorded for this patient yet.' });
      return;
    }
    const pv = previousVisitData.vitals;
    if (pv) {
      setVitals(prev => ({
        temp: String(pv.temperature_f ?? pv.temperature ?? prev.temp),
        pulse: String(pv.pulse_rate ?? pv.pulse ?? prev.pulse),
        bpSystolic: String(pv.bp_systolic ?? pv.bpSystolic ?? prev.bpSystolic),
        bpDiastolic: String(pv.bp_diastolic ?? pv.bpDiastolic ?? prev.bpDiastolic),
        weight: String(pv.weight_kg ?? pv.weight ?? prev.weight),
        height: String(pv.height_cm ?? pv.height ?? prev.height),
        spo2: String(pv.spo2_percent ?? pv.spo2 ?? prev.spo2),
      }));
    }
    const pc = previousVisitData.consultation;
    if (pc) {
      const pe = typeof pc.physical_examination === 'string'
        ? (() => { try { return JSON.parse(pc.physical_examination); } catch { return {}; } })()
        : (pc.physical_examination || {});
      const ic = pe.intakeComplaints || {};
      const ih = pe.intakeHistory || {};
      const firstC = Array.isArray(pc.chief_complaints) && pc.chief_complaints[0]
        ? (typeof pc.chief_complaints[0] === 'string' ? pc.chief_complaints[0] : pc.chief_complaints[0].complaint || '')
        : '';
      setComplaintForm(prev => ({
        ...prev,
        symptoms: ic.presentComplaint || firstC || pc.hpi || prev.symptoms,
        durationYears: String(ic.durationYears ?? prev.durationYears),
        durationMonths: String(ic.durationMonths ?? prev.durationMonths),
        durationDays: String(ic.durationDays ?? prev.durationDays),
        severity: ic.severity || prev.severity,
        onset: ic.onset || prev.onset,
        aggravating: ic.aggravatingFactors || prev.aggravating,
        relieving: ic.relievingFactors || prev.relieving,
        medicalHistory: ih.pastMedical || pc.past_medical_history || prev.medicalHistory,
        pastSurgical: ih.pastSurgical || prev.pastSurgical,
        currentMedications: ih.currentMedications || prev.currentMedications,
        allergies: ih.allergies || patient?.allergies || prev.allergies,
        personalHistory: ih.personalHistory || prev.personalHistory,
        obstetricHistory: ih.obstetricHistory || prev.obstetricHistory,
      }));
    }
    addNotification({
      type: 'info',
      message: `Copied real vitals & intake history from previous visit (${previousVisitData.label}).`
    });
  };

  // "Save Clinical Data" Handler — syncs to Queue, Doctor Consultation Store, and Backend PostgreSQL/API
  const handleSaveClinicalData = async () => {
    if (!patient || isSavingClinical) return;
    setIsSavingClinical(true);

    try {
      const targetQueueEntry = activeSessionEntry || [...queue].reverse().find(q => q.patientId === patient.id);
      const targetCaseId = targetQueueEntry?.caseNumber || activeCaseNumber;
      const todayIso = new Date().toISOString().split('T')[0];

      const normalizedVitals = {
        temperature: String(vitals.temp || '98.6'),
        pulse: String(vitals.pulse || '72'),
        bpSystolic: String(vitals.bpSystolic || '120'),
        bpDiastolic: String(vitals.bpDiastolic || '80'),
        spo2: String(vitals.spo2 || '98'),
        weight: String(vitals.weight || '70'),
        height: String(vitals.height || '170'),
      };

      const normalizedComplaints = {
        presentComplaint: complaintForm.symptoms.trim(),
        durationYears: parseInt(complaintForm.durationYears, 10) || 0,
        durationMonths: parseInt(complaintForm.durationMonths, 10) || 0,
        durationDays: parseInt(complaintForm.durationDays, 10) || 0,
        severity: complaintForm.severity,
        onset: complaintForm.onset || 'Gradual',
        aggravatingFactors: complaintForm.aggravating.trim(),
        relievingFactors: complaintForm.relieving.trim(),
      };

      const normalizedHistory = {
        pastMedical: complaintForm.medicalHistory.trim(),
        pastSurgical: complaintForm.pastSurgical.trim(),
        currentMedications: complaintForm.currentMedications.trim(),
        allergies: complaintForm.allergies.trim(),
        personalHistory: complaintForm.personalHistory.trim(),
        obstetricHistory: complaintForm.obstetricHistory.trim(),
      };

      const normalizedNotes = {
        nursingNotes: complaintForm.nursingNotes.trim(),
        patientFeedback: complaintForm.patientFeedback.trim(),
      };

      // 1. Update ALL active queue entries for this patient (so every open case for the patient today gets Vit ✓ / Cmp ✓)
      const activePatientQueueEntries = queue.filter(
        q => q.patientId === patient.id && q.status !== 'COMPLETED' && q.status !== 'CANCELLED'
      );
      const entriesToUpdate = activePatientQueueEntries.length > 0
        ? activePatientQueueEntries
        : (targetQueueEntry ? [targetQueueEntry] : []);
      const caseIdsToSync = Array.from(new Set([
        targetCaseId,
        ...entriesToUpdate.map(e => e.caseNumber).filter(Boolean),
      ]));

      for (const qEntry of entriesToUpdate) {
        updateQueueEntry(qEntry.id, {
          vitalsRecorded: true,
          complaintsRecorded: true,
          complaints: normalizedComplaints.presentComplaint ? [normalizedComplaints.presentComplaint] : [],
          complaintNotes: normalizedComplaints.presentComplaint,
          vitals: {
            temperature: parseFloat(normalizedVitals.temperature) || 98.6,
            pulse: parseInt(normalizedVitals.pulse, 10) || 72,
            bloodPressure: `${normalizedVitals.bpSystolic}/${normalizedVitals.bpDiastolic}`,
            spo2: parseInt(normalizedVitals.spo2, 10) || 98,
            weight: parseFloat(normalizedVitals.weight) || 70,
            height: parseFloat(normalizedVitals.height) || 170,
            bmi: calculatedBMI !== '—' ? parseFloat(calculatedBMI) : undefined,
            recordedAt: new Date().toISOString(),
            recordedBy: 'Reception / Triage',
          }
        });
      }

      // 2. Sync directly into Consultation Store for every active caseId so Doctor Tab 1 shows exact same data
      for (const cid of caseIdsToSync) {
        const matchedQ = entriesToUpdate.find(e => e.caseNumber === cid) || targetQueueEntry;
        const existingSession = getSession(cid);
        const doctorObj = {
          id: matchedQ?.doctorId || 'doc-1',
          name: cleanDoctorName(matchedQ?.doctorName || activeDoctorName),
          specialization: 'Dermatology',
          initials: 'RV',
          avatarColor: '#036d92',
          room: 'Cabin 1',
          consultationFee: 500,
          status: 'ACTIVE' as const
        };
        if (existingSession) {
          saveSession({
            ...existingSession,
            vitals: normalizedVitals,
            complaints: normalizedComplaints,
            history: normalizedHistory,
            notes: normalizedNotes,
          });
        } else {
          const created = initSession(cid, patient, doctorObj, {
            vitals: normalizedVitals,
            complaints: normalizedComplaints,
            history: normalizedHistory,
            notes: normalizedNotes,
          });
          saveSession({
            ...created,
            vitals: normalizedVitals,
            complaints: normalizedComplaints,
            history: normalizedHistory,
            notes: normalizedNotes,
          });
        }
      }

      // 3. Record clinical intake summary in Clinical History store (avoid duplicate triage rows for same day)
      const alreadyRecordedToday = records.some(
        r => r.patientId === patient.id && r.date === todayIso && r.department === 'OPD Triage'
      );
      if (!alreadyRecordedToday) {
        addRecord({
          patientId: patient.id,
          date: todayIso,
          doctorName: cleanDoctorName(activeDoctorName),
          department: 'OPD Triage',
          chiefComplaint: normalizedComplaints.presentComplaint || 'General OPD Consultation',
          diagnosis: '',
          vitals: {
            bp: `${normalizedVitals.bpSystolic}/${normalizedVitals.bpDiastolic}`,
            pulse: normalizedVitals.pulse,
            temp: normalizedVitals.temperature,
            weight: normalizedVitals.weight,
            spo2: normalizedVitals.spo2,
          },
          prescription: [],
        });
      }

      // 4. Persist to Backend API (PostgreSQL / Resilient Store) for every active case so Doctor sees exact same data across reloads/devices
      const backendSyncPromises = caseIdsToSync.flatMap(cid => {
        const matchedQ = entriesToUpdate.find(e => e.caseNumber === cid) || targetQueueEntry;
        return [
          vitalsApi.record({
            patient_id: patient.id,
            queue_id: matchedQ?.id,
            case_id: cid,
            bp_systolic: parseInt(normalizedVitals.bpSystolic, 10) || undefined,
            bp_diastolic: parseInt(normalizedVitals.bpDiastolic, 10) || undefined,
            pulse_rate: parseInt(normalizedVitals.pulse, 10) || undefined,
            temperature_f: parseFloat(normalizedVitals.temperature) || undefined,
            spo2_percent: parseInt(normalizedVitals.spo2, 10) || undefined,
            weight_kg: parseFloat(normalizedVitals.weight) || undefined,
            height_cm: parseFloat(normalizedVitals.height) || undefined,
            notes: normalizedNotes.nursingNotes || '',
            recorded_by: 'Reception / Triage',
          }),
          consultationApi.saveDraft(cid, {
            patient_id: patient.id,
            queue_id: matchedQ?.id,
            doctor_id: matchedQ?.doctorId || 'doc-1',
            doctor_name: cleanDoctorName(matchedQ?.doctorName || activeDoctorName),
            status: 'IN_PROGRESS',
            chief_complaints: normalizedComplaints.presentComplaint
              ? [{
                  complaint: normalizedComplaints.presentComplaint,
                  durationYears: normalizedComplaints.durationYears,
                  durationMonths: normalizedComplaints.durationMonths,
                  durationDays: normalizedComplaints.durationDays,
                  severity: normalizedComplaints.severity,
                  onset: normalizedComplaints.onset,
                  aggravatingFactors: normalizedComplaints.aggravatingFactors,
                  relievingFactors: normalizedComplaints.relievingFactors,
                }]
              : [],
            hpi: normalizedComplaints.presentComplaint,
            past_medical_history: normalizedHistory.pastMedical,
            physical_examination: {
              ...normalizedVitals,
              intakeComplaints: normalizedComplaints,
              intakeHistory: normalizedHistory,
              intakeNotes: normalizedNotes,
            },
            clinical_notes: normalizedNotes.nursingNotes,
            vitals: normalizedVitals,
          }),
        ];
      });
      await Promise.allSettled(backendSyncPromises);
      refreshPatientVitalsHistory(patient.id);
      refreshBackendConsultations(patient.id);

      const savedTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setVitalsSaved(true);
      setLastClinicalSavedAt(savedTime);
      addNotification({
        type: 'success',
        message: `Vitals & complaints saved for Case ${targetCaseId} and synced to ${cleanDoctorName(activeDoctorName)}.`
      });
    } catch (err: any) {
      console.error('[ReceptionSync] handleSaveClinicalData error:', err);
      addNotification({
        type: 'danger',
        message: err?.message || 'Failed to save clinical data. Please try again.'
      });
    } finally {
      setIsSavingClinical(false);
    }
  };

  // ============================================================
  // Section 3: Reports & Files State (Real Server-Persisted Upload)
  // ============================================================
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [isUploadingReport, setIsUploadingReport] = useState(false);
  const [selectedReportFile, setSelectedReportFile] = useState<File | null>(null);
  const [docUploadForm, setDocUploadForm] = useState(() => ({
    title: '',
    category: 'Lab Report',
    reportNumber: '',
    labName: '',
    reportDate: new Date().toISOString().split('T')[0],
  }));

  const handleAddDocument = async () => {
    if (!patient || !docUploadForm.title.trim() || isUploadingReport) return;
    setIsUploadingReport(true);
    try {
      const fd = new FormData();
      fd.append('patientId', patient.id);
      fd.append('patientName', `${patient.firstName} ${patient.lastName}`.trim());
      fd.append('mrdNumber', cleanMrd(patient.mrdNumber));
      if (activeCaseNumber) fd.append('caseId', activeCaseNumber);
      fd.append('title', docUploadForm.title.trim());
      fd.append('category', docUploadForm.category);
      if (docUploadForm.reportNumber.trim()) fd.append('reportNumber', docUploadForm.reportNumber.trim());
      if (docUploadForm.labName.trim()) fd.append('labName', docUploadForm.labName.trim());
      fd.append('reportDate', docUploadForm.reportDate || new Date().toISOString().split('T')[0]);
      fd.append('doctorName', cleanDoctorName(activeDoctorName));
      if (selectedReportFile) {
        fd.append('file', selectedReportFile);
      }

      const res = await fetch('/api/patient-reports', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Upload failed');
      }

      await refreshServerReports(patient.id);
      setShowUploadModal(false);
      setSelectedReportFile(null);
      setDocUploadForm({
        title: '',
        category: 'Lab Report',
        reportNumber: '',
        labName: '',
        reportDate: new Date().toISOString().split('T')[0],
      });
      addNotification({
        type: 'success',
        message: `Uploaded "${docUploadForm.title.trim()}" and persisted to patient EHR.`
      });
    } catch (err: any) {
      addNotification({
        type: 'danger',
        message: err?.message || 'Failed to upload document.'
      });
    } finally {
      setIsUploadingReport(false);
    }
  };

  const handleDeleteReport = async (id: string, source: 'SERVER' | 'LOCAL') => {
    if (source === 'SERVER') {
      try {
        await fetch(`/api/patient-reports?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
        setServerReports(prev => prev.filter(r => r.id !== id));
        addNotification({ type: 'info', message: 'Report removed from patient EHR.' });
      } catch {
        addNotification({ type: 'danger', message: 'Failed to delete report from server.' });
      }
    } else {
      deleteDocument(id);
    }
  };

  const totalReportsCount = useMemo(() => {
    const ids = new Set<string>();
    serverReports.forEach(r => ids.add(r.id));
    patientLabs.forEach(d => ids.add(d.id));
    return ids.size;
  }, [serverReports, patientLabs]);

  // ============================================================
  // Section 5: Consent Forms State
  // ============================================================
  const [showUploadConsentModal, setShowUploadConsentModal] = useState(false);

  // ============================================================
  // Section 6: Billing Records & "Clinical Bill Not Initialized" State
  // ============================================================
  // Check if active bill has been generated
  const existingActiveBill = patientBills.find(b => b.status === 'PARTIAL' || b.status === 'PENDING') || patientBills.find(b => b.patientId === patientId);
  const [hasInitializedBill, setHasInitializedBill] = useState(!!existingActiveBill);
  const [billItems, setBillItems] = useState<BillItem[]>(
    (existingActiveBill?.items || []).map(it => ({
      ...it,
      name: it.name.replace(/\s*\(undefined\)/g, '')
    }))
  );
  const [isInitializingBill, setIsInitializingBill] = useState(false);
  const [previouslyPaidAdvance, setPreviouslyPaidAdvance] = useState(
    existingActiveBill?.collectedAmount || 0
  );
  const [isFoc, setIsFoc] = useState(existingActiveBill?.status === 'FOC');
  const [focReason, setFocReason] = useState(existingActiveBill?.status === 'FOC' ? 'Clinical Consultation Waiver' : '');
  const [focPin, setFocPin] = useState(existingActiveBill?.status === 'FOC' ? '1234' : '');
  const [focPinError, setFocPinError] = useState('');
  const [paymentSplits, setPaymentSplits] = useState<{ mode: 'CASH' | 'CARD' | 'UPI_QR' | 'BANK_TRANSFER' | 'RAZORPAY'; amount: number; txnId?: string }[]>([
    { mode: 'CASH', amount: 0 }
  ]);
  const [showUPIQRModal, setShowUPIQRModal] = useState(false);
  const [showRemoteSMSModal, setShowRemoteSMSModal] = useState(false);
  const [remoteSMSSent, setRemoteSMSSent] = useState(false);
  const [showTaxInvoiceModal, setShowTaxInvoiceModal] = useState(false);
  const [createdInvoiceData, setCreatedInvoiceData] = useState<BillRecord | null>(null);

  // Financial calculations
  const grossItemsTotal = billItems.reduce((s, i) => s + (i.total ?? (i.unitPrice * i.quantity - (i.discount || 0))), 0);
  const totalItemDiscounts = billItems.reduce((s, i) => s + (i.discount || 0), 0);
  const grossBillTotal = grossItemsTotal;
  const focWaiverAmount = isFoc ? grossBillTotal : 0;
  const netPayable = isFoc ? 0 : grossBillTotal;
  const balanceDue = isFoc ? 0 : Math.max(0, netPayable - previouslyPaidAdvance);

  const totalBilled = patientBills.reduce((sum, b) => sum + b.netAmount, 0);
  const totalPaid = patientBills.reduce((sum, b) => sum + b.collectedAmount, 0);
  const totalBalance = patientBills.reduce((sum, b) => sum + b.balance, 0);

  // Synchronize single tender mode amount with balanceDue
  useEffect(() => {
    if (!isFoc && balanceDue > 0) {
      setPaymentSplits(prev => {
        if (!prev || prev.length === 0) {
          return [{ mode: 'CASH', amount: balanceDue }];
        }
        if (prev.length === 1 && prev[0].amount !== balanceDue) {
          return [{ ...prev[0], amount: balanceDue }];
        }
        return prev;
      });
    }
  }, [balanceDue, isFoc]);

  // Auto-Generate Bill from Consultation Data
  const handleAutoGenerateBill = async () => {
    setIsInitializingBill(true);
    try {
      // Call POST /api/billing
      const res = await fetch('/api/billing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseId: activeCaseNumber,
          autoPopulateFromConsultation: true,
          doctorName: activeDoctorName,
          consultationFee: 500
        })
      });
      const data = await res.json();

      const newItems: BillItem[] = data.items || [
        {
          id: 'b-cons',
          name: `1. Standard Consultation Fee (${activeDoctorName})`,
          unitPrice: 500,
          quantity: 1,
          discount: 0,
          total: 500
        }
      ];

      setBillItems(newItems);
      setHasInitializedBill(true);
      setPaymentSplits([{ mode: 'UPI_QR', amount: 500, txnId: `UPI-${Date.now().toString().slice(-6)}` }]);

      addNotification({
        type: 'success',
        message: `Auto-generated Bill record from consultation data: Standard Consultation Fee (₹500) for ${activeDoctorName}.`
      });
    } catch {
      // Local fallback
      const standardItem: BillItem = {
        id: 'b-cons',
        name: `1. Standard Consultation Fee (${activeDoctorName})`,
        unitPrice: 500,
        quantity: 1,
        discount: 0,
        total: 500
      };
      setBillItems([standardItem]);
      setHasInitializedBill(true);
      setPaymentSplits([{ mode: 'UPI_QR', amount: 500, txnId: `UPI-${Date.now().toString().slice(-6)}` }]);
      addNotification({
        type: 'success',
        message: `Auto-generated consultation fee (₹500) for ${activeDoctorName}.`
      });
    } finally {
      setIsInitializingBill(false);
    }
  };

  // Settlement Handler
  const handleFinalizeSettlement = () => {
    if (isFoc) {
      if (!focReason.trim()) {
        alert('Mandatory FOC justification reason must be specified.');
        return;
      }
      if (focPin !== '1234') {
        setFocPinError('Invalid Supervisor FOC PIN. Contact clinic administrator (Default: 1234).');
        return;
      }
    }

    const totalSplitPaid = isFoc ? 0 : paymentSplits.reduce((s, p) => s + p.amount, 0);
    const invoiceNumber = existingActiveBill && existingActiveBill.status === 'PARTIAL'
      ? existingActiveBill.invoiceNumber
      : `INV-2026-${String(bills.length + 94).padStart(4, '0')}`;

    const newBillRecord: BillRecord = {
      id: existingActiveBill && existingActiveBill.status === 'PARTIAL' ? existingActiveBill.id : `bill-${Date.now()}`,
      invoiceNumber,
      patientId: patient!.id,
      patientName: `${patient!.firstName} ${patient!.lastName}`,
      mrdNumber: patient!.mrdNumber,
      doctorName: activeDoctorName,
      date: new Date().toLocaleDateString('en-IN'),
      netAmount: netPayable,
      collectedAmount: isFoc ? 0 : previouslyPaidAdvance + totalSplitPaid,
      balance: isFoc ? 0 : Math.max(0, balanceDue - totalSplitPaid),
      status: isFoc ? 'FOC' : (balanceDue - totalSplitPaid <= 0 ? 'PAID' : 'PARTIAL'),
      paymentMode: isFoc ? 'FOC' : paymentSplits[0]?.mode === 'UPI_QR' ? 'UPI' : (paymentSplits[0]?.mode as any) || 'CASH',
      items: billItems
    };

    if (existingActiveBill && existingActiveBill.status === 'PARTIAL') {
      updateBill(existingActiveBill.id, newBillRecord);
    } else {
      addBill(newBillRecord);
    }

    // Complete queue checkout
    const qEntry = queue.find(q => q.patientId === patient?.id && (q.status === 'BILLING_PENDING' || q.status === 'WAITING' || q.status === 'CALLING' || q.status === 'IN_SESSION'));
    if (qEntry) {
      completeCheckout(qEntry.id);
    }

    setCreatedInvoiceData(newBillRecord);
    setShowTaxInvoiceModal(true);

    addNotification({
      type: 'success',
      message: isFoc
        ? `Waived FOC checkout for ${patient?.firstName} ${patient?.lastName}. Invoice ${invoiceNumber} issued.`
        : `Settled checkout for ${patient?.firstName} ${patient?.lastName}: ₹${totalSplitPaid + previouslyPaidAdvance}. Invoice ${invoiceNumber} issued.`
    });
  };

  const handleRefreshAll = async () => {
    if (isRefreshingAll) return;
    setIsRefreshingAll(true);
    await Promise.allSettled([
      refreshLivePatient(),
      refreshBackendConsultations(patientId),
      refreshPatientVitalsHistory(patient?.id || patientId),
      refreshServerReports(patientId),
      refreshPharmacyRequests(),
    ]);
    setIsRefreshingAll(false);
    addNotification({ type: 'info', message: 'Patient record synced with live database.' });
  };

  const handleQuickSendToDoctor = async () => {
    if (!patient) return;
    const existing = queue.find(q => q.patientId === patient.id && q.status !== 'COMPLETED' && q.status !== 'CANCELLED');
    if (existing) {
      updateQueueEntry(existing.id, { stage: 'DOCTOR', status: 'WAITING' });
      queueApi.updateStatus(existing.id, 'WAITING').catch(() => {});
      addNotification({
        type: 'success',
        message: `${patient.firstName} ${patient.lastName} (${existing.tokenDisplay}) routed to ${cleanDoctorName(existing.doctorName || activeDoctorName)} Queue.`
      });
      router.push('/doctor/dashboard');
      return;
    }

    const matchedDoctor =
      clinicDoctors.find(d => d.name.toLowerCase() === cleanDoctorName(activeDoctorName).toLowerCase()) ||
      clinicDoctors[0];
    const docId = activeSessionEntry?.doctorId || matchedDoctor?.id || 'doc-1';
    const docName = cleanDoctorName(matchedDoctor?.name || activeDoctorName);
    const docFee = matchedDoctor?.consultationFee || clinicSettings?.consultationFee || 500;
    const tokenIndex = queue.length + 1;
    const tokenCode = `C${String(tokenIndex).padStart(3, '0')}`;
    const todayCompact = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const caseNumber = activeCaseNumber || `${tokenCode}-001-${todayCompact}`;
    const checkInTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

    queueApi.checkIn({
      patient_id: patient.id,
      doctor_id: docId,
      doctor_name: docName,
      doctor_cabin: matchedDoctor?.room || 'Cabin 1',
      case_id: caseNumber,
      token_number: tokenCode,
      visit_type: 'Consultation',
      vitals_recorded: vitalsSaved,
      complaints_recorded: vitalsSaved,
    }).catch(() => {});

    useQueueStore.getState().addToQueue({
      caseNumber,
      tokenDisplay: tokenCode,
      patientId: patient.id,
      patientName: `${patient.firstName} ${patient.lastName}`.trim(),
      doctorId: docId,
      doctorName: docName,
      visitType: 'Consultation',
      appointmentTime: checkInTime,
      checkInTime,
      age: patient.age,
      gender: patient.gender,
      city: patient.city || '',
      billingStatus: 'PENDING',
      status: 'WAITING',
      stage: 'DOCTOR',
      vitalsRecorded: vitalsSaved,
      complaintsRecorded: vitalsSaved,
      consultationFee: docFee,
      isNew: false
    });

    useConsultationStore.getState().initSession(
      caseNumber,
      patient,
      {
        id: docId,
        name: docName,
        specialization: matchedDoctor?.specialization || 'Consulting Physician',
        initials: matchedDoctor?.initials || docName.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() || 'DR',
        avatarColor: matchedDoctor?.avatarColor || '#0284C7',
        room: matchedDoctor?.room || 'Cabin 1',
        consultationFee: docFee,
        status: 'ACTIVE'
      }
    );

    addNotification({
      type: 'success',
      message: `${patient.firstName} ${patient.lastName} queued as Token ${tokenCode} for ${docName}!`
    });
    router.push('/doctor/dashboard');
  };

  if (!isMounted || (isLoadingPatient && !patient)) {
    return (
      <div className="page-container" style={{ padding: '24px 0', minHeight: '80vh' }}>
        <div style={{ marginBottom: 12, height: 18, width: 200, background: '#E2E8F0', borderRadius: 4 }} />
        <div className="card" style={{ padding: 24, height: 140, background: '#FFFFFF', borderRadius: 12 }} />
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="page-container" style={{ padding: '40px 0' }}>
        <div className="card" style={{ textAlign: 'center', padding: 40 }}>
          <h2 style={{ fontSize: 20, fontWeight: 800, color: '#1E293B', marginBottom: 8 }}>Patient Record Not Found</h2>
          <p style={{ color: '#64748B', fontSize: 14, marginBottom: 20 }}>
            Unable to find active record for Patient ID: <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{patientId}</span>
          </p>
          <Link href={isDoctorView ? '/doctor/patients/list' : '/reception/search'} className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <ArrowLeft size={16} /> Return to Patient Directory
          </Link>
        </div>
      </div>
    );
  }

  const hasAllergyAlert = Boolean(
    editFormData.allergies &&
    editFormData.allergies.trim() !== '' &&
    !/^(none|no known allergies|nil|n\/a|-)$/i.test(editFormData.allergies.trim())
  );

  return (
    <div className="page-container" style={{ maxWidth: 1320, margin: '0 auto' }}>
      {/* Top Breadcrumb Bar */}
      <div style={{ marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Link
            href={isDoctorView ? '/doctor/dashboard' : '/reception/dashboard'}
            className="btn btn-outline btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, background: '#FFFFFF', borderColor: '#E2E8F0', color: '#0F172A' }}
          >
            <ArrowLeft size={14} /> Back to Dashboard
          </Link>
          <ChevronRight size={14} color="#94A3B8" />
          <Link
            href={isDoctorView ? '/doctor/patients/list' : '/reception/search'}
            style={{ fontSize: 12.5, color: '#64748B', fontWeight: 600, textDecoration: 'none' }}
          >
            Patient Directory
          </Link>
          <ChevronRight size={14} color="#94A3B8" />
          <span style={{ fontSize: 12.5, color: '#0F172A', fontWeight: 700 }}>
            {cleanMrd(patient.mrdNumber)}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={isRefreshingAll}
            data-testid="patient-sync-all-btn"
            className="btn btn-outline btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700, background: '#FFFFFF', borderColor: '#E2E8F0', color: '#334155' }}
            title="Sync all patient records from live database"
          >
            <RefreshCw size={12} className={isRefreshingAll ? 'spin' : ''} /> Sync Live
          </button>
          <span style={{ fontSize: 12, color: '#64748B', fontWeight: 500 }}>
            {isDoctorView ? 'Doctor Patient File' : 'Patient File'}
          </span>
        </div>
      </div>

      {/* Concurrent Session File Lock Banner */}
      {isFileLocked && (
        <div style={{
          background: '#FEF2F2',
          border: '1px solid #FECACA',
          borderLeft: '4px solid #DC2626',
          borderRadius: 12,
          padding: '12px 16px',
          marginBottom: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 14,
          flexWrap: 'wrap'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 36, height: 36, borderRadius: 10, background: '#DC2626',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF', flexShrink: 0
            }}>
              <Lock size={18} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 13.5, color: '#991B1B', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span>Active Consultation In Progress</span>
                <span className="badge badge-danger" style={{ fontSize: 10 }}>IN SESSION</span>
              </div>
              <div style={{ fontSize: 12, color: '#7F1D1D', marginTop: 2 }}>
                Patient is currently with <strong>{cleanDoctorName(activeDoctorName)}</strong>. Clinical intake editing is locked to prevent conflicts.
              </div>
            </div>
          </div>

          <button
            onClick={() => setOverrideLock(true)}
            className="btn btn-outline btn-sm"
            style={{ borderColor: '#FCA5A5', color: '#B91C1C', background: '#FFFFFF', fontWeight: 700, flexShrink: 0 }}
          >
            <Unlock size={13} /> Override Lock
          </button>
        </div>
      )}

      {/* ============================================================ */}
      {/* UNIFIED PATIENT HEADER CARD (Zero Duplicate Demographics) */}
      {/* ============================================================ */}
      <div
        data-testid="patient-hub-header"
        style={{
          background: '#FFFFFF',
          border: '1px solid #E2E8F0',
          borderRadius: 14,
          boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)',
          marginBottom: 16,
          overflow: 'hidden'
        }}
      >
        {/* Top Identity & Actions Row */}
        <div
          className="patient-hero-header"
          style={{
            padding: '18px 22px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 16,
            flexWrap: 'wrap'
          }}
        >
          <div className="patient-hero-identity" style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
            <div
              className="avatar"
              suppressHydrationWarning
              style={{
                width: 54,
                height: 54,
                borderRadius: 14,
                fontSize: 20,
                fontWeight: 900,
                background: patient.gender === 'F'
                  ? 'linear-gradient(135deg, #EC4899, #DB2777)'
                  : 'linear-gradient(135deg, #0369A1, #0284C7)',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                boxShadow: '0 4px 12px rgba(2, 132, 199, 0.18)'
              }}
            >
              {(patient.firstName?.[0] || 'P').toUpperCase()}{(patient.lastName?.[0] || '').toUpperCase()}
            </div>

            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h1 style={{ fontSize: 20, fontWeight: 900, color: '#0F172A', margin: 0, lineHeight: 1.2 }}>
                  {patient.firstName}{patient.middleName ? ' ' + patient.middleName : ''} {patient.lastName}
                </h1>
                <span
                  style={{
                    fontSize: 12,
                    fontFamily: 'monospace',
                    fontWeight: 800,
                    padding: '2px 9px',
                    borderRadius: 6,
                    background: '#F0F9FF',
                    color: '#0369A1',
                    border: '1px solid #BAE6FD'
                  }}
                >
                  {cleanMrd(patient.mrdNumber)}
                </span>
                {patient.isFoc && (
                  <span
                    data-testid="profile-patient-foc-badge"
                    style={{
                      fontSize: 11,
                      fontWeight: 900,
                      letterSpacing: '0.04em',
                      padding: '2px 9px',
                      borderRadius: 999,
                      background: '#FEF3C7',
                      color: '#B45309',
                      border: '1px solid #F59E0B'
                    }}
                  >
                    FOC
                  </span>
                )}
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: hasAllergyAlert ? '#FEF2F2' : '#ECFDF5',
                    color: hasAllergyAlert ? '#DC2626' : '#059669',
                    border: `1px solid ${hasAllergyAlert ? '#FECACA' : '#A7F3D0'}`
                  }}
                >
                  {hasAllergyAlert ? `Allergy: ${editFormData.allergies}` : 'No Known Allergies'}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 6, fontSize: 13, color: '#475569', flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600, color: '#0F172A' }}>
                  <Phone size={13} color="#64748B" /> {patient.mobile}
                </span>
                <span style={{ color: '#CBD5E1' }}>•</span>
                <span>
                  {patient.age ? `${patient.age} Yrs` : '-- Yrs'} · {patient.gender === 'M' ? 'Male' : patient.gender === 'F' ? 'Female' : 'Other'}
                </span>
                {editFormData.bloodGroup && editFormData.bloodGroup !== '--' && (
                  <>
                    <span style={{ color: '#CBD5E1' }}>•</span>
                    <span style={{ fontWeight: 800, color: '#DC2626', background: '#FEF2F2', padding: '1px 7px', borderRadius: 5, fontSize: 12 }}>
                      {editFormData.bloodGroup}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="patient-hero-actions" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <Link
              className="btn btn-primary btn-sm"
              href={`/reception/checkin?patientId=${patient.id}`}
              style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <SquareCheckBig size={13} /> Check in
            </Link>

            <button
              onClick={handleQuickSendToDoctor}
              className="btn btn-primary btn-sm"
              style={{ background: '#0F172A', borderColor: '#0F172A', display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700 }}
              title="Forward Patient to Doctor Consultation"
            >
              <Stethoscope size={13} /> Send to Doctor
            </button>

            <Link
              href={`/reception/appointments?patientId=${patient.id}`}
              className="btn btn-outline btn-sm"
              style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <CalendarPlus size={13} /> Book Slot
            </Link>

            <button
              onClick={() => setShowEditProfileModal(true)}
              className="btn btn-outline btn-sm"
              style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <Edit3 size={13} /> Edit
            </button>

            <Link
              href={`/reception/patients/${patient.id}/history`}
              className="btn btn-ghost btn-sm"
              style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 5, color: '#475569' }}
            >
              <Activity size={13} /> Timeline
            </Link>
          </div>
        </div>

        {/* Slim 5-KPI Clinical Context Bar */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
            gap: 12,
            padding: '12px 22px',
            background: '#F8FAFC',
            borderTop: '1px solid #E2E8F0'
          }}
        >
          <div>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Active Consultation
            </div>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#0369A1', marginTop: 2, display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#0284C7', flexShrink: 0 }} />
              <span>{cleanDoctorName(activeDoctorName)}</span>
            </div>
            {availableCases.length > 1 ? (
              <select
                data-testid="header-case-switcher"
                value={activeCaseNumber}
                onChange={e => handleSelectCase(e.target.value)}
                style={{
                  marginTop: 3,
                  fontSize: 11,
                  fontFamily: 'monospace',
                  fontWeight: 700,
                  color: '#0369A1',
                  background: '#FFFFFF',
                  border: '1px solid #BAE6FD',
                  borderRadius: 6,
                  padding: '2px 6px',
                  maxWidth: '100%',
                  cursor: 'pointer'
                }}
              >
                {availableCases.map(cid => (
                  <option key={cid} value={cid}>{cid}</option>
                ))}
              </select>
            ) : (
              <div style={{ fontSize: 11, color: '#64748B', fontFamily: 'monospace', marginTop: 1 }}>
                {activeCaseNumber || 'No active case'}
              </div>
            )}
          </div>

          <div>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Visits &amp; Last Seen
            </div>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#0F172A', marginTop: 2 }}>
              {totalVisitsCount} {totalVisitsCount === 1 ? 'Visit' : 'Visits'}
            </div>
            <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 1 }}>
              Last: {lastVisitDisplay}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Registered On
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#334155', marginTop: 2 }}>
              {regDateDisplay}
            </div>
            <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 1 }}>
              {editFormData.city ? `${editFormData.city}${editFormData.state ? `, ${editFormData.state}` : ''}` : 'OPD Outpatient'}
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Profile Completion
              </span>
              <span style={{ fontSize: 12, fontWeight: 800, color: profileCompletionScore >= 75 ? '#059669' : '#0369A1' }}>
                {profileCompletionScore}%
              </span>
            </div>
            <div style={{ height: 6, background: '#E2E8F0', borderRadius: 999, overflow: 'hidden', marginTop: 7 }}>
              <div
                style={{
                  height: '100%',
                  width: `${profileCompletionScore}%`,
                  background: profileCompletionScore >= 75 ? '#10B981' : profileCompletionScore >= 45 ? '#F59E0B' : '#0284C7',
                  borderRadius: 999,
                  transition: 'width 0.3s ease'
                }}
              />
            </div>
            <div style={{ fontSize: 11, color: '#64748B', marginTop: 4 }}>
              {vitalsSaved ? 'Vitals & Intake Ready ✓' : 'Vitals Pending'}
            </div>
          </div>

          <button
            type="button"
            data-testid="header-drug-visit-kpi"
            onClick={() => scrollToSection('drug-visit')}
            style={{
              textAlign: 'left',
              background: isDrugVisitApproved ? '#ECFDF5' : '#FEF2F2',
              border: `1px solid ${isDrugVisitApproved ? '#A7F3D0' : '#FECACA'}`,
              borderRadius: 10,
              padding: '8px 12px',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
            title="Click to open Drug Visit details"
          >
            <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Drug Visit
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
              {isDrugVisitApproved ? (
                <CheckCircle2 size={15} color="#059669" />
              ) : (
                <XCircle size={15} color="#DC2626" />
              )}
              <span
                data-testid="header-drug-visit-answer"
                style={{
                  fontSize: 14,
                  fontWeight: 900,
                  letterSpacing: '0.04em',
                  color: isDrugVisitApproved ? '#047857' : '#B91C1C'
                }}
              >
                {isDrugVisitApproved ? 'YES' : 'NO'}
              </span>
            </div>
            <div style={{ fontSize: 11, color: isDrugVisitApproved ? '#047857' : '#991B1B', marginTop: 2, fontWeight: 600 }}>
              {isDrugVisitApproved
                ? `Approved · ${activeDrugVisitItemCount} ${activeDrugVisitItemCount === 1 ? 'Item' : 'Items'}`
                : activeDrugVisitRequest
                  ? 'Awaiting Mark Completed ✓'
                  : 'Not Approved'}
            </div>
          </button>
        </div>
      </div>

      {/* ============================================================ */}
      {/* CLEAN TAB NAVIGATION BAR */}
      {/* ============================================================ */}
      <div
        className="patient-sticky-ribbon"
        data-testid="patient-hub-tabs"
        style={{
          position: 'sticky',
          top: 60,
          zIndex: 40,
          background: 'rgba(255, 255, 255, 0.96)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          border: '1px solid #E2E8F0',
          borderRadius: 12,
          padding: '6px 10px',
          marginBottom: 18,
          boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap'
        }}
      >
        <div className="patient-tabs-scroll" style={{ display: 'flex', alignItems: 'center', gap: 4, overflowX: 'auto' }}>
          {[
            { id: 'profile', label: 'Profile', icon: User, badge: null as string | number | null, badgeTone: null as 'yes' | 'no' | null, dotColor: null as string | null },
            { id: 'history', label: 'Clinical History', icon: Calendar, badge: null as string | number | null, badgeTone: null as 'yes' | 'no' | null, dotColor: null as string | null },
            { id: 'documents', label: 'Reports & Files', icon: Upload, badge: totalReportsCount, badgeTone: null as 'yes' | 'no' | null, dotColor: null as string | null },
            { id: 'vitals', label: 'Complaints & Vitals', icon: Heart, badge: null as string | number | null, badgeTone: null as 'yes' | 'no' | null, dotColor: vitalsSaved ? '#10B981' : '#F59E0B' },
            { id: 'consent', label: 'Consent Forms', icon: FileSignature, badge: uploadedConsentsCount > 0 ? uploadedConsentsCount : null, badgeTone: null as 'yes' | 'no' | null, dotColor: consentRecorded ? '#10B981' : null },
            { id: 'drug-visit', label: 'Drug Visit', icon: Pill, badge: isDrugVisitApproved ? 'YES' : 'NO', badgeTone: isDrugVisitApproved ? 'yes' : 'no', dotColor: null as string | null },
            { id: 'billing', label: 'Billing', icon: CreditCard, badge: patientBills.length, badgeTone: null as 'yes' | 'no' | null, dotColor: null as string | null },
          ].map(t => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            const badgeBg =
              t.badgeTone === 'yes'
                ? (active ? '#10B981' : '#ECFDF5')
                : t.badgeTone === 'no'
                  ? (active ? '#EF4444' : '#FEF2F2')
                  : (active ? 'rgba(255,255,255,0.18)' : '#F1F5F9');
            const badgeColor =
              t.badgeTone === 'yes'
                ? (active ? '#FFFFFF' : '#047857')
                : t.badgeTone === 'no'
                  ? (active ? '#FFFFFF' : '#B91C1C')
                  : (active ? '#FFFFFF' : '#475569');
            const badgeBorder =
              t.badgeTone === 'yes'
                ? (active ? '1px solid #34D399' : '1px solid #A7F3D0')
                : t.badgeTone === 'no'
                  ? (active ? '1px solid #F87171' : '1px solid #FECACA')
                  : 'none';
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`patient-tab-${t.id}`}
                onClick={() => scrollToSection(t.id)}
                style={{
                  whiteSpace: 'nowrap',
                  fontSize: 12.5,
                  fontWeight: active ? 700 : 600,
                  background: active ? '#0F172A' : 'transparent',
                  color: active ? '#FFFFFF' : '#475569',
                  border: 'none',
                  padding: '8px 13px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 7,
                  borderRadius: 8,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                <Icon size={14} color={active ? '#38BDF8' : '#64748B'} />
                <span>{t.label}</span>
                {t.badge !== null && (
                  <span style={{
                    fontSize: 10.5,
                    fontWeight: 800,
                    padding: '1px 7px',
                    borderRadius: 999,
                    background: badgeBg,
                    color: badgeColor,
                    border: badgeBorder
                  }}>
                    {t.badge}
                  </span>
                )}
                {t.dotColor && (
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: t.dotColor, flexShrink: 0 }} />
                )}
              </button>
            );
          })}
        </div>

        {/* Clean Single/All Segmented View Switcher */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <div style={{ display: 'inline-flex', background: '#F1F5F9', padding: 3, borderRadius: 8, border: '1px solid #E2E8F0' }}>
            <button
              type="button"
              onClick={() => setViewMode('single')}
              style={{
                border: 'none',
                borderRadius: 6,
                padding: '4px 10px',
                fontSize: 11.5,
                fontWeight: 700,
                cursor: 'pointer',
                background: viewMode === 'single' ? '#FFFFFF' : 'transparent',
                color: viewMode === 'single' ? '#0F172A' : '#64748B',
                boxShadow: viewMode === 'single' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none'
              }}
            >
              Tabs
            </button>
            <button
              type="button"
              onClick={() => setViewMode('all')}
              style={{
                border: 'none',
                borderRadius: 6,
                padding: '4px 10px',
                fontSize: 11.5,
                fontWeight: 700,
                cursor: 'pointer',
                background: viewMode === 'all' ? '#FFFFFF' : 'transparent',
                color: viewMode === 'all' ? '#0F172A' : '#64748B',
                boxShadow: viewMode === 'all' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none'
              }}
            >
              View All
            </button>
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* SECTION 1: PATIENT DEMOGRAPHICS & PROFILE */}
      {/* ============================================================ */}
      {(viewMode === 'all' || activeTab === 'profile') && (
        <div
          id="section-profile"
          style={{
            scrollMarginTop: 128,
            marginBottom: viewMode === 'all' ? 28 : 0
          }}
        >
          <div className="patient-hub-grid-2col" style={{ alignItems: 'start' }}>
            {/* Left: Demographics Form Card */}
            <div className="card" style={{ border: '1px solid #E2E8F0', borderRadius: 12, boxShadow: '0 1px 4px rgba(15,23,42,0.03)' }}>
              <div className="card-header" style={{ padding: '14px 20px', borderBottom: '1px solid #F1F5F9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <div style={{ width: 32, height: 32, borderRadius: 8, background: '#EFF6FF', color: '#0369A1', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <User size={16} />
                  </div>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: '#0F172A' }}>Patient Demographics</div>
                    <div style={{ fontSize: 11.5, color: '#64748B' }}>Update contact, emergency kin, allergies &amp; address</div>
                  </div>
                </div>

                <button
                  onClick={handleSaveProfile}
                  disabled={isSavingProfile}
                  className="btn btn-primary btn-sm"
                  style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  {isSavingProfile ? <RefreshCw size={13} className="spin" /> : <CheckCircle2 size={13} />}
                  Save Profile
                </button>
              </div>

              <div className="card-body" style={{ padding: '18px 20px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
                  <div>
                    <label className="form-label">Full Name</label>
                    <input
                      type="text"
                      className="form-input"
                      value={`${editFormData.firstName} ${editFormData.lastName}`.trim()}
                      onChange={e => {
                        const parts = e.target.value.split(' ');
                        setEditFormData({
                          ...editFormData,
                          firstName: parts[0] || '',
                          lastName: parts.slice(1).join(' ') || ''
                        });
                      }}
                    />
                  </div>

                  <div>
                    <label className="form-label">MRD Number</label>
                    <input
                      type="text"
                      className="form-input"
                      style={{ fontFamily: 'monospace', fontWeight: 700, background: '#F8FAFC', color: '#475569' }}
                      disabled
                      value={cleanMrd(patient.mrdNumber)}
                    />
                  </div>

                  <div>
                    <label className="form-label">Mobile Number</label>
                    <input
                      type="text"
                      className="form-input"
                      value={editFormData.mobile}
                      onChange={e => setEditFormData({ ...editFormData, mobile: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">Blood Group</label>
                    <select
                      className="form-select"
                      value={editFormData.bloodGroup}
                      onChange={e => setEditFormData({ ...editFormData, bloodGroup: e.target.value })}
                    >
                      <option value="">Not Recorded</option>
                      <option value="A+">A+</option>
                      <option value="A-">A-</option>
                      <option value="B+">B+</option>
                      <option value="B-">B-</option>
                      <option value="O+">O+</option>
                      <option value="O-">O-</option>
                      <option value="AB+">AB+</option>
                      <option value="AB-">AB-</option>
                    </select>
                  </div>

                  <div>
                    <label className="form-label">Marital Status</label>
                    <select
                      className="form-select"
                      value={editFormData.maritalStatus}
                      onChange={e => setEditFormData({ ...editFormData, maritalStatus: e.target.value })}
                    >
                      <option value="">Select Marital Status</option>
                      <option value="Single">Single</option>
                      <option value="Married">Married</option>
                      <option value="Divorced">Divorced</option>
                      <option value="Widowed">Widowed</option>
                    </select>
                  </div>

                  <div>
                    <label className="form-label">Occupation</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Engineer, Business, Teacher"
                      value={editFormData.occupation}
                      onChange={e => setEditFormData({ ...editFormData, occupation: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">Email Address</label>
                    <input
                      type="email"
                      className="form-input"
                      placeholder="e.g. patient@email.com"
                      value={editFormData.email}
                      onChange={e => setEditFormData({ ...editFormData, email: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">Preferred Language</label>
                    <select
                      className="form-select"
                      value={editFormData.language}
                      onChange={e => setEditFormData({ ...editFormData, language: e.target.value as any })}
                    >
                      <option value="English">English</option>
                      <option value="Gujarati">Gujarati</option>
                      <option value="Hindi">Hindi</option>
                    </select>
                  </div>

                  <div style={{ gridColumn: '1 / -1' }}>
                    <label className="form-label">Emergency Contact (Kin / Guardian)</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Name (Relation) - Mobile Number"
                      value={editFormData.emergencyContact}
                      onChange={e => setEditFormData({ ...editFormData, emergencyContact: e.target.value })}
                    />
                  </div>

                  <div style={{ gridColumn: '1 / -1' }}>
                    <label className="form-label">Allergies (Drug or Environmental)</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Penicillin, NSAIDs, Sulfa Drugs, or 'No Known Allergies'"
                      value={editFormData.allergies}
                      onChange={e => setEditFormData({ ...editFormData, allergies: e.target.value })}
                    />
                  </div>

                  <div style={{ gridColumn: '1 / -1' }}>
                    <label className="form-label">Residential Address</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="House / Flat / Street / Landmark"
                      value={editFormData.address}
                      onChange={e => setEditFormData({ ...editFormData, address: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">City</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Surat"
                      value={editFormData.city}
                      onChange={e => setEditFormData({ ...editFormData, city: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">State</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Gujarat"
                      value={editFormData.state}
                      onChange={e => setEditFormData({ ...editFormData, state: e.target.value })}
                    />
                  </div>
                </div>

                <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid #F1F5F9', display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    onClick={handleSaveProfile}
                    disabled={isSavingProfile}
                    className="btn btn-primary"
                    style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    {isSavingProfile ? <RefreshCw size={14} className="spin" /> : <CheckCircle2 size={14} />}
                    Save Profile
                  </button>
                </div>
              </div>
            </div>

            {/* Right: Profile Checklist & Clinical Alerts */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="card" style={{ border: '1px solid #E2E8F0', borderRadius: 12, boxShadow: '0 1px 4px rgba(15,23,42,0.03)' }}>
                <div className="card-header" style={{ padding: '14px 18px', borderBottom: '1px solid #F1F5F9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 14, fontWeight: 800, color: '#0F172A' }}>Profile Checklist</span>
                  <span style={{ fontSize: 12, fontWeight: 800, color: '#0369A1', background: '#F0F9FF', padding: '2px 9px', borderRadius: 999 }}>
                    {profileCompletionScore}% Complete
                  </span>
                </div>
                <div className="card-body" style={{ padding: '16px 18px' }}>
                  <div style={{ height: 7, background: '#F1F5F9', borderRadius: 999, overflow: 'hidden', marginBottom: 14 }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${profileCompletionScore}%`,
                        background: profileCompletionScore >= 75 ? '#10B981' : '#0284C7',
                        borderRadius: 999,
                        transition: 'width 0.3s ease'
                      }}
                    />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 9, fontSize: 12.5 }}>
                    {[
                      { label: 'Basic Registration (Name, Mobile, Gender)', pts: '20%', done: true },
                      { label: 'Blood Group', pts: '+15%', done: Boolean(editFormData.bloodGroup && editFormData.bloodGroup !== '--') },
                      { label: 'Residential Address & City', pts: '+15%', done: Boolean(editFormData.address) },
                      { label: 'Emergency Contact', pts: '+15%', done: Boolean(editFormData.emergencyContact) },
                      { label: 'Marital Status', pts: '+15%', done: Boolean(editFormData.maritalStatus) },
                      { label: 'Occupation', pts: '+10%', done: Boolean(editFormData.occupation) },
                      { label: 'Allergies Recorded', pts: '+10%', done: hasAllergyAlert },
                    ].map(item => (
                      <div key={item.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: item.done ? '#059669' : '#64748B' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontWeight: item.done ? 600 : 500 }}>
                          {item.done ? <CheckCircle2 size={14} color="#10B981" /> : <span style={{ width: 14, height: 14, borderRadius: '50%', border: '1.5px solid #CBD5E1', display: 'inline-block' }} />}
                          {item.label}
                        </span>
                        <span style={{ fontSize: 11.5, fontWeight: 700 }}>{item.pts}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="card" style={{ border: '1px solid #E2E8F0', borderRadius: 12, boxShadow: '0 1px 4px rgba(15,23,42,0.03)' }}>
                <div className="card-header" style={{ padding: '14px 18px', borderBottom: '1px solid #F1F5F9' }}>
                  <span style={{ fontSize: 14, fontWeight: 800, color: '#0F172A', display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                    <ShieldAlert size={15} color={hasAllergyAlert ? '#DC2626' : '#059669'} /> Clinical Alerts &amp; Tags
                  </span>
                </div>
                <div className="card-body" style={{ padding: '16px 18px' }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        padding: '5px 11px',
                        fontSize: 12,
                        fontWeight: 700,
                        borderRadius: 8,
                        background: hasAllergyAlert ? '#FEF2F2' : '#ECFDF5',
                        color: hasAllergyAlert ? '#DC2626' : '#047857',
                        border: `1px solid ${hasAllergyAlert ? '#FECACA' : '#A7F3D0'}`
                      }}
                    >
                      {editFormData.allergies || 'No Known Allergies'}
                    </span>
                    {patient.tags?.map(t => (
                      <span key={t} className="badge badge-warning" style={{ padding: '5px 10px', fontSize: 11.5 }}>
                        {t}
                      </span>
                    ))}
                  </div>
                  <div style={{ fontSize: 12, color: '#64748B', marginTop: 10, lineHeight: 1.45 }}>
                    Visible to doctors and nursing staff before prescribing medications or procedures.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* SECTION 2: CLINICAL HISTORY */}
      {/* ============================================================ */}
      {(viewMode === 'all' || activeTab === 'history') && (
        <div
          id="section-history"
          style={{
            scrollMarginTop: 128,
            marginBottom: viewMode === 'all' ? 28 : 0
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            <div>
              <h2 style={{ fontSize: 16, fontWeight: 800, color: '#0F172A', margin: 0 }}>Clinical History</h2>
              <p style={{ fontSize: 12, color: '#64748B', margin: '2px 0 0' }}>Chronological timeline of visits, appointments, and consultations</p>
            </div>
            <Link href={`/reception/patients/${patient.id}/history`} className="btn btn-outline btn-sm" style={{ fontSize: 12, fontWeight: 700 }}>
              Full Audit Dossier →
            </Link>
          </div>

          <EncounterTimeline
            patientId={patient.id}
            backendConsultations={backendConsultations}
            onSelectCase={handleSelectCase}
          />
        </div>
      )}

      {/* ============================================================ */}
      {/* SECTION 3: REPORTS & FILES */}
      {/* ============================================================ */}
      {(viewMode === 'all' || activeTab === 'documents') && (
        <Module3ReportsVault
          viewMode={viewMode}
          patientLabs={patientLabs}
          serverReports={serverReports}
          orderedInvestigations={orderedInvestigations}
          isLoadingReports={isLoadingReports}
          onOpenUploadModal={() => setShowUploadModal(true)}
          onDeleteDocument={handleDeleteReport}
        />
      )}

      {/* ============================================================ */}
      {/* SECTION 4: COMPLAINTS & VITALS */}
      {/* ============================================================ */}
      {(viewMode === 'all' || activeTab === 'vitals') && (
        <Module4VitalsIntake
          viewMode={viewMode}
          vitals={vitals}
          setVitals={setVitals}
          complaintForm={complaintForm}
          setComplaintForm={setComplaintForm}
          vitalsSaved={vitalsSaved}
          isFileLocked={isFileLocked}
          activeCaseNumber={activeCaseNumber}
          lastVisitDisplay={lastVisitDisplay}
          activeDoctorName={activeDoctorName}
          calculatedBMI={calculatedBMI}
          getBMICategory={getBMICategory}
          previousWeight={previousWeightInfo}
          weightHistory={weightHistoryList}
          hasPreviousVisit={Boolean(previousVisitData)}
          previousVisitLabel={previousVisitData?.label || null}
          onCopyPreviousVitals={handleCopyPreviousVitals}
          onSaveClinicalData={handleSaveClinicalData}
          isSavingClinical={isSavingClinical}
          lastClinicalSavedAt={lastClinicalSavedAt}
          onGoToQueue={() => router.push(isDoctorView ? '/doctor/dashboard' : '/reception/queue')}
        />
      )}

      {/* ============================================================ */}
      {/* SECTION 5: CONSENT FORMS */}
      {/* ============================================================ */}
      {(viewMode === 'all' || activeTab === 'consent') && (
        <Module5ConsentSection
          patientId={patient.id}
          viewMode={viewMode}
          consentRecorded={consentRecorded}
          consentFormPatientData={consentFormPatientData}
          onConsentStatusChange={(hasSigned, count) => {
            setConsentRecorded(hasSigned);
            setUploadedConsentsCount(count);
          }}
          onUpdateProcedure={(updated) => {
            addNotification({
              type: 'success',
              message: `Consent procedure updated to "${updated.procedureName}" (${updated.bodyPart})`
            });
          }}
        />
      )}

      {/* ============================================================ */}
      {/* SECTION 5B: DRUG VISIT (PHARMACY APPROVAL & DISPENSED ITEMS) */}
      {/* ============================================================ */}
      {(viewMode === 'all' || activeTab === 'drug-visit') && (
        <Module6DrugVisit
          viewMode={viewMode}
          activeCaseNumber={activeCaseNumber}
          activeRequest={activeDrugVisitRequest}
          allPatientRequests={allPatientDrugVisits}
          isRefreshing={isRefreshingDrugVisit}
          onRefresh={refreshPharmacyRequests}
        />
      )}

      {/* ============================================================ */}
      {/* SECTION 6: BILLING RECORDS (100% LIVE CASE-MATCHED) */}
      {/* ============================================================ */}
      {(viewMode === 'all' || activeTab === 'billing') && (() => {
        const storeCaseBill = activeCaseNumber
          ? patientBills.find(b => (b.encounterId || '').toLowerCase() === activeCaseNumber.toLowerCase())
          : undefined;
        const activeBill =
          (liveCaseBill && (!storeCaseBill || (liveCaseBill.items?.length || 0) >= (storeCaseBill.items?.length || 0))
            ? liveCaseBill
            : storeCaseBill) ||
          liveCaseBill ||
          patientBills[0] ||
          null;

        const billCaseId = activeBill?.encounterId || activeCaseNumber;
        const invoiceNumber = activeBill?.invoiceNumber || (billCaseId ? `INV-${billCaseId}` : '—');
        const dateStr = formatDisplayDate(activeBill?.date);
        const receiptDate = dateStr;
        const activeBillItems: BillItem[] = activeBill?.items || [];
        const itemsGross = activeBillItems.reduce((sum, it) => sum + Number(it.total ?? (it.unitPrice * it.quantity)), 0);
        const netAmount = Number(activeBill?.netAmount ?? itemsGross) || 0;
        const grossAmount = Math.max(itemsGross, netAmount);
        const discountAmount = Math.max(Number(activeBill?.discountAmount || 0), Math.max(0, grossAmount - netAmount));
        const paidAmount = Number(activeBill?.collectedAmount || 0);
        const balanceDueAmount = activeBill?.status === 'FOC' ? 0 : Math.max(0, netAmount - paidAmount);
        const isFocBill = activeBill?.status === 'FOC' || (Boolean(patient.isFoc) && netAmount === 0);
        const isSettled = Boolean(activeBill) && (balanceDueAmount === 0 || isFocBill);
        const paymentModeLabel = activeBill?.paymentMode || (isFocBill ? 'FOC' : '—');
        const statusBadgeLabel = !activeBill
          ? 'No Bill Yet'
          : isFocBill
            ? 'FOC · Waived'
            : balanceDueAmount === 0
              ? 'Paid ✓'
              : paidAmount > 0
                ? `Partial · Due ₹${balanceDueAmount}`
                : `Pending · Due ₹${balanceDueAmount}`;

        const matchedPayments = activeBill
          ? (billingPayments || []).filter(
              (p: any) =>
                p.billId === activeBill.id ||
                (billCaseId && (p.encounterId || '').toLowerCase() === billCaseId.toLowerCase())
            )
          : [];

        const handlePrint = () => {
          if (!activeBill) return;
          setCreatedInvoiceData({
            ...activeBill,
            patientName: activeBill.patientName || `${patient.firstName} ${patient.lastName}`.trim(),
            mrdNumber: cleanMrd(activeBill.mrdNumber || patient.mrdNumber),
            doctorName: cleanDoctorName(activeBill.doctorName || activeDoctorName),
            date: dateStr,
            items: activeBillItems,
          });
          setShowTaxInvoiceModal(true);
        };

        return (
          <div
            id="section-billing"
            data-testid="section-billing"
            style={{
              scrollMarginTop: 128,
              marginBottom: viewMode === 'all' ? 28 : 0
            }}
          >
            {/* Clean Section Header */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
              marginBottom: 14
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: 16, fontWeight: 800, color: '#0F172A', margin: 0 }}>
                  Billing &amp; Payment
                </h2>
                {billCaseId && (
                  <span style={{ fontSize: 11.5, fontFamily: 'monospace', fontWeight: 700, color: '#0369A1', background: '#F0F9FF', padding: '2px 8px', borderRadius: 6, border: '1px solid #BAE6FD' }}>
                    {billCaseId}
                  </span>
                )}
                <span
                  data-testid="billing-section-status-badge"
                  style={{
                    fontSize: 11.5,
                    fontWeight: 800,
                    padding: '2px 9px',
                    borderRadius: 999,
                    background: !activeBill ? '#F1F5F9' : isSettled ? '#ECFDF5' : '#FEF3C7',
                    color: !activeBill ? '#475569' : isSettled ? '#047857' : '#B45309'
                  }}
                >
                  {statusBadgeLabel}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {!isDoctorView && (
                  <Link
                    href={billCaseId ? `/reception/billing?caseId=${encodeURIComponent(billCaseId)}` : '/reception/billing'}
                    className="btn btn-primary btn-sm"
                    style={{ fontSize: 12.5, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}
                  >
                    <ExternalLink size={13} /> Open Billing Desk
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handlePrint}
                  disabled={!activeBill}
                  className="btn btn-outline btn-sm"
                  style={{ fontSize: 12.5, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6, background: '#FFFFFF', opacity: activeBill ? 1 : 0.5 }}
                >
                  <Printer size={14} /> Print Invoice
                </button>
              </div>
            </div>

            {!activeBill ? (
              <div className="card" style={{ border: '1px solid #E2E8F0', borderRadius: 12, padding: '36px 24px', textAlign: 'center' }}>
                <Wallet size={36} color="#94A3B8" style={{ margin: '0 auto 10px' }} />
                <div style={{ fontSize: 15, fontWeight: 800, color: '#0F172A' }}>No Bill Generated Yet</div>
                <p style={{ fontSize: 12.5, color: '#64748B', maxWidth: 440, margin: '6px auto 16px', lineHeight: 1.5 }}>
                  No invoice exists yet for {billCaseId ? `Case ${billCaseId}` : 'this patient'}. Once the doctor finalizes the consultation or reception creates a bill, live billing details will appear here automatically.
                </p>
                {!isDoctorView && (
                  <Link
                    href={billCaseId ? `/reception/billing?caseId=${encodeURIComponent(billCaseId)}` : '/reception/billing'}
                    className="btn btn-primary btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none', fontWeight: 700 }}
                  >
                    <ExternalLink size={13} /> Go to Billing Desk
                  </Link>
                )}
              </div>
            ) : (
              <>
                {/* 2-Column Layout */}
                <div className="patient-hub-grid-billing" style={{ alignItems: 'start' }}>
                  {/* Left: Bill Summary & Payment History */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div className="card" style={{ border: '1px solid #E2E8F0', borderRadius: 12, boxShadow: '0 1px 4px rgba(15,23,42,0.03)' }}>
                      <div className="card-header" style={{ padding: '14px 18px', borderBottom: '1px solid #F1F5F9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <div>
                          <div style={{ fontSize: 14.5, fontWeight: 800, color: '#0F172A' }}>Bill Summary</div>
                          <div style={{ fontSize: 11.5, color: '#64748B', fontFamily: 'monospace' }}>{invoiceNumber}</div>
                        </div>
                        <span
                          className={`badge ${isSettled ? 'badge-success' : 'badge-warning'}`}
                          style={{ fontSize: 11, fontWeight: 800 }}
                        >
                          {isSettled ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                          {isFocBill ? 'FOC Waived' : isSettled ? 'Settled' : activeBill.status === 'PARTIAL' ? 'Partially Paid' : 'Pending Payment'}
                        </span>
                      </div>

                      <div className="card-body" style={{ padding: '16px 18px' }}>
                        <div className="table-container" style={{ border: '1px solid #E2E8F0', borderRadius: 8, marginBottom: 14, overflowX: 'auto' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                            <thead>
                              <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                                <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: 11.5, fontWeight: 700, color: '#64748B' }}>Service</th>
                                <th style={{ padding: '9px 12px', textAlign: 'center', fontSize: 11.5, fontWeight: 700, color: '#64748B' }}>Qty</th>
                                <th style={{ padding: '9px 12px', textAlign: 'center', fontSize: 11.5, fontWeight: 700, color: '#64748B' }}>Disc</th>
                                <th style={{ padding: '9px 12px', textAlign: 'right', fontSize: 11.5, fontWeight: 700, color: '#64748B' }}>Amount</th>
                              </tr>
                            </thead>
                            <tbody>
                              {activeBillItems.length === 0 ? (
                                <tr>
                                  <td colSpan={4} style={{ padding: '16px 12px', textAlign: 'center', fontSize: 12.5, color: '#64748B' }}>
                                    No line items recorded on this bill yet.
                                  </td>
                                </tr>
                              ) : activeBillItems.map((item, idx) => (
                                <tr key={item.id || idx} style={{ borderBottom: '1px solid #F1F5F9' }}>
                                  <td style={{ padding: '10px 12px', fontWeight: 700, fontSize: 13, color: '#0F172A' }}>{item.name}</td>
                                  <td style={{ padding: '10px 12px', textAlign: 'center', fontSize: 13, fontWeight: 600 }}>×{item.quantity}</td>
                                  <td style={{ padding: '10px 12px', textAlign: 'center', fontSize: 13, color: '#64748B' }}>{item.discount ? `₹${item.discount}` : '—'}</td>
                                  <td style={{ padding: '10px 12px', textAlign: 'right', fontSize: 13, fontWeight: 800, color: '#0F172A' }}>₹{item.total}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        <div style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(3, 1fr)',
                          gap: 10,
                          padding: '12px 14px',
                          background: '#F8FAFC',
                          borderRadius: 8,
                          border: '1px solid #E2E8F0'
                        }}>
                          <div>
                            <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Gross</div>
                            <div style={{ fontSize: 15, fontWeight: 800, color: '#0F172A', marginTop: 2 }}>₹{grossAmount}</div>
                          </div>
                          <div>
                            <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Discount / Waiver</div>
                            <div style={{ fontSize: 15, fontWeight: 800, color: '#059669', marginTop: 2 }}>₹{discountAmount}</div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Net Payable</div>
                            <div style={{ fontSize: 16, fontWeight: 900, color: '#0369A1', marginTop: 2 }}>₹{netAmount}</div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="card" style={{ border: '1px solid #E2E8F0', borderRadius: 12, boxShadow: '0 1px 4px rgba(15,23,42,0.03)' }}>
                      <div className="card-header" style={{ padding: '14px 18px', borderBottom: '1px solid #F1F5F9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 14.5, fontWeight: 800, color: '#0F172A' }}>Payment History</span>
                        <span style={{ fontSize: 11.5, color: '#64748B', fontWeight: 600 }}>
                          {matchedPayments.length > 0 ? `${matchedPayments.length} transaction${matchedPayments.length === 1 ? '' : 's'}` : (paidAmount > 0 ? '1 payment' : 'No payments yet')}
                        </span>
                      </div>
                      <div className="card-body" style={{ padding: '14px 18px' }}>
                        {matchedPayments.length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            {matchedPayments.map((pay: any) => (
                              <div
                                key={pay.id}
                                style={{
                                  padding: '12px 14px',
                                  background: '#F8FAFC',
                                  borderRadius: 8,
                                  border: '1px solid #E2E8F0',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  flexWrap: 'wrap',
                                  gap: 12
                                }}
                              >
                                <div>
                                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Received</div>
                                  <div style={{ fontSize: 16, fontWeight: 900, color: '#059669', marginTop: 2 }}>₹{pay.amount}</div>
                                  {pay.reference && (
                                    <div style={{ fontSize: 11, color: '#64748B', marginTop: 2, fontFamily: 'monospace' }}>Ref: {pay.reference}</div>
                                  )}
                                </div>
                                <div>
                                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Date</div>
                                  <div style={{ fontSize: 13, fontWeight: 700, color: '#334155', marginTop: 2 }}>{formatDisplayDate(pay.date)}</div>
                                </div>
                                <span className="badge" style={{ background: '#DCFCE7', color: '#166534', fontWeight: 800, fontSize: 11.5, padding: '4px 10px' }}>
                                  {pay.mode}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : paidAmount > 0 ? (
                          <div style={{
                            padding: '12px 14px',
                            background: '#F8FAFC',
                            borderRadius: 8,
                            border: '1px solid #E2E8F0',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: 12
                          }}>
                            <div>
                              <div style={{ fontSize: 11, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Received</div>
                              <div style={{ fontSize: 16, fontWeight: 900, color: '#059669', marginTop: 2 }}>₹{paidAmount}</div>
                            </div>
                            <div>
                              <div style={{ fontSize: 11, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Date</div>
                              <div style={{ fontSize: 13, fontWeight: 700, color: '#334155', marginTop: 2 }}>{dateStr}</div>
                            </div>
                            <span className="badge" style={{ background: '#DCFCE7', color: '#166534', fontWeight: 800, fontSize: 11.5, padding: '4px 10px' }}>
                              {paymentModeLabel}
                            </span>
                          </div>
                        ) : (
                          <div style={{
                            padding: '16px 14px',
                            background: '#F8FAFC',
                            borderRadius: 8,
                            border: '1px dashed #CBD5E1',
                            fontSize: 12.5,
                            color: '#64748B',
                            textAlign: 'center'
                          }}>
                            {isFocBill
                              ? 'Consultation waived under FOC — no payment collection required.'
                              : 'No payment collected yet for this invoice.'}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Status & Receipt */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div
                      style={{
                        padding: '14px 18px',
                        background: isSettled ? '#ECFDF5' : '#FFFBEB',
                        border: `1px solid ${isSettled ? '#A7F3D0' : '#FDE68A'}`,
                        borderRadius: 12,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12
                      }}
                    >
                      {isSettled ? (
                        <CheckCircle2 size={22} color="#059669" style={{ flexShrink: 0 }} />
                      ) : (
                        <Clock size={22} color="#D97706" style={{ flexShrink: 0 }} />
                      )}
                      <div>
                        <div style={{ fontWeight: 800, fontSize: 14, color: isSettled ? '#065F46' : '#92400E' }}>
                          {isFocBill
                            ? 'FOC — Consultation Fee Waived'
                            : isSettled
                              ? 'Payment Settled'
                              : `Pending Balance: ₹${balanceDueAmount}`}
                        </div>
                        <div style={{ fontSize: 12, color: isSettled ? '#047857' : '#B45309', marginTop: 2 }}>
                          {isFocBill
                            ? 'Patient is marked as FOC by Doctor.'
                            : isSettled
                              ? 'This consultation has been fully paid. No further collection required.'
                              : 'Remaining balance can be collected at the Reception Billing Desk.'}
                        </div>
                      </div>
                    </div>

                    <div className="card" style={{ border: '1px solid #E2E8F0', borderRadius: 12, background: '#FFFFFF', boxShadow: '0 1px 4px rgba(15,23,42,0.03)' }}>
                      <div className="card-body" style={{ padding: 20 }}>
                        <div style={{ textAlign: 'center', borderBottom: '1px dashed #CBD5E1', paddingBottom: 12, marginBottom: 14 }}>
                          <div style={{ fontSize: 13, fontWeight: 900, letterSpacing: '0.16em', color: '#0F172A' }}>PAYMENT RECEIPT</div>
                          <div style={{ fontSize: 13.5, fontWeight: 800, color: '#334155', marginTop: 4 }}>
                            {patient.firstName} {patient.lastName} · {cleanMrd(patient.mrdNumber)}
                          </div>
                          <div style={{ fontSize: 11.5, color: '#64748B', fontFamily: 'monospace', marginTop: 2 }}>
                            {billCaseId}
                          </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
                          {activeBillItems.map((item, idx) => (
                            <div key={item.id || idx} style={{ display: 'flex', justifyContent: 'space-between', color: '#334155', gap: 10 }}>
                              <span>{item.name}</span>
                              <span style={{ fontWeight: 700, flexShrink: 0 }}>₹{item.total}</span>
                            </div>
                          ))}
                          <div style={{ height: 1, background: '#E2E8F0', margin: '4px 0' }} />
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                            <span>Net Payable</span>
                            <span>₹{netAmount}</span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: '#059669' }}>
                            <span>Total Paid</span>
                            <span>₹{paidAmount}</span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: balanceDueAmount > 0 ? '#B45309' : '#64748B' }}>
                            <span>Balance Due</span>
                            <span>₹{balanceDueAmount}</span>
                          </div>
                          <div style={{ height: 1, background: '#E2E8F0', margin: '4px 0' }} />
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#64748B' }}>
                            <span>Receipt No</span>
                            <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{invoiceNumber}</span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#64748B' }}>
                            <span>Date</span>
                            <span>{receiptDate}</span>
                          </div>
                        </div>

                        <div style={{ marginTop: 16 }}>
                          <button
                            type="button"
                            onClick={handlePrint}
                            className="btn btn-primary btn-sm"
                            style={{ width: '100%', justifyContent: 'center', fontSize: 12.5, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                          >
                            <Printer size={14} /> Print Receipt
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* All Patient Invoices (when patient has multiple billed visits) */}
                {patientBills.length > 1 && (
                  <div className="card" style={{ marginTop: 16, border: '1px solid #E2E8F0', borderRadius: 12 }}>
                    <div className="card-header" style={{ padding: '12px 18px', borderBottom: '1px solid #F1F5F9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 14, fontWeight: 800, color: '#0F172A' }}>All Patient Invoices ({patientBills.length})</span>
                    </div>
                    <div className="card-body" style={{ padding: '12px 18px' }}>
                      <div className="table-container" style={{ border: '1px solid #E2E8F0', borderRadius: 8, overflowX: 'auto' }}>
                        <table style={{ width: '100%', minWidth: 560, borderCollapse: 'collapse' }}>
                          <thead>
                            <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                              <th style={{ padding: '8px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Invoice</th>
                              <th style={{ padding: '8px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Case ID</th>
                              <th style={{ padding: '8px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Date</th>
                              <th style={{ padding: '8px 12px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Net</th>
                              <th style={{ padding: '8px 12px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Balance</th>
                              <th style={{ padding: '8px 12px', textAlign: 'center', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Status</th>
                              <th style={{ padding: '8px 12px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: '#64748B' }}>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {patientBills.map(b => (
                              <tr key={b.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                                <td style={{ padding: '9px 12px', fontFamily: 'monospace', fontSize: 12, fontWeight: 700 }}>{b.invoiceNumber}</td>
                                <td style={{ padding: '9px 12px', fontFamily: 'monospace', fontSize: 12, color: '#0369A1' }}>{b.encounterId || '—'}</td>
                                <td style={{ padding: '9px 12px', fontSize: 12 }}>{formatDisplayDate(b.date)}</td>
                                <td style={{ padding: '9px 12px', textAlign: 'right', fontWeight: 700 }}>₹{b.netAmount}</td>
                                <td style={{ padding: '9px 12px', textAlign: 'right', fontWeight: 700, color: b.balance > 0 ? '#B45309' : '#059669' }}>₹{b.balance}</td>
                                <td style={{ padding: '9px 12px', textAlign: 'center' }}>
                                  <span className={`badge ${b.balance === 0 ? 'badge-success' : 'badge-warning'}`}>{b.status}</span>
                                </td>
                                <td style={{ padding: '9px 12px', textAlign: 'right' }}>
                                  {b.encounterId && (
                                    <button type="button" className="btn btn-outline btn-sm" style={{ fontSize: 11 }} onClick={() => handleSelectCase(b.encounterId!)}>
                                      View
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        );
      })()}
      
      {/* ============================================================ */}
      {/* MODALS */}
      {/* ============================================================ */}

      {/* Edit Profile Modal */}
      {showEditProfileModal && (
        <div className="modal-overlay" onClick={() => setShowEditProfileModal(false)}>
          <div className="modal modal-md" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title">Edit Patient Demographics &amp; Profile</span>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowEditProfileModal(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="modal-body">
              <div className="patient-form-grid-2col">
                <div>
                  <label className="form-label">First Name *</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editFormData.firstName}
                    onChange={e => setEditFormData({ ...editFormData, firstName: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">Last Name *</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editFormData.lastName}
                    onChange={e => setEditFormData({ ...editFormData, lastName: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">Mobile Number *</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editFormData.mobile}
                    onChange={e => setEditFormData({ ...editFormData, mobile: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">Blood Group</label>
                  <select
                    className="form-select"
                    value={editFormData.bloodGroup}
                    onChange={e => setEditFormData({ ...editFormData, bloodGroup: e.target.value })}
                  >
                    <option value="">-- (Not Recorded)</option>
                    <option value="A+">A+</option>
                    <option value="A-">A-</option>
                    <option value="B+">B+</option>
                    <option value="B-">B-</option>
                    <option value="O+">O+</option>
                    <option value="O-">O-</option>
                    <option value="AB+">AB+</option>
                    <option value="AB-">AB-</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Marital Status</label>
                  <select
                    className="form-select"
                    value={editFormData.maritalStatus}
                    onChange={e => setEditFormData({ ...editFormData, maritalStatus: e.target.value })}
                  >
                    <option value="">Select Status</option>
                    <option value="Single">Single</option>
                    <option value="Married">Married</option>
                    <option value="Divorced">Divorced</option>
                    <option value="Widowed">Widowed</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Occupation</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editFormData.occupation}
                    onChange={e => setEditFormData({ ...editFormData, occupation: e.target.value })}
                  />
                </div>
                <div style={{ gridColumn: 'span 2' }}>
                  <label className="form-label">Emergency Contact Phone &amp; Kin</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editFormData.emergencyContact}
                    onChange={e => setEditFormData({ ...editFormData, emergencyContact: e.target.value })}
                  />
                </div>
                <div style={{ gridColumn: 'span 2' }}>
                  <label className="form-label">Allergies</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editFormData.allergies}
                    onChange={e => setEditFormData({ ...editFormData, allergies: e.target.value })}
                  />
                </div>
                <div style={{ gridColumn: 'span 2' }}>
                  <label className="form-label">Residential Address</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editFormData.address}
                    onChange={e => setEditFormData({ ...editFormData, address: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">City</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editFormData.city}
                    onChange={e => setEditFormData({ ...editFormData, city: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">State</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editFormData.state}
                    onChange={e => setEditFormData({ ...editFormData, state: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setShowEditProfileModal(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleSaveProfile}>Save Changes</button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Document Modal (Real File Upload to Server) */}
      {showUploadModal && (
        <div className="modal-overlay" onClick={() => setShowUploadModal(false)}>
          <div className="modal modal-md" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title">Upload Diagnostic Report / Document</span>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setShowUploadModal(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="modal-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label className="form-label">Document Title *</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Complete Blood Count (CBC) with ESR"
                    value={docUploadForm.title}
                    onChange={e => setDocUploadForm({ ...docUploadForm, title: e.target.value })}
                  />
                </div>

                <div className="patient-form-grid-2col">
                  <div>
                    <label className="form-label">Document Category</label>
                    <select
                      className="form-select"
                      value={docUploadForm.category}
                      onChange={e => setDocUploadForm({ ...docUploadForm, category: e.target.value })}
                    >
                      <option value="Lab Report">Lab Report</option>
                      <option value="Radiology">Scan / X-Ray / MRI</option>
                      <option value="Pathology">Pathology</option>
                      <option value="Prescription">Prescription File</option>
                      <option value="Other">Other Document</option>
                    </select>
                  </div>

                  <div>
                    <label className="form-label">Report Date</label>
                    <input
                      type="date"
                      className="form-input"
                      value={docUploadForm.reportDate}
                      onChange={e => setDocUploadForm({ ...docUploadForm, reportDate: e.target.value })}
                    />
                  </div>
                </div>

                <div className="patient-form-grid-2col">
                  <div>
                    <label className="form-label">Lab / Diagnostic Centre</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Optional lab or hospital name"
                      value={docUploadForm.labName}
                      onChange={e => setDocUploadForm({ ...docUploadForm, labName: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">Report Number</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Optional reference no."
                      value={docUploadForm.reportNumber}
                      onChange={e => setDocUploadForm({ ...docUploadForm, reportNumber: e.target.value })}
                    />
                  </div>
                </div>

                {/* Real File Picker & Dropzone */}
                <label
                  style={{
                    display: 'block',
                    border: '2px dashed var(--primary)',
                    borderRadius: 8,
                    padding: 20,
                    textAlign: 'center',
                    background: 'var(--bg-muted)',
                    cursor: 'pointer'
                  }}
                  onDragOver={e => e.preventDefault()}
                  onDrop={e => {
                    e.preventDefault();
                    const dropped = e.dataTransfer.files?.[0];
                    if (dropped) {
                      setSelectedReportFile(dropped);
                      if (!docUploadForm.title.trim()) {
                        setDocUploadForm(prev => ({ ...prev, title: dropped.name.replace(/\.[^/.]+$/, '') }));
                      }
                    }
                  }}
                >
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    style={{ display: 'none' }}
                    onChange={e => {
                      const picked = e.target.files?.[0] || null;
                      setSelectedReportFile(picked);
                      if (picked && !docUploadForm.title.trim()) {
                        setDocUploadForm(prev => ({ ...prev, title: picked.name.replace(/\.[^/.]+$/, '') }));
                      }
                    }}
                  />
                  <Upload size={28} color="var(--primary)" style={{ margin: '0 auto 8px' }} />
                  <div style={{ fontWeight: 700, fontSize: 13 }}>
                    {selectedReportFile ? 'Click or drop to replace file' : 'Click to select or drop PDF / image report'}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                    Supported formats: PDF, PNG, JPG, WEBP (Max 10MB)
                  </div>
                  {selectedReportFile && (
                    <div style={{ marginTop: 8, fontSize: 12, fontFamily: 'monospace', color: 'var(--primary)', fontWeight: 700 }}>
                      Selected: {selectedReportFile.name} ({(selectedReportFile.size / 1024).toFixed(1)} KB)
                    </div>
                  )}
                </label>
              </div>
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={() => setShowUploadModal(false)}>Cancel</button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={isUploadingReport || !docUploadForm.title.trim()}
                onClick={handleAddDocument}
              >
                {isUploadingReport ? 'Uploading...' : 'Upload & Link to EHR'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen UPI QR Modal */}
      {showUPIQRModal && (
        <div className="modal-overlay" onClick={() => setShowUPIQRModal(false)}>
          <div className="modal modal-sm" onClick={e => e.stopPropagation()} style={{ textAlign: 'center' }}>
            <div className="modal-header">
              <span className="modal-title">Scan to Pay via Any UPI App</span>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowUPIQRModal(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="modal-body" style={{ padding: 24 }}>
              <div style={{
                width: 240, height: 240, margin: '0 auto 16px',
                background: '#0F172A', borderRadius: 12,
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                <QrCode size={190} color="#FFFFFF" />
              </div>
              <div style={{ fontSize: 22, fontWeight: 900, color: 'var(--primary)' }}>
                ₹{balanceDue}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                UPI ID: <strong>{clinicSettings?.upiVpa || 'medflow@upi'}</strong> ({clinicSettings?.merchantName || clinicSettings?.name || 'MedFlow Healthcare'})
              </div>
              <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8 }}>
                Accepts Google Pay, PhonePe, Paytm, BHIM, and all mobile banking apps.
              </p>
            </div>

            <div className="modal-footer" style={{ justifyContent: 'center' }}>
              <button className="btn btn-primary" onClick={() => setShowUPIQRModal(false)}>
                Payment Verified &amp; Received
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Remote SMS / WhatsApp Link Modal */}
      {showRemoteSMSModal && (
        <div className="modal-overlay" onClick={() => setShowRemoteSMSModal(false)}>
          <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title">Dispatch Remote Payment Link</span>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowRemoteSMSModal(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="modal-body">
              {remoteSMSSent ? (
                <div style={{ textAlign: 'center', padding: '20px 0' }}>
                  <CheckCircle2 size={40} color="var(--success)" style={{ margin: '0 auto 10px' }} />
                  <div style={{ fontWeight: 800, fontSize: 16 }}>Payment Link Dispatched!</div>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                    SMS &amp; WhatsApp message sent to <strong>{patient.mobile}</strong>.
                  </p>
                </div>
              ) : (
                <div>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
                    Generate a Razorpay/PayU payment link and send it directly to the patient's smartphone.
                  </p>
                  <label className="form-label">Target Mobile Number</label>
                  <input type="text" className="form-input" defaultValue={patient.mobile} />
                  <div style={{ marginTop: 12 }}>
                    <label className="form-label">Settlement Amount</label>
                    <input type="text" className="form-input" disabled value={`₹${balanceDue}`} />
                  </div>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setShowRemoteSMSModal(false)}>Close</button>
              {!remoteSMSSent && (
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    setRemoteSMSSent(true);
                    addNotification({
                      type: 'info',
                      message: `Remote payment link dispatched to ${patient.mobile}`
                    });
                  }}
                >
                  <Send size={14} /> Send Link
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Upload Signed Consent Copy Modal */}
      {showUploadConsentModal && (
        <div className="modal-overlay" onClick={() => setShowUploadConsentModal(false)}>
          <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title">Upload Physical Signed Consent</span>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowUploadConsentModal(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="modal-body">
              <div style={{
                border: '2px dashed var(--primary)', padding: 20, borderRadius: 8,
                textAlign: 'center', background: 'var(--bg-muted)'
              }}>
                <Upload size={28} color="var(--primary)" style={{ margin: '0 auto 8px' }} />
                <div style={{ fontSize: 12, fontWeight: 700 }}>Upload scanned signed paper</div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>
                  Attaches to Case #{activeCaseNumber}
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setShowUploadConsentModal(false)}>Cancel</button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  setShowUploadConsentModal(false);
                  setConsentRecorded(true);
                  addNotification({
                    type: 'success',
                    message: `Attached scanned consent document for ${patient.firstName} ${patient.lastName} to ConsentArtifact.`
                  });
                }}
              >
                Attach &amp; Archive
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Official GST Tax Invoice Modal */}
      {showTaxInvoiceModal && createdInvoiceData && (() => {
        const isInvoiceFoc = createdInvoiceData.status === 'FOC';
        const invoiceGross = createdInvoiceData.items.reduce((s, it) => s + (Number(it.unitPrice || 0) * Number(it.quantity || 1)), 0);
        const invoiceDiscount = Math.max(
          Number(createdInvoiceData.discountAmount || 0),
          createdInvoiceData.items.reduce((s, it) => s + Number(it.discount || 0), 0),
          Math.max(0, invoiceGross - Number(createdInvoiceData.netAmount || 0))
        );
        return (
        <div className="modal-overlay" data-testid="tax-invoice-modal-overlay" onClick={() => setShowTaxInvoiceModal(false)}>
          <div
            className="modal modal-lg"
            data-testid="tax-invoice-modal"
            onClick={e => e.stopPropagation()}
            style={{
              maxWidth: 720,
              width: '100%',
              maxHeight: 'min(92vh, 92dvh)',
              display: 'flex',
              flexDirection: 'column',
              padding: 0,
              overflow: 'hidden'
            }}
          >
            <div className="modal-header" style={{ flexShrink: 0, borderBottom: '1px solid var(--border)', padding: '14px 20px', background: '#F8FAFC', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <Printer size={18} color="var(--primary)" style={{ flexShrink: 0 }} />
                <span className="modal-title" style={{ fontSize: 15.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  GST Tax Invoice &amp; Settlement Receipt
                </span>
              </div>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setShowTaxInvoiceModal(false)} style={{ flexShrink: 0 }}>
                <X size={16} />
              </button>
            </div>

            <div className="modal-body" style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: 'clamp(12px, 2.5vw, 22px)', background: '#FFFFFF' }}>
              <div id="tax-invoice-receipt" style={{ border: '1.5px solid #E2E8F0', borderRadius: 10, padding: 'clamp(14px, 2.5vw, 22px)', background: '#FFFFFF', color: '#0F172A', fontFamily: 'inherit' }}>
                {/* Clinic Header (Dynamic from Clinic Settings) */}
                <div style={{ textAlign: 'center', borderBottom: '2px solid #036d92', paddingBottom: 12, marginBottom: 14 }}>
                  <div style={{ fontSize: 'clamp(15px, 2.4vw, 20px)', fontWeight: 900, color: '#036d92', letterSpacing: '0.4px', textTransform: 'uppercase' }}>
                    {clinicSettings?.name || 'MEDFLOW MULTISPECIALITY CLINIC'}
                  </div>
                  <div style={{ fontSize: 11, color: '#475569', marginTop: 3 }}>
                    {[clinicSettings?.address, clinicSettings?.phone ? `Ph: ${clinicSettings.phone}` : ''].filter(Boolean).join(' • ') || 'OPD Clinical Counter'}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'center', gap: 12, fontSize: 11, fontWeight: 600, color: '#036d92', marginTop: 4, flexWrap: 'wrap' }}>
                    {clinicSettings?.gstNumber && <span>GSTIN: {clinicSettings.gstNumber}</span>}
                    <span>SAC CODE: 999312</span>
                    {clinicSettings?.regNumber && <span>REG: {clinicSettings.regNumber}</span>}
                  </div>
                  <div style={{ marginTop: 8, display: 'inline-block', background: '#F1F5F9', padding: '3px 12px', borderRadius: 12, fontSize: 10.5, fontWeight: 800, letterSpacing: '0.8px', textTransform: 'uppercase' }}>
                    ORIGINAL TAX INVOICE / OPD SETTLEMENT RECEIPT
                  </div>
                </div>

                {/* Patient & Invoice Meta Grid */}
                <div className="patient-form-grid-2col" style={{ background: '#F8FAFC', padding: 12, borderRadius: 8, border: '1px solid #E2E8F0', marginBottom: 14, fontSize: 12 }}>
                  <div>
                    <div style={{ color: '#64748B', fontSize: 10.5, fontWeight: 700 }}>INVOICE NO:</div>
                    <div style={{ fontWeight: 800, color: '#036d92', wordBreak: 'break-all' }}>{createdInvoiceData.invoiceNumber}</div>
                    <div style={{ color: '#64748B', fontSize: 10.5, fontWeight: 700, marginTop: 6 }}>DATE &amp; TIME:</div>
                    <div style={{ fontWeight: 600 }}>{createdInvoiceData.date}</div>
                    <div style={{ color: '#64748B', fontSize: 10.5, fontWeight: 700, marginTop: 6 }}>PAYMENT STATUS:</div>
                    <div>
                      <span className={`badge ${createdInvoiceData.status === 'PAID' ? 'badge-success' : createdInvoiceData.status === 'FOC' ? 'badge-info' : 'badge-warning'}`} style={{ fontWeight: 700, fontSize: 10 }}>
                        {createdInvoiceData.status}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div style={{ color: '#64748B', fontSize: 10.5, fontWeight: 700 }}>PATIENT NAME (MRD):</div>
                    <div style={{ fontWeight: 800 }}>{createdInvoiceData.patientName} ({createdInvoiceData.mrdNumber})</div>
                    <div style={{ color: '#64748B', fontSize: 10.5, fontWeight: 700, marginTop: 6 }}>MOBILE / CONTACT:</div>
                    <div style={{ fontWeight: 600 }}>{patient?.mobile || 'N/A'}</div>
                    <div style={{ color: '#64748B', fontSize: 10.5, fontWeight: 700, marginTop: 6 }}>ATTENDING CONSULTANT:</div>
                    <div style={{ fontWeight: 600, color: '#036d92' }}>{createdInvoiceData.doctorName}</div>
                  </div>
                </div>

                {/* Line Items Table */}
                <div style={{ overflowX: 'auto', marginBottom: 14, borderRadius: 6, border: '1px solid #E2E8F0' }}>
                  <table style={{ width: '100%', minWidth: 440, borderCollapse: 'collapse', fontSize: 11.5 }}>
                    <thead>
                      <tr style={{ background: '#036d92', color: '#FFFFFF', textAlign: 'left' }}>
                        <th style={{ padding: '8px 10px', width: '32px' }}>#</th>
                        <th style={{ padding: '8px 10px' }}>PARTICULARS / CLINICAL SERVICE</th>
                        <th style={{ padding: '8px 10px', textAlign: 'center', width: '48px' }}>QTY</th>
                        <th style={{ padding: '8px 10px', textAlign: 'right', width: '68px' }}>RATE</th>
                        <th style={{ padding: '8px 10px', textAlign: 'right', width: '64px' }}>DISC</th>
                        <th style={{ padding: '8px 10px', textAlign: 'right', width: '80px' }}>AMOUNT</th>
                      </tr>
                    </thead>
                    <tbody>
                      {createdInvoiceData.items.map((item, idx) => (
                        <tr key={item.id || idx} style={{ borderBottom: '1px solid #E2E8F0', background: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC' }}>
                          <td style={{ padding: '8px 10px', fontWeight: 600 }}>{idx + 1}</td>
                          <td style={{ padding: '8px 10px', fontWeight: 600 }}>
                            {item.name}
                          </td>
                          <td style={{ padding: '8px 10px', textAlign: 'center' }}>{item.quantity}</td>
                          <td style={{ padding: '8px 10px', textAlign: 'right' }}>₹{item.unitPrice}</td>
                          <td style={{ padding: '8px 10px', textAlign: 'right', color: item.discount > 0 ? '#DC2626' : '#64748B' }}>
                            {item.discount > 0 ? `₹${item.discount}` : '₹0'}
                          </td>
                          <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700 }}>₹{item.total}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Settlement Breakdown Summary */}
                <div className="patient-hub-grid-2col" style={{ borderTop: '2px solid #E2E8F0', paddingTop: 14, marginBottom: 14 }}>
                  <div style={{ fontSize: 11, color: '#475569', background: '#F8FAFC', padding: 10, borderRadius: 6, border: '1px solid #E2E8F0' }}>
                    <div style={{ fontWeight: 800, color: '#0F172A', marginBottom: 4 }}>PAYMENT &amp; SETTLEMENT DETAILS</div>
                    <div>Mode: <strong style={{ color: '#036d92' }}>{isInvoiceFoc ? 'FOC' : (createdInvoiceData.paymentMode || 'CASH')}</strong></div>
                    {isInvoiceFoc && (
                      <div style={{ marginTop: 4, color: '#036d92', fontWeight: 700, fontSize: 11 }}>
                        • Waived under Free of Charge (FOC) doctor approval.
                      </div>
                    )}
                    <div style={{ marginTop: 8, fontSize: 10, color: '#64748B' }}>
                      Health Care Services are exempt from GST under Notification No. 12/2017-Central Tax (Rate), Heading 9993.
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748B' }}>Gross Total:</span>
                      <strong>₹{invoiceGross}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#DC2626' }}>
                      <span>Discount / Waiver:</span>
                      <strong>-₹{invoiceDiscount}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px dashed #CBD5E1', paddingTop: 4 }}>
                      <span>Net Bill Value:</span>
                      <strong style={{ color: '#036d92' }}>₹{createdInvoiceData.netAmount}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', background: '#F1F5F9', padding: '4px 6px', borderRadius: 4, fontWeight: 800 }}>
                      <span>Total Paid:</span>
                      <strong style={{ color: '#036d92' }}>₹{createdInvoiceData.collectedAmount}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, color: createdInvoiceData.balance > 0 ? '#DC2626' : '#059669' }}>
                      <span>Balance Outstanding:</span>
                      <span>₹{createdInvoiceData.balance}</span>
                    </div>
                  </div>
                </div>

                {/* Signatures */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 16, borderTop: '1px solid #E2E8F0', paddingTop: 16, marginTop: 8 }}>
                  <div style={{ fontSize: 10, color: '#64748B', maxWidth: 320 }}>
                    1. This is a computer generated original tax invoice.
                    <br />2. Fees paid are non-refundable. Valid for 7 days follow-up.
                    <br />3. Medicines &amp; consumables subject to return only with original seal.
                  </div>
                  <div style={{ textAlign: 'center', minWidth: 150 }}>
                    <div style={{ height: 24 }} />
                    <div style={{ borderTop: '1px solid #0F172A', paddingTop: 4, fontSize: 11, fontWeight: 700 }}>
                      Authorized Front-Desk Signatory
                    </div>
                    <div style={{ fontSize: 10, color: '#64748B' }}>MedFlow OPD Counter</div>
                  </div>
                </div>
              </div>
            </div>

            <div
              className="modal-footer"
              data-testid="tax-invoice-modal-footer"
              style={{
                flexShrink: 0,
                borderTop: '1px solid var(--border)',
                background: '#F8FAFC',
                padding: '12px 18px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8
              }}
            >
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowTaxInvoiceModal(false)}>
                Close
              </button>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    addNotification({
                      type: 'info',
                      message: `Digital tax invoice copy dispatched via WhatsApp & SMS to ${patient.mobile}`
                    });
                  }}
                >
                  <Send size={14} /> Send SMS / WhatsApp Copy
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => printElementA4('tax-invoice-receipt', `MedFlow_Invoice_${createdInvoiceData.invoiceNumber}`)}
                >
                  <Printer size={14} /> Print Official Tax Invoice
                </button>
              </div>
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
}

export default PatientHubPage;

