'use client';
import { useState, useEffect, use, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  User, Phone, Mail, MapPin, Calendar, Heart, FileText,
  CreditCard, Upload, Tag, Printer, SquareCheckBig,
  CalendarPlus, ArrowLeft, CheckCircle2, AlertCircle,
  Clock, ShieldAlert, FileSignature, Activity, Plus, X,
  QrCode, Lock, Unlock, Edit3, Trash2, Smartphone, Send,
  HelpCircle, Eye, FileCheck, Check, Wallet, Stethoscope,
  ArrowUp, Layers, Camera, AlertTriangle, FileCode, CheckSquare,
  Sparkles, RefreshCw, ChevronRight, Download
} from 'lucide-react';
import {
  usePatientStore, useAppointmentStore, useBillingStore,
  useClinicalStore, useLabStore, useQueueStore, useUIStore, useConsultationStore,
  Patient, BillRecord, BillItem, ClinicalRecord, LabDocument
} from '@/store';
import EncounterTimeline from '@/components/EncounterTimeline';
import ProcedureConsentForm, { TWELVE_CONSENT_TEMPLATES, ConsentPatientInfo } from '@/components/ProcedureConsentForm';
import { vitalsApi, consultationApi } from '@/services/apiClient';

// Consent form templates
const CONSENT_TEMPLATES = {
  laser: {
    title: 'Diode Laser Hair Removal',
    gujarati: 'હું, આથી ક્લિનિક અને ડૉક્ટરને પ્રક્રિયા કરવા માટે અધિકૃત કરું છું. મને સંભવિત જોખમો, અપેક્ષિત પરિણામો અને પ્રક્રિયા પછીની સંભાળ વિશે સંપૂર્ણ માહિતી આપવામાં આવી છે. હું સ્વેચ્છાએ આ સારવાર માટે સંમતિ આપું છું.',
    hindi: 'मैं, एतद्द्वारा क्लिनिक और डॉक्टर को इस प्रक्रिया को करने हेतु अधिकृत करता/करती हूँ। मुझे संभावित जोखिमों, अपेक्षित परिणामों और उपचार के बाद की देखभाल के बारे में पूरी जानकारी दी गई है।',
    english: 'I hereby authorize MedFlow Clinic and the attending physician to perform the Diode Laser Hair Removal procedure. I have been fully informed regarding the potential risks, post-treatment care, and expected outcomes, and provide my voluntary consent.'
  },
  prp: {
    title: 'PRP (Platelet-Rich Plasma) Therapy',
    gujarati: 'હું, આથી પ્લેટલેટ-રીચ પ્લાઝ્મા (PRP) થેરાપી માટે મારી સંમતિ આપું છું. મારા લોહીમાંથી પ્લાઝ્મા અલગ કરી સારવાર માટે ઉપયોગ કરવામાં આવશે તે બાબત મને સમજાવવામાં આવી છે.',
    hindi: 'मैं, एतद्द्वारा पीआरपी (प्लेटलेट-रिच प्लाज्मा) थेरेपी कराने हेतु अपनी सहमति प्रदान करता/करती हूँ। प्रक्रिया और आवश्यक सावधानियों को मैंने समझ लिया है।',
    english: 'I hereby grant informed consent for the Platelet-Rich Plasma (PRP) procedure. The process of autologous blood collection, centrifugation, and reinjection has been clearly explained to me.'
  },
  peel: {
    title: 'Chemical Peel & Facial Resurfacing',
    gujarati: 'હું, કેમિકલ પીલ પ્રક્રિયા માટે સંમતિ આપું છું. સારવાર બાદ હળવી લાલાશ અથવા ચામડીનું છોલાવું સામાન્ય છે તેની મને જાણ કરવામાં આવી છે.',
    hindi: 'मैं, केमिकल पील प्रक्रिया कराने की सहमति देता/देती हूँ। उपचार उपरांत हल्की लालिमा और त्वचा की देखभाल के निर्देशों से मैं अवगत हूँ।',
    english: 'I consent to undergo clinical chemical peeling and skin resurfacing. Expected temporary erythema, flaking, and strict sun-protection guidelines have been reviewed with me.'
  },
  minorSurg: {
    title: 'Minor OPD Surgical Procedure & Biopsy',
    gujarati: 'હું, નાના સર્જિકલ પ્રક્રિયા અથવા બાયોપ્સી માટે સ્વેચ્છાએ મંજૂરી આપું છું. સ્થાનિક એનેસ્થેસિયાના ઉપયોગ વિશે મારી સંમતિ છે.',
    hindi: 'मैं, लघु ओपीडी शल्य प्रक्रिया अथवा बायोप्सी हेतु अपनी सहमति देता/देती हूँ। स्थानीय एनेस्थीसिया के प्रयोग से मैं सहमत हूँ।',
    english: 'I hereby consent to the planned minor OPD surgical procedure and specimen biopsy under local anesthesia as explained by the attending surgeon.'
  },
  routineExam: {
    title: 'Clinical Examination & Investigation Consent',
    gujarati: 'હું, ક્લિનિકલ પરીક્ષણ અને જરૂરી નિદાન તપાસ માટે સંમતિ આપું છું.',
    hindi: 'मैं, नैदानिक परीक्षण और आवश्यक जांच कराने हेतु अपनी सहमति देता/देती हूँ।',
    english: 'I hereby consent to comprehensive clinical outpatient physical examination, diagnostic photography, and investigation.'
  }
};

const cleanMrd = (mrd?: string) => {
  if (!mrd) return 'MRD-2026-0001';
  return 'MRD-' + mrd.replace(/^(MRD-)+/i, '');
};

const cleanDoctorName = (name?: string) => {
  if (!name) return 'Dr. Arvind Shah';
  return 'Dr. ' + name.replace(/^(Dr\.?\s*)+/i, '');
};

function PatientHubPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const patientId = resolvedParams.id;
  const router = useRouter();

  const { patients, updatePatient, getPatientById } = usePatientStore();
  const { appointments } = useAppointmentStore();
  const { bills, addBill, updateBill } = useBillingStore();
  const { records, addRecord } = useClinicalStore();
  const { documents, addDocument, deleteDocument } = useLabStore();
  const { queue, updateQueueEntry, completeCheckout } = useQueueStore();
  const { sessions: consultationSessions, initSession, saveSession, getSession } = useConsultationStore();
  const { addNotification } = useUIStore();

  const rawPatient = patients.find(p => p.id === patientId) || getPatientById(patientId);
  const patient = useMemo(() => {
    if (!rawPatient && (patientId === 'pat-3' || patientId === 'pat-1')) {
      return {
        id: patientId,
        mrdNumber: 'MRD-2026-0001',
        firstName: 'Mahesh',
        middleName: 'K.',
        lastName: 'Kumar',
        mobile: '9825100001',
        age: 45,
        gender: 'M',
        language: 'Gujarati',
        bloodGroup: 'B+',
        city: 'Surat',
        dob: '1981-04-13',
        createdAt: '2024-01-15',
        lastVisit: '2026-03-25',
        tags: ['VIP'],
        category: 'VIP',
        allergies: 'Penicillin',
        address: '12, Shanti Nagar, Adajan, Surat',
        email: 'mahesh.k@gmail.com',
        emergencyContact: 'Suman Kumar (Wife) - 9825100011'
      } as Patient;
    }
    return rawPatient;
  }, [patientId, rawPatient]);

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

  // Active Tab & View Mode (6 integrated operational modules)
  const [activeTab, setActiveTab] = useState<'profile' | 'history' | 'documents' | 'vitals' | 'consent' | 'billing'>('profile');
  const [viewMode, setViewMode] = useState<'all' | 'single'>('all');

  // Check URL hash on load and hash change
  useEffect(() => {
    const handleHashScroll = () => {
      if (typeof window === 'undefined') return;
      const hash = window.location.hash.replace('#', '');
      const validTabs = ['profile', 'history', 'documents', 'vitals', 'consent', 'billing', 'clinical', 'timeline'];
      if (validTabs.includes(hash)) {
        const mapped = hash === 'clinical' ? 'vitals' : hash === 'timeline' ? 'history' : hash;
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
    const sectionIds = ['profile', 'history', 'documents', 'vitals', 'consent', 'billing'];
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
  const activeSessionEntry =
    (urlCaseId ? queue.find(q => q.caseNumber === urlCaseId) : undefined) ||
    [...queue].reverse().find(q => q.patientId === patientId && (q.status === 'IN_SESSION' || q.status === 'WAITING' || q.status === 'CALLING')) ||
    [...queue].reverse().find(q => q.patientId === patientId);
  const isInSession = queue.some(q => q.patientId === patientId && q.status === 'IN_SESSION');
  const [overrideLock, setOverrideLock] = useState(false);
  const isFileLocked = isInSession && !overrideLock;

  // Active Encounter Details (always prioritize live checked-in session to prevent mismatches)
  const isHarshad = patientId === 'd31bf791-c69d-4411-90be-6a0cba820ec6' ||
    (patient?.firstName?.toLowerCase() === 'harshad' && patient?.lastName?.toLowerCase() === 'harshad');
  const isRahul = patientId === 'pat-6' || 
    (patient?.firstName?.toLowerCase() === 'rahul' && patient?.lastName?.toLowerCase() === 'sharma');
  const isPat3OrMahesh = patientId === 'pat-3' || patientId === 'pat-1' ||
    (patient?.firstName?.toLowerCase() === 'mahesh' && patient?.lastName?.toLowerCase() === 'kumar');

  const activeDoctorName = activeSessionEntry?.doctorName || (isPat3OrMahesh
    ? 'Dr. Raj Valaki, MBBS, MD (Dermatology)'
    : (isHarshad || isRahul ? 'Dr. Arvind Shah' : 'Dr. Arvind Shah'));

  const activeCaseNumber = urlCaseId || activeSessionEntry?.caseNumber || (isPat3OrMahesh
    ? 'C003-001-190926'
    : (isHarshad ? 'C001-005-260926' : (isRahul ? 'C001-005-26092026' : `C001-005-${new Date().toLocaleDateString('en-GB').replace(/\//g, '')}`)));

  // Relations
  const patientAppointments = appointments.filter(a => a.patientId === patient?.id);
  const patientBills = bills.filter(b => b.patientId === patient?.id);
  const patientRecords = records.filter(r => r.patientId === patient?.id);
  const patientLabs = documents.filter(d => d.patientId === patient?.id);

  const totalVisitsCount = isPat3OrMahesh && !activeSessionEntry ? 4 : (isHarshad && !activeSessionEntry ? 5 : (isRahul && !activeSessionEntry ? 3 : (patientAppointments.length + (patient?.lastVisit ? 1 : 0) || 1)));
  const regDateDisplay = isPat3OrMahesh && !activeSessionEntry ? '2024-01-15' : (isHarshad && !activeSessionEntry ? '21 Sept 2026' : (isRahul && !activeSessionEntry ? '2025-05-20' : (patient?.createdAt || '21 Sept 2026')));
  const lastVisitDisplay = activeSessionEntry
    ? (activeSessionEntry.appointmentTime ? `Today (${activeSessionEntry.appointmentTime})` : 'Today')
    : (isPat3OrMahesh
      ? '2026-03-25'
      : (isHarshad ? '26 Sept 2026' : (isRahul ? '2026-07-30' : (patient?.lastVisit || '2026-07-30'))));

  // Master Consent Form Data Model bound to active patient & clinical case
  const consentFormPatientData: ConsentPatientInfo = useMemo(() => {
    if (isPat3OrMahesh && !activeSessionEntry) {
      return {
        name: 'Mahesh Kumar',
        gender: 'M (Male / પુરૂષ)',
        age: 45,
        place: 'Surat',
        ipdNo: 'IPD-2026-089',
        mrdNo: 'MRD-2026-0001',
        caseNo: 'C003-001-190926',
        procedureName: 'HAIR REMOVAL - DIODE (TRIPLE WAVELENGTH)',
        bodyPart: 'FACE',
        date: '2026-03-25',
        doctorName: 'Dr. Raj Valaki, MBBS, MD (Dermatology)',
        clinicName: 'MEDFLOW MULTISPECIALITY CLINIC & LASER AESTHETICS CENTRE',
        language: 'Gujarati'
      };
    }
    if (isRahul) {
      return {
        name: 'Rahul Sharma',
        gender: 'M (Male / પુરૂષ)',
        age: 38,
        place: 'Bharuch',
        ipdNo: 'IPD-2026-092',
        mrdNo: 'MRD-2026-0006',
        caseNo: 'C001-005-26092026',
        procedureName: 'CO2 FRACTIONAL LASER RESURFACING',
        bodyPart: 'FACE',
        date: '2026-07-30',
        doctorName: 'Dr. Arvind Shah',
        clinicName: 'MEDFLOW MULTISPECIALITY CLINIC & LASER AESTHETICS CENTRE',
        language: 'Gujarati'
      };
    }
    return {
      name: `${patient?.firstName || ''} ${patient?.lastName || ''}`.trim() || 'Patient',
      gender: patient?.gender === 'M' ? 'M (Male / પુરૂષ)' : patient?.gender === 'F' ? 'F (Female / સ્ત્રી)' : (patient?.gender || 'M'),
      age: `${patient?.age || 38} Yrs`,
      place: patient?.city || 'Surat',
      ipdNo: 'IPD-2026-089',
      mrdNo: patient?.mrdNumber || 'MRD-2026-0001',
      caseNo: activeCaseNumber,
      procedureName: 'HAIR REMOVAL - DIODE (TRIPLE WAVELENGTH)',
      bodyPart: 'FACE',
      date: lastVisitDisplay,
      doctorName: activeDoctorName,
      clinicName: 'MEDFLOW MULTISPECIALITY CLINIC & LASER AESTHETICS CENTRE',
      language: (patient?.language as any) || 'Gujarati'
    };
  }, [isPat3OrMahesh, isRahul, patient, activeCaseNumber, activeDoctorName, lastVisitDisplay]);

  // ============================================================
  // Section 1: Demographics & Profile State
  // ============================================================
  const [editFormData, setEditFormData] = useState({
    firstName: patient?.firstName || '',
    middleName: patient?.middleName || '',
    lastName: patient?.lastName || '',
    mobile: patient?.mobile || '',
    maritalStatus: patient?.maritalStatus || '',
    occupation: patient?.occupation || '',
    emergencyContact: patient?.emergencyContact || '',
    bloodGroup: patient?.bloodGroup || '',
    allergies: patient?.allergies || (isHarshad ? 'No Known Allergies' : ''),
    address: patient?.address || '',
    city: patient?.city || '',
    state: patient?.state || 'Gujarat',
    tags: patient?.tags ? patient.tags.join(', ') : ''
  });

  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);

  // Sync edit form data once client rehydrates patient from store
  useEffect(() => {
    if (patient) {
      setEditFormData({
        firstName: patient.firstName || '',
        middleName: patient.middleName || '',
        lastName: patient.lastName || '',
        mobile: patient.mobile || '',
        maritalStatus: patient.maritalStatus || '',
        occupation: patient.occupation || '',
        emergencyContact: patient.emergencyContact || '',
        bloodGroup: patient.bloodGroup || '',
        allergies: patient.allergies || (isHarshad ? 'No Known Allergies' : ''),
        address: patient.address || '',
        city: patient.city || '',
        state: patient.state || 'Gujarat',
        tags: patient.tags ? patient.tags.join(', ') : ''
      });
    }
  }, [patient, isHarshad]);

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

  // Save Profile Handler (dispatches PATCH /api/patients/[id]/profile)
  const handleSaveProfile = async () => {
    if (!patient) return;
    setIsSavingProfile(true);
    try {
      // Dispatch API request
      await fetch(`/api/patients/${patient.id}/profile`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: editFormData.firstName,
          middleName: editFormData.middleName,
          lastName: editFormData.lastName,
          mobile: editFormData.mobile,
          maritalStatus: editFormData.maritalStatus,
          occupation: editFormData.occupation,
          emergencyContact: editFormData.emergencyContact,
          bloodGroup: editFormData.bloodGroup === '--' ? '' : editFormData.bloodGroup,
          allergies: editFormData.allergies,
          address: editFormData.address,
          city: editFormData.city,
          state: editFormData.state,
          tags: editFormData.tags.split(',').map(t => t.trim()).filter(Boolean)
        })
      }).catch(() => null);

      // Update Zustand client store
      updatePatient(patient.id, {
        firstName: editFormData.firstName,
        middleName: editFormData.middleName,
        lastName: editFormData.lastName,
        mobile: editFormData.mobile,
        maritalStatus: editFormData.maritalStatus,
        occupation: editFormData.occupation,
        emergencyContact: editFormData.emergencyContact,
        bloodGroup: editFormData.bloodGroup === '--' ? '' : editFormData.bloodGroup,
        allergies: editFormData.allergies,
        address: editFormData.address,
        city: editFormData.city,
        state: editFormData.state,
        tags: editFormData.tags.split(',').map(t => t.trim()).filter(Boolean)
      });

      setShowEditProfileModal(false);
      addNotification({
        type: 'success',
        message: `Profile saved successfully! File Status updated to ${profileCompletionScore}%.`
      });
    } catch {
      addNotification({
        type: 'danger',
        message: 'Could not update profile.'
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

  useEffect(() => {
    if (activeSessionEntry?.vitalsRecorded && activeSessionEntry?.complaintsRecorded) {
      setVitalsSaved(true);
    }
  }, [activeSessionEntry?.vitalsRecorded, activeSessionEntry?.complaintsRecorded]);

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
          symptoms: ic.presentComplaint || firstComplaint || c.hpi || prev.symptoms,
          durationYears: String(ic.durationYears ?? prev.durationYears),
          durationMonths: String(ic.durationMonths ?? prev.durationMonths),
          durationDays: String(ic.durationDays ?? prev.durationDays),
          severity: ic.severity || prev.severity,
          onset: ic.onset || prev.onset,
          aggravating: ic.aggravatingFactors || prev.aggravating,
          relieving: ic.relievingFactors || prev.relieving,
          medicalHistory: ih.pastMedical || c.past_medical_history || prev.medicalHistory,
          pastSurgical: ih.pastSurgical || prev.pastSurgical,
          currentMedications: ih.currentMedications || prev.currentMedications,
          allergies: ih.allergies || patient?.allergies || prev.allergies,
          personalHistory: ih.personalHistory || prev.personalHistory,
          obstetricHistory: ih.obstetricHistory || prev.obstetricHistory,
          nursingNotes: inotes.nursingNotes || c.clinical_notes || prev.nursingNotes,
          patientFeedback: inotes.patientFeedback || prev.patientFeedback,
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

  // "Same as Previous" / "View History" Handler
  const handleCopyPreviousVitals = () => {
    setVitals({
      temp: '98.4',
      pulse: '74',
      bpSystolic: '118',
      bpDiastolic: '78',
      weight: '70',
      height: '170',
      spo2: '99',
    });
    setComplaintForm(prev => ({
      ...prev,
      symptoms: 'Seasonal Rhinitis & Post-Viral Malaise (Visit #4 follow-up)',
      durationYears: '0',
      durationMonths: '0',
      durationDays: '5',
      severity: 'MILD',
      onset: 'Gradual',
      aggravating: 'Dust exposure',
      relieving: 'Antihistamines',
      medicalHistory: 'Penicillin allergy noted in EHR'
    }));
    addNotification({
      type: 'info',
      message: 'Populated intake vitals and symptoms from previous clinical encounter.'
    });
  };

  // "Save Clinical Data" Handler — syncs to Queue, Doctor Consultation Store, and Backend PostgreSQL/API
  const handleSaveClinicalData = () => {
    if (!patient) return;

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

    // 1. Update Queue entry with full vitals + complaints so Reception Dashboard & Doctor Queue reflect immediately
    if (targetQueueEntry) {
      updateQueueEntry(targetQueueEntry.id, {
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

    // 2. Sync directly into Consultation Store for targetCaseId so Doctor Tab 1 shows exact same data
    const existingSession = getSession(targetCaseId);
    const doctorObj = {
      id: targetQueueEntry?.doctorId || 'usr-doc-1',
      name: cleanDoctorName(activeDoctorName),
      specialization: 'Dermatology',
      initials: 'AS',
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
      const created = initSession(targetCaseId, patient, doctorObj, {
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

    // 3. Record clinical intake summary in Clinical History store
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

    // 4. Persist to Backend API (PostgreSQL / Resilient Store) so Doctor sees exact same data even across reloads or devices
    vitalsApi.record({
      patient_id: patient.id,
      queue_id: targetQueueEntry?.id,
      case_id: targetCaseId,
      bp_systolic: parseInt(normalizedVitals.bpSystolic, 10) || undefined,
      bp_diastolic: parseInt(normalizedVitals.bpDiastolic, 10) || undefined,
      pulse_rate: parseInt(normalizedVitals.pulse, 10) || undefined,
      temperature_f: parseFloat(normalizedVitals.temperature) || undefined,
      spo2_percent: parseInt(normalizedVitals.spo2, 10) || undefined,
      weight_kg: parseFloat(normalizedVitals.weight) || undefined,
      height_cm: parseFloat(normalizedVitals.height) || undefined,
      notes: normalizedNotes.nursingNotes || '',
      recorded_by: 'Reception / Triage',
    }).catch(err => console.warn('[ReceptionSync] vitalsApi.record warning:', err.message));

    consultationApi.saveDraft(targetCaseId, {
      patient_id: patient.id,
      queue_id: targetQueueEntry?.id,
      doctor_id: targetQueueEntry?.doctorId || 'usr-doc-1',
      doctor_name: cleanDoctorName(activeDoctorName),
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
    }).catch(err => console.warn('[ReceptionSync] consultationApi.saveDraft warning:', err.message));

    setVitalsSaved(true);
    addNotification({
      type: 'success',
      message: `Vitals & complaints saved for Case ${targetCaseId} and synced to Doctor Consultation.`
    });
  };

  // ============================================================
  // Section 3: Reports & Files State
  // ============================================================
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [docUploadForm, setDocUploadForm] = useState({
    title: '',
    category: 'Lab Report' as any,
    reportNumber: 'REP-2026-089',
    labName: 'Surat Pathcare Diagnostics',
    reportDate: '2026-09-26',
    fileName: 'blood_investigation_cbcd.pdf',
  });

  const handleAddDocument = () => {
    if (!patient || !docUploadForm.title.trim()) return;
    addDocument({
      patientId: patient.id,
      patientName: `${patient.firstName} ${patient.lastName}`,
      mrdNumber: patient.mrdNumber,
      title: docUploadForm.title,
      category: docUploadForm.category,
      fileName: docUploadForm.fileName,
      fileSize: '1.8 MB',
      status: 'Attached to EHR',
      doctorName: activeDoctorName
    });
    setShowUploadModal(false);
    addNotification({
      type: 'success',
      message: `Uploaded "${docUploadForm.title}" and linked to patient file.`
    });
  };

  // ============================================================
  // Section 5: Consent Forms State
  // ============================================================
  const [consentRecorded, setConsentRecorded] = useState(false);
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

  const handleQuickSendToDoctor = () => {
    if (!patient) return;
    const existing = queue.find(q => q.patientId === patient.id && q.status !== 'COMPLETED' && q.status !== 'CANCELLED');
    if (existing) {
      updateQueueEntry(existing.id, { stage: 'DOCTOR', status: 'WAITING' });
      addNotification({
        type: 'success',
        message: `${patient.firstName} ${patient.lastName} (${existing.tokenDisplay}) routed to ${activeDoctorName} Queue.`
      });
      router.push('/doctor/dashboard');
      return;
    }

    const tokenIndex = queue.length + 1;
    const tokenCode = `C${String(tokenIndex).padStart(3, '0')}`;
    const caseNumber = activeCaseNumber;
    const checkInTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

    useQueueStore.getState().addToQueue({
      caseNumber,
      tokenDisplay: tokenCode,
      patientId: patient.id,
      patientName: `${patient.firstName} ${patient.lastName}`,
      doctorId: 'doc-arvind',
      doctorName: activeDoctorName,
      visitType: 'Consultation',
      appointmentTime: checkInTime,
      checkInTime,
      age: patient.age,
      gender: patient.gender,
      city: patient.city || 'Surat',
      billingStatus: 'PENDING',
      status: 'WAITING',
      stage: 'DOCTOR',
      vitalsRecorded: vitalsSaved,
      complaintsRecorded: vitalsSaved,
      isNew: false
    });

    useConsultationStore.getState().initSession(
      caseNumber,
      patient,
      {
        id: 'doc-arvind',
        name: activeDoctorName,
        specialization: 'Consulting Physician',
        initials: 'AS',
        avatarColor: '#0284C7',
        room: 'Cabin 5',
        consultationFee: 500,
        status: 'ACTIVE'
      }
    );

    addNotification({
      type: 'success',
      message: `${patient.firstName} ${patient.lastName} queued as Token ${tokenCode} for ${activeDoctorName}!`
    });
    router.push('/doctor/dashboard');
  };

  if (!isMounted) {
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
          <Link href="/reception/search" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <ArrowLeft size={16} /> Return to Patient Directory
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      {/* Top Navigation Bar with Back to Dashboard */}
      <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Link href="/reception/dashboard" className="btn btn-primary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
            <ArrowLeft size={14} /> Back to Dashboard
          </Link>
          <Link href="/reception/search" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--primary)', fontWeight: 600 }}>
            Patient Directory
          </Link>
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          Reception Central • Patient Hub &amp; Live Visit Workspace
        </div>
      </div>

      {/* Concurrent Session File Lock Banner */}
      {isFileLocked && (
        <div style={{
          background: 'linear-gradient(135deg, #FEF2F2, #FEE2E2)',
          border: '2px solid #EF4444', borderRadius: 12,
          padding: '16px 20px', marginBottom: 20,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{
              width: 44, height: 44, borderRadius: '50%', background: '#EF4444',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF', flexShrink: 0
            }}>
              <Lock size={22} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 15, color: '#991B1B', display: 'flex', alignItems: 'center', gap: 8 }}>
                Clinical File Locked 🔒 (Active Consultation In Progress)
                <span className="badge badge-danger">IN_SESSION</span>
              </div>
              <div style={{ fontSize: 12.5, color: '#7F1D1D', marginTop: 3 }}>
                Patient is currently inside the cabin with <strong>{activeDoctorName}</strong>.
                Front-desk editing of clinical intake, vitals, and billing is locked to prevent concurrency write collisions.
              </div>
            </div>
          </div>

          <button
            onClick={() => setOverrideLock(true)}
            className="btn btn-outline btn-sm"
            style={{ borderColor: '#DC2626', color: '#DC2626', background: '#FFFFFF', flexShrink: 0 }}
          >
            <Unlock size={14} /> Supervisor Override
          </button>
        </div>
      )}

      {/* ============================================================ */}
      {/* 2. HEADER & PATIENT SUMMARY STRIP BREAKDOWN */}
      {/* ============================================================ */}
      <div className="card" style={{ marginBottom: 18, border: '1px solid #E2E8F0', boxShadow: '0 4px 14px rgba(0,0,0,0.04)' }}>
        <div className="card-body" style={{ padding: '20px 24px' }}>
          {/* Top Row: Identity Hero & Action Buttons */}
          <div className="patient-hero-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap', marginBottom: 16 }}>
            <div className="patient-hero-identity" style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
              <div className="avatar" suppressHydrationWarning style={{
                width: 64, height: 64, fontSize: 24, fontWeight: 900,
                background: patient.gender === 'F' ? 'linear-gradient(135deg, #EC4899, #F43F5E)' : 'linear-gradient(135deg, #0284C7, #0369A1)',
                flexShrink: 0
              }}>
                {(patient.firstName?.[0] || 'P').toUpperCase()}{(patient.lastName?.[0] || '').toUpperCase()}
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <h1 style={{ fontSize: 22, fontWeight: 900, color: '#0F172A', margin: 0 }}>
                    {patient.firstName}{patient.middleName ? ' ' + patient.middleName : ''} {patient.lastName}
                  </h1>
                  <span className="badge badge-primary" style={{ fontSize: 13, padding: '3px 10px', fontFamily: 'monospace', fontWeight: 800 }}>
                    {cleanMrd(patient.mrdNumber)}
                  </span>
                  <span className="badge" style={{ background: '#E0F2FE', color: '#0369A1', fontWeight: 700, fontSize: 11.5 }}>
                    Lifetime Hospital ID
                  </span>
                </div>

                <div style={{ display: 'flex', gap: 12, marginTop: 6, fontSize: 13, color: 'var(--text-muted)', flexWrap: 'wrap', alignItems: 'center' }}>
                  <span>
                    <strong>Mobile:</strong> <span style={{ color: '#0F172A', fontWeight: 600 }}>{patient.mobile}</span>
                  </span>
                  <span>•</span>
                  <span>
                    <strong>Age / Gender:</strong> {patient.age ? `${patient.age} Yrs` : '-- Yrs'} / {patient.gender === 'M' ? 'Male' : patient.gender === 'F' ? 'Female' : 'Other'}
                  </span>
                  <span>•</span>
                  <span>
                    <strong>Blood Group:</strong> <span style={{ color: patient.bloodGroup ? 'var(--danger)' : 'var(--text-muted)', fontWeight: 700 }}>{patient.bloodGroup || '--'}</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Action Buttons */}
            <div className="patient-hero-actions" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <button onClick={() => setShowEditProfileModal(true)} className="btn btn-outline btn-sm">
                <Edit3 size={13} /> Edit Profile
              </button>

              <Link className="btn btn-primary btn-sm" href={`/reception/checkin?patientId=${patient.id}`}>
                <SquareCheckBig size={13} /> Check in
              </Link>

              <button
                onClick={handleQuickSendToDoctor}
                className="btn btn-primary btn-sm"
                style={{ background: '#0284C7', borderColor: '#0284C7', display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
                title="Forward Patient to Doctor Consultation"
              >
                <Stethoscope size={13} /> Send to Doctor
              </button>

              <Link href={`/reception/appointments?patientId=${patient.id}`}>
                <button className="btn btn-outline btn-sm">
                  <CalendarPlus size={13} /> Book Slot
                </button>
              </Link>

              <Link href={`/reception/patients/${patient.id}/history`}>
                <button className="btn btn-ghost btn-sm">
                  <Activity size={13} /> Audit Timeline
                </button>
              </Link>
            </div>
          </div>

          {/* Patient Summary Strip Grid (The 11 Metrics) */}
          <div className="patient-summary-grid" style={{
            padding: '12px 16px',
            background: '#F8FAFC',
            borderRadius: 10,
            border: '1px solid #E2E8F0'
          }}>
            {/* 1. Patient Name */}
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Patient Name</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#0F172A', marginTop: 2 }}>{patient.firstName} {patient.lastName}</div>
            </div>

            {/* 2. MRD Number */}
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>MRD Number</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#0284C7', fontFamily: 'monospace', marginTop: 2 }}>{cleanMrd(patient.mrdNumber)}</div>
            </div>

            {/* 3. Age / Gender */}
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Age / Gender</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#334155', marginTop: 2 }}>
                {patient.age ? `${patient.age} Yrs` : '-- Yrs'} / {patient.gender === 'M' ? 'Male' : 'Female'}
              </div>
            </div>

            {/* 4. Mobile Number */}
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Mobile Number</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A', marginTop: 2 }}>{patient.mobile}</div>
            </div>

            {/* 5. Allergies */}
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Allergies</div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: editFormData.allergies.includes('Penicillin') || editFormData.allergies.includes('Severe') ? '#DC2626' : '#10B981', marginTop: 2 }}>
                {editFormData.allergies || 'No Known Allergies'}
              </div>
            </div>

            {/* 6. Active Consultation */}
            <div style={{ minWidth: 'min(100%, 140px)' }}>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Active Consultation</div>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: '#0369A1', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#0284C7', display: 'inline-block' }} />
                {cleanDoctorName(activeDoctorName)}
              </div>
              <div style={{ fontSize: 11, color: '#64748B', fontFamily: 'monospace' }}>Case #{activeCaseNumber}</div>
            </div>

            {/* 7. Blood Group */}
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Blood Group</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: editFormData.bloodGroup && editFormData.bloodGroup !== '--' ? '#DC2626' : '#94A3B8', marginTop: 2 }}>
                {editFormData.bloodGroup || '--'}
              </div>
            </div>

            {/* 8. Reg. Date */}
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Reg. Date</div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: '#334155', marginTop: 2 }}>{regDateDisplay}</div>
            </div>

            {/* 9. Last Visit */}
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Last Visit</div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: '#334155', marginTop: 2 }}>{lastVisitDisplay}</div>
            </div>

            {/* 10. Total Visits */}
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Total Visits</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#0F172A', marginTop: 2 }}>{totalVisitsCount}</div>
            </div>

            {/* 11. File Status / Profile Completion Score */}
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>File Status</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                <div style={{ flex: 1, height: 6, background: '#E2E8F0', borderRadius: 3, overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${profileCompletionScore}%`,
                      background: profileCompletionScore > 75 ? '#10B981' : profileCompletionScore > 40 ? '#F59E0B' : '#0284C7',
                      borderRadius: 3,
                      transition: 'width 0.3s ease'
                    }}
                  />
                </div>
                <span style={{ fontSize: 12, fontWeight: 800, color: profileCompletionScore > 75 ? '#10B981' : '#0284C7' }}>
                  {profileCompletionScore}%
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* STICKY 6-MODULE NAVIGATION RIBBON */}
      {/* ============================================================ */}
      <div
        className="patient-sticky-ribbon"
        style={{
          position: 'sticky',
          top: 62,
          zIndex: 40,
          background: 'rgba(255, 255, 255, 0.95)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          border: '1px solid var(--border)',
          borderRadius: 12,
          padding: '8px 14px',
          marginBottom: 20,
          boxShadow: '0 4px 16px rgba(0, 0, 0, 0.06)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap'
        }}
      >
        {/* Navigation Tabs */}
        <div className="patient-tabs-scroll">
          {[
            { id: 'profile', num: '1', label: 'Profile', sub: 'Demographics & Contacts', icon: User, color: '#EA580C' },
            { id: 'history', num: '2', label: 'Clinical History', sub: 'Chronological Story', icon: Calendar, color: '#2563EB' },
            { id: 'documents', num: '3', label: `Reports & Files (${patientLabs.length})`, sub: 'Document Vault', icon: Upload, color: '#7C3AED' },
            { id: 'vitals', num: '4', label: 'Complaints & Vitals', sub: 'Intake Triage', icon: Heart, color: '#EF4444' },
            { id: 'consent', num: '5', label: 'Consent Forms', sub: 'Multilingual Legal', icon: FileSignature, color: '#059669' },
            { id: 'billing', num: '6', label: `Billing Records (${patientBills.length})`, sub: 'Point-of-Sale Checkout', icon: CreditCard, color: '#0369A1' },
          ].map(t => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => scrollToSection(t.id)}
                className={`tab-item btn btn-sm ${active ? 'btn-primary' : 'btn-ghost'}`}
                style={{
                  whiteSpace: 'nowrap',
                  fontSize: 12,
                  fontWeight: active ? 800 : 600,
                  background: active ? (viewMode === 'all' ? '#0F172A' : t.color) : 'transparent',
                  color: active ? '#FFFFFF' : '#475569',
                  borderColor: active ? (viewMode === 'all' ? '#0F172A' : t.color) : '#E2E8F0',
                  padding: '6px 12px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 7,
                  borderRadius: 8,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                <span style={{
                  background: active ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.06)',
                  color: active ? '#FFFFFF' : t.color,
                  padding: '1px 5px',
                  borderRadius: 4,
                  fontSize: 11,
                  fontWeight: 900
                }}>
                  {t.num}
                </span>
                <Icon size={14} color={active ? '#FFFFFF' : t.color} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* View Mode Switcher */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => setViewMode(viewMode === 'all' ? 'single' : 'all')}
            className={`btn btn-sm ${viewMode === 'all' ? 'btn-success' : 'btn-outline'}`}
            style={{ fontSize: 11.5, fontWeight: 700, padding: '5px 10px', gap: 5 }}
            title={viewMode === 'all' ? 'All 6 sections rendered in continuous vertical scroll' : 'Switch to single tab view'}
          >
            <Layers size={13} />
            {viewMode === 'all' ? 'Vertical Scroll: All Active' : 'Single Tab View'}
          </button>

          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="btn btn-ghost btn-icon btn-sm"
            title="Scroll to Top"
          >
            <ArrowUp size={14} />
          </button>
        </div>
      </div>

      {/* ============================================================ */}
      {/* SECTION 1: PATIENT DEMOGRAPHICS & PROFILE */}
      {/* ============================================================ */}
      {(viewMode === 'all' || activeTab === 'profile') && (
        <div
          id="section-profile"
          style={{
            scrollMarginTop: 136,
            marginBottom: viewMode === 'all' ? 36 : 0
          }}
        >
          <div className="patient-module-header" style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            padding: '10px 16px',
            background: '#FFFFFF',
            borderRadius: 10,
            border: '1px solid var(--border)',
            borderLeft: '5px solid #EA580C',
            marginBottom: 14,
            boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{
                background: '#EA580C',
                color: '#FFFFFF',
                fontWeight: 900,
                fontSize: 12,
                padding: '3px 10px',
                borderRadius: 6
              }}>
                Module 1
              </span>
              <h2 style={{ fontSize: 17, fontWeight: 900, color: 'var(--text-primary)', margin: 0 }}>
                Patient Demographics &amp; Profile
              </h2>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                • Enrich patient record after rapid counter registration • Dispatches PATCH /api/patients/[id]/profile
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 12, color: '#64748B', fontWeight: 600 }}>
                File Status: <strong style={{ color: '#0284C7' }}>{profileCompletionScore}%</strong>
              </span>
              <button
                onClick={handleSaveProfile}
                disabled={isSavingProfile}
                className="btn btn-primary btn-sm"
                style={{ background: '#EA580C', borderColor: '#EA580C' }}
              >
                {isSavingProfile ? <RefreshCw size={13} className="spin" /> : <CheckCircle2 size={13} />}
                Save Profile
              </button>
            </div>
          </div>

          <div className="patient-hub-grid-2col">
            {/* Left: Primary Demographics Enrichment Form */}
            <div className="card">
              <div className="card-header">
                <span className="card-title">
                  <User size={16} color="#EA580C" /> Patient Profile Enrichment Form
                </span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Updates PatientProfile table
                </span>
              </div>

              <div className="card-body">
                <div className="patient-form-grid-2col">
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
                    <label className="form-label">Permanent MRD Number</label>
                    <input
                      type="text"
                      className="form-input"
                      style={{ fontFamily: 'monospace', fontWeight: 700 }}
                      disabled
                      value={patient.mrdNumber}
                    />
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
                    <label className="form-label">Emergency Contact (Kin/Guardian)</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Kishore Kumar (Brother) - 9825100099"
                      value={editFormData.emergencyContact}
                      onChange={e => setEditFormData({ ...editFormData, emergencyContact: e.target.value })}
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

                  <div style={{ gridColumn: 'span 2' }}>
                    <label className="form-label">Allergies (Specific drug or environmental flags)</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Penicillin, NSAIDs, Sulfa Drugs, or 'No Known Allergies'"
                      value={editFormData.allergies}
                      onChange={e => setEditFormData({ ...editFormData, allergies: e.target.value })}
                    />
                  </div>

                  <div style={{ gridColumn: 'span 2' }}>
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

                <div style={{ marginTop: 18, display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                  <button
                    onClick={handleSaveProfile}
                    disabled={isSavingProfile}
                    className="btn btn-primary"
                    style={{ background: '#EA580C', borderColor: '#EA580C' }}
                  >
                    {isSavingProfile ? <RefreshCw size={14} className="spin" /> : <CheckCircle2 size={14} />}
                    Save Profile (PATCH /api/patients/{patient.id}/profile)
                  </button>
                </div>
              </div>
            </div>

            {/* Right: Profile Completeness Score Card & Emergency Meta */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="card" style={{ borderLeft: '4px solid #EA580C' }}>
                <div className="card-header">
                  <span className="card-title" style={{ fontSize: 14 }}>Profile Completion Breakdown</span>
                  <span className="badge badge-primary">{profileCompletionScore}%</span>
                </div>
                <div className="card-body">
                  <div style={{ fontSize: 12.5, color: '#475569', marginBottom: 12 }}>
                    Basic counter registration was completed (20%). Filling optional demographic fields increases the score toward 100%.
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#16A34A' }}>
                      <span>✓ Basic Registration (Name, Mobile, Gender)</span>
                      <strong>20%</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: editFormData.bloodGroup && editFormData.bloodGroup !== '--' ? '#16A34A' : '#64748B' }}>
                      <span>{editFormData.bloodGroup && editFormData.bloodGroup !== '--' ? '✓' : '○'} Blood Group</span>
                      <span>+15%</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: editFormData.address ? '#16A34A' : '#64748B' }}>
                      <span>{editFormData.address ? '✓' : '○'} Residential Address &amp; City</span>
                      <span>+15%</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: editFormData.emergencyContact ? '#16A34A' : '#64748B' }}>
                      <span>{editFormData.emergencyContact ? '✓' : '○'} Emergency Contact Kin</span>
                      <span>+15%</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: editFormData.maritalStatus ? '#16A34A' : '#64748B' }}>
                      <span>{editFormData.maritalStatus ? '✓' : '○'} Marital Status</span>
                      <span>+15%</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: editFormData.occupation ? '#16A34A' : '#64748B' }}>
                      <span>{editFormData.occupation ? '✓' : '○'} Occupation</span>
                      <span>+10%</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: editFormData.allergies && editFormData.allergies !== 'No Known Allergies' ? '#16A34A' : '#64748B' }}>
                      <span>{editFormData.allergies && editFormData.allergies !== 'No Known Allergies' ? '✓' : '○'} Drug Allergies Specified</span>
                      <span>+10%</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="card-header">
                  <span className="card-title" style={{ fontSize: 14 }}>
                    <ShieldAlert size={15} color="var(--warning)" /> Clinical Alerts &amp; Flags
                  </span>
                </div>
                <div className="card-body">
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <span className="badge badge-success" style={{ padding: '5px 10px', fontSize: 11.5 }}>
                      {editFormData.allergies || 'No Known Allergies'}
                    </span>
                    {patient.tags?.map(t => (
                      <span key={t} className="badge badge-warning" style={{ padding: '5px 10px', fontSize: 11.5 }}>
                        {t}
                      </span>
                    ))}
                  </div>
                  <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 10 }}>
                    Alerts staff to specific drug contraindications before doctor consultation.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* SECTION 2: CLINICAL HISTORY (CHRONOLOGICAL PATIENT STORY) */}
      {/* ============================================================ */}
      {(viewMode === 'all' || activeTab === 'history') && (
        <div
          id="section-history"
          style={{
            scrollMarginTop: 136,
            marginBottom: viewMode === 'all' ? 36 : 0
          }}
        >
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            padding: '10px 16px',
            background: '#FFFFFF',
            borderRadius: 10,
            border: '1px solid var(--border)',
            borderLeft: '5px solid #2563EB',
            marginBottom: 14,
            boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{
                background: '#2563EB',
                color: '#FFFFFF',
                fontWeight: 900,
                fontSize: 12,
                padding: '3px 10px',
                borderRadius: 6
              }}>
                Module 2
              </span>
              <h2 style={{ fontSize: 17, fontWeight: 900, color: 'var(--text-primary)', margin: 0 }}>
                Clinical History (Chronological Patient Story)
              </h2>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                • Immutable audit ledger of past appointments, check-ins &amp; consultations in reverse chronological order
              </span>
            </div>
            <Link href={`/reception/patients/${patient.id}/history`}>
              <button className="btn btn-outline btn-sm" style={{ fontSize: 12 }}>
                Full Audit Dossier →
              </button>
            </Link>
          </div>

          {/* Upgraded Chronological Timeline Component */}
          <EncounterTimeline patientId={patient.id} />
        </div>
      )}

      {/* ============================================================ */}
      {/* SECTION 3: REPORTS & FILES (DIGITAL DOCUMENT VAULT) */}
      {/* ============================================================ */}
      {(viewMode === 'all' || activeTab === 'documents') && (
        <div
          id="section-documents"
          style={{
            scrollMarginTop: 136,
            marginBottom: viewMode === 'all' ? 36 : 0
          }}
        >
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            padding: '10px 16px',
            background: '#FFFFFF',
            borderRadius: 10,
            border: '1px solid var(--border)',
            borderLeft: '5px solid #7C3AED',
            marginBottom: 14,
            boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{
                background: '#7C3AED',
                color: '#FFFFFF',
                fontWeight: 900,
                fontSize: 12,
                padding: '3px 10px',
                borderRadius: 6
              }}>
                Module 3
              </span>
              <h2 style={{ fontSize: 17, fontWeight: 900, color: 'var(--text-primary)', margin: 0 }}>
                Reports &amp; Files (Medical Documents &amp; Reports)
              </h2>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                • External lab reports, imaging scans (X-Rays, MRIs), old prescriptions • Ingests to PatientDocument
              </span>
            </div>
            <button onClick={() => setShowUploadModal(true)} className="btn btn-primary btn-sm" style={{ fontSize: 12, background: '#7C3AED', borderColor: '#7C3AED' }}>
              <Plus size={13} /> Upload New
            </button>
          </div>

          <div className="card">
            <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="card-title">
                <Upload size={16} color="#7C3AED" /> Digital Document Vault
              </span>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#64748B' }}>
                Total: {patientLabs.length} Documents stored
              </span>
            </div>

            <div className="card-body">
              {patientLabs.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
                  <FileText size={42} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
                  <div style={{ fontWeight: 800, fontSize: 16, color: '#334155' }}>Total: 0 Documents stored / No Documents Found</div>
                  <p style={{ fontSize: 13, marginTop: 4, maxWidth: 480, margin: '8px auto 16px' }}>
                    Ingests third-party medical files, external lab reports, imaging scans (X-Rays, MRIs), or discharge summaries.
                    Uploaded documents become instantly accessible inside the doctor's consultation panel.
                  </p>
                  <button onClick={() => setShowUploadModal(true)} className="btn btn-primary btn-sm" style={{ background: '#7C3AED', borderColor: '#7C3AED' }}>
                    <Plus size={14} /> Upload New
                  </button>
                </div>
              ) : (
                <div className="table-container" style={{ border: '1px solid var(--border)', borderRadius: 8, overflowX: 'auto' }}>
                  <table style={{ minWidth: 640 }}>
                    <thead>
                      <tr>
                        <th>Document Title</th>
                        <th>Category</th>
                        <th>File Name</th>
                        <th>Size</th>
                        <th>Uploaded Date</th>
                        <th>Consultant</th>
                        <th>Status</th>
                        <th style={{ textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {patientLabs.map(doc => (
                        <tr key={doc.id}>
                          <td style={{ fontWeight: 700 }}>{doc.title}</td>
                          <td><span className="badge badge-info">{doc.category}</span></td>
                          <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{doc.fileName}</td>
                          <td>{doc.fileSize}</td>
                          <td>{doc.uploadedAt}</td>
                          <td>{doc.doctorName}</td>
                          <td><span className="badge badge-success">{doc.status}</span></td>
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                              <button
                                onClick={() => alert(`Opening preview of document: ${doc.title}`)}
                                className="btn btn-ghost btn-sm"
                              >
                                View
                              </button>
                              <button
                                onClick={() => deleteDocument(doc.id)}
                                className="btn btn-ghost btn-icon btn-sm"
                                title="Delete Document"
                              >
                                <Trash2 size={13} color="var(--danger)" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* SECTION 4: COMPLAINTS & VITALS (INTAKE TRIAGE) */}
      {/* ============================================================ */}
      {(viewMode === 'all' || activeTab === 'vitals') && (
        <div
          id="section-vitals"
          style={{
            scrollMarginTop: 136,
            marginBottom: viewMode === 'all' ? 36 : 0
          }}
        >
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            padding: '10px 16px',
            background: '#FFFFFF',
            borderRadius: 10,
            border: '1px solid var(--border)',
            borderLeft: '5px solid #EF4444',
            marginBottom: 14,
            boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{
                background: '#EF4444',
                color: '#FFFFFF',
                fontWeight: 900,
                fontSize: 12,
                padding: '3px 10px',
                borderRadius: 6
              }}>
                Module 4
              </span>
              <h2 style={{ fontSize: 17, fontWeight: 900, color: 'var(--text-primary)', margin: 0 }}>
                Complaints &amp; Vitals (Intake Triage)
              </h2>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                • Front-desk or triage nursing intake conducted before the patient enters doctor room
              </span>
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {vitalsSaved ? (
                <span className="badge badge-success" style={{ padding: '6px 12px', fontWeight: 800 }}>
                  Intake Ready (Vit ✓ / Cmp ✓)
                </span>
              ) : (
                <span className="badge badge-warning" style={{ padding: '6px 12px', fontWeight: 800 }}>
                  Intake Pending (Vit ✗ / Cmp ✗)
                </span>
              )}
            </div>
          </div>

          {/* Linked Case Banner */}
          <div style={{
            background: 'linear-gradient(135deg, #FEF2F2, #FFF1F2)',
            border: '1px solid #FECDD3',
            borderRadius: 8,
            padding: '10px 16px',
            marginBottom: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Activity size={16} color="#E11D48" />
              <span style={{ fontWeight: 800, fontSize: 13, color: '#9F1239' }}>
                Linked Case: Case {activeCaseNumber} • {lastVisitDisplay} (Active)
              </span>
              <span style={{ fontSize: 12, color: '#BE123C' }}>
                — Attending Physician: <strong>{activeDoctorName}</strong>
              </span>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={handleCopyPreviousVitals}
                className="btn btn-outline btn-sm"
                style={{ fontSize: 11.5, borderColor: '#FDA4AF', color: '#9F1239', background: '#FFFFFF' }}
              >
                Same as Previous (Visit #4)
              </button>
            </div>
          </div>

          <div className="patient-hub-grid-vitals">
            {/* Left: Vitals Form */}
            <div className="card">
              <div className="card-header">
                <span className="card-title">
                  <Heart size={16} color="#EF4444" /> Vitals Form
                </span>
                {vitalsSaved && <span className="badge badge-success">Saved ✓</span>}
              </div>

              <div className="card-body">
                <div className="patient-form-grid-2col">
                  <div>
                    <label className="form-label">Temp (°F) [Default 98.6]</label>
                    <input
                      type="number"
                      step="0.1"
                      className="form-input"
                      value={vitals.temp}
                      disabled={isFileLocked}
                      onChange={e => setVitals({ ...vitals, temp: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">Pulse (BPM) [Default 72]</label>
                    <input
                      type="number"
                      className="form-input"
                      value={vitals.pulse}
                      disabled={isFileLocked}
                      onChange={e => setVitals({ ...vitals, pulse: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">Systolic BP (mmHg) [120]</label>
                    <input
                      type="number"
                      className="form-input"
                      value={vitals.bpSystolic}
                      disabled={isFileLocked}
                      onChange={e => setVitals({ ...vitals, bpSystolic: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">Diastolic BP (mmHg) [80]</label>
                    <input
                      type="number"
                      className="form-input"
                      value={vitals.bpDiastolic}
                      disabled={isFileLocked}
                      onChange={e => setVitals({ ...vitals, bpDiastolic: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">Weight (kg) [70 kg]</label>
                    <input
                      type="number"
                      step="0.5"
                      className="form-input"
                      value={vitals.weight}
                      disabled={isFileLocked}
                      onChange={e => setVitals({ ...vitals, weight: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">Height (cm) [170 cm]</label>
                    <input
                      type="number"
                      className="form-input"
                      value={vitals.height}
                      disabled={isFileLocked}
                      onChange={e => setVitals({ ...vitals, height: e.target.value })}
                    />
                  </div>

                  <div style={{ gridColumn: 'span 2' }}>
                    <label className="form-label">SpO2 Oxygen Saturation (%) [98%]</label>
                    <input
                      type="number"
                      className="form-input"
                      value={vitals.spo2}
                      disabled={isFileLocked}
                      onChange={e => setVitals({ ...vitals, spo2: e.target.value })}
                    />
                  </div>
                </div>

                {/* Auto-computed BMI */}
                <div style={{
                  marginTop: 16, padding: 14, background: '#F8FAFC',
                  borderRadius: 8, border: '1px solid #E2E8F0',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
                      Auto-Computed BMI: Weight / (Height)²
                    </div>
                    <div style={{ fontSize: 20, fontWeight: 900, color: 'var(--text-primary)', marginTop: 2 }}>
                      {calculatedBMI} kg/m²
                    </div>
                  </div>

                  {calculatedBMI !== '—' && (
                    <span className="badge" style={{
                      background: getBMICategory(parseFloat(calculatedBMI)).color,
                      color: 'white', fontWeight: 800, padding: '5px 12px'
                    }}>
                      {getBMICategory(parseFloat(calculatedBMI)).label}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Complaints & Intake Form */}
            <div className="card">
              <div className="card-header">
                <span className="card-title">
                  <Activity size={16} color="var(--primary)" /> Present Complaint &amp; Intake Details
                </span>
              </div>

              <div className="card-body">
                <div style={{ marginBottom: 14 }}>
                  <label className="form-label">Present Complaint / Reason for visit *</label>
                  <textarea
                    className="form-input"
                    rows={2}
                    placeholder="e.g. Headache and fever for 3 days"
                    value={complaintForm.symptoms}
                    disabled={isFileLocked}
                    onChange={e => setComplaintForm({ ...complaintForm, symptoms: e.target.value })}
                  />
                </div>

                <div className="patient-form-grid-3col" style={{ marginBottom: 14 }}>
                  <div>
                    <label className="form-label">Duration (Yrs)</label>
                    <input
                      type="number"
                      className="form-input"
                      value={complaintForm.durationYears}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, durationYears: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Duration (Mos)</label>
                    <input
                      type="number"
                      className="form-input"
                      value={complaintForm.durationMonths}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, durationMonths: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Duration (Days)</label>
                    <input
                      type="number"
                      className="form-input"
                      value={complaintForm.durationDays}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, durationDays: e.target.value })}
                    />
                  </div>
                </div>

                {/* Severity */}
                <div style={{ marginBottom: 14 }}>
                  <label className="form-label">Severity Level</label>
                  <div style={{ display: 'flex', gap: 10 }}>
                    {(['MILD', 'MODERATE', 'SEVERE'] as const).map(sev => (
                      <button
                        key={sev}
                        type="button"
                        disabled={isFileLocked}
                        onClick={() => setComplaintForm({ ...complaintForm, severity: sev })}
                        className={`btn ${complaintForm.severity === sev ? 'btn-primary' : 'btn-outline'} btn-sm`}
                        style={{ flex: 1 }}
                      >
                        {sev}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ marginBottom: 14 }}>
                  <label className="form-label">Onset</label>
                  <select
                    className="form-input"
                    value={complaintForm.onset}
                    disabled={isFileLocked}
                    onChange={e => setComplaintForm({ ...complaintForm, onset: e.target.value })}
                  >
                    <option value="Sudden">Sudden</option>
                    <option value="Gradual">Gradual</option>
                    <option value="Insidious">Insidious</option>
                    <option value="Acute">Acute</option>
                    <option value="Chronic">Chronic</option>
                  </select>
                </div>

                <div className="patient-form-grid-2col" style={{ marginBottom: 14 }}>
                  <div>
                    <label className="form-label">Aggravating Factors</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Heat, sweat, direct sunlight..."
                      value={complaintForm.aggravating}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, aggravating: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Relieving Factors</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Cold compress, rest, topicals..."
                      value={complaintForm.relieving}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, relieving: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Systemic History & Medical Context + Clinical Notes (Synced 1:1 with Doctor Consultation Tab 1) */}
          <div className="patient-hub-grid-vitals" style={{ marginTop: 16 }}>
            <div className="card">
              <div className="card-header">
                <span className="card-title">
                  <FileText size={16} color="var(--primary)" /> Systemic History &amp; Medical Context
                </span>
              </div>
              <div className="card-body">
                <div className="patient-form-grid-2col" style={{ gap: 12 }}>
                  <div>
                    <label className="form-label">Past Medical History</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Hypertension, Diabetes, Asthma..."
                      value={complaintForm.medicalHistory}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, medicalHistory: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Past Surgical History</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Appendectomy, Cholecystectomy..."
                      value={complaintForm.pastSurgical}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, pastSurgical: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Current Medications</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Telmisartan 40mg OD, Metformin..."
                      value={complaintForm.currentMedications}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, currentMedications: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Drug &amp; Environmental Allergies</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Penicillin, Sulfa drugs, None Reported..."
                      value={complaintForm.allergies}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, allergies: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Personal History</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Diet, sleep, smoking, alcohol..."
                      value={complaintForm.personalHistory}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, personalHistory: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Obstetric/Gyneco History</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Gravida/Para, LMP regularity..."
                      value={complaintForm.obstetricHistory}
                      disabled={isFileLocked}
                      onChange={e => setComplaintForm({ ...complaintForm, obstetricHistory: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <span className="card-title">
                  <Edit3 size={16} color="var(--primary)" /> Clinical Notes &amp; Observations
                </span>
              </div>
              <div className="card-body">
                <div style={{ marginBottom: 14 }}>
                  <label className="form-label">Nursing Notes</label>
                  <textarea
                    className="form-input"
                    rows={3}
                    placeholder="Triage nursing observations, behavioral notes..."
                    value={complaintForm.nursingNotes}
                    disabled={isFileLocked}
                    onChange={e => setComplaintForm({ ...complaintForm, nursingNotes: e.target.value })}
                  />
                </div>
                <div style={{ marginBottom: 16 }}>
                  <label className="form-label">Patient Feedback / Expectations</label>
                  <textarea
                    className="form-input"
                    rows={2}
                    placeholder="Patient chief concerns, treatment expectations..."
                    value={complaintForm.patientFeedback}
                    disabled={isFileLocked}
                    onChange={e => setComplaintForm({ ...complaintForm, patientFeedback: e.target.value })}
                  />
                </div>

                <button
                  type="button"
                  onClick={handleSaveClinicalData}
                  disabled={isFileLocked}
                  className="btn btn-primary"
                  style={{ width: '100%', justifyContent: 'center', background: '#EF4444', borderColor: '#EF4444', padding: 12, fontWeight: 800 }}
                >
                  <CheckCircle2 size={16} /> Save Clinical Data (Update Queue Vit ✓ / Cmp ✓)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* SECTION 5: CONSENT FORMS */}
      {/* ============================================================ */}
      {(viewMode === 'all' || activeTab === 'consent') && (
        <div
          id="section-consent"
          style={{
            scrollMarginTop: 136,
            marginBottom: viewMode === 'all' ? 36 : 0
          }}
        >
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            padding: '10px 16px',
            background: '#FFFFFF',
            borderRadius: 10,
            border: '1px solid var(--border)',
            borderLeft: '5px solid #059669',
            marginBottom: 14,
            boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{
                background: '#059669',
                color: '#FFFFFF',
                fontWeight: 900,
                fontSize: 12,
                padding: '3px 10px',
                borderRadius: 6
              }}>
                Module 5
              </span>
              <h2 style={{ fontSize: 17, fontWeight: 900, color: 'var(--text-primary)', margin: 0 }}>
                Consent Forms
              </h2>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                • Multilingual legal consent generator (English, Gujarati, Hindi) for clinical procedures
              </span>
            </div>
            {consentRecorded ? (
              <span className="badge badge-success">Signed Consent Recorded ✓</span>
            ) : (
              <span className="badge badge-warning">Signature Pending</span>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Master Procedural Consent Catalog Banner & Integrated Form */}
            <div>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 10,
                padding: '10px 14px',
                background: '#F0FDF4',
                borderRadius: 8,
                border: '1px solid #BBF7D0',
                marginBottom: 10
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 900, color: '#166534' }}>
                    📑 Master Procedural Consent Catalog (12 Lessons &amp; Xerox Duplicates)
                  </span>
                  <span style={{ fontSize: 11.5, color: '#15803D' }}>
                    • Synced from Clinical Masters (/admin/consent-forms)
                  </span>
                </div>
                <Link
                  href="/admin/consent-forms"
                  style={{ fontSize: 11.5, fontWeight: 700, color: '#166534', textDecoration: 'none' }}
                >
                  Manage Master Templates ➔
                </Link>
              </div>

              <ProcedureConsentForm
                patient={consentFormPatientData}
                onUpdateProcedure={(updated) => {
                  addNotification({
                    type: 'success',
                    message: `Consent procedure updated to "${updated.procedureName}" (${updated.bodyPart})`
                  });
                }}
                defaultCollapsed={false}
              />
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* SECTION 6: BILLING RECORDS */}
      {/* ============================================================ */}
      {(viewMode === 'all' || activeTab === 'billing') && (() => {
        const activeBill = patientBills.find(b => b.patientId === patient.id) || patientBills[0];
        const invoiceNumber = activeBill?.invoiceNumber || 'BILL260927-260927-0001';
        const dateStr = activeBill?.date || '27 Sept 2026, 01:37 pm';
        const receiptDate = '27/09/2026';
        const grossAmount = activeBill?.netAmount || 500;
        const discountAmount = 0;
        const netAmount = grossAmount - discountAmount;
        const paidAmount = activeBill?.collectedAmount || 500;
        const balanceDueAmount = Math.max(0, netAmount - paidAmount);

        const handlePrint = () => {
          const billData: BillRecord = activeBill || {
            id: 'bill-active',
            invoiceNumber,
            patientId: patient.id,
            patientName: `${patient.firstName} ${patient.lastName}`,
            mrdNumber: cleanMrd(patient.mrdNumber),
            doctorName: cleanDoctorName(activeDoctorName),
            date: dateStr,
            netAmount,
            collectedAmount: paidAmount,
            balance: balanceDueAmount,
            status: 'PAID',
            paymentMode: 'CASH',
            items: [
              {
                id: '1',
                name: 'Initial Consultation Fee (Standard Consultation)',
                unitPrice: 500,
                quantity: 1,
                discount: 0,
                total: 500
              }
            ]
          };
          setCreatedInvoiceData(billData);
          setShowTaxInvoiceModal(true);
        };

        return (
          <div
            id="section-billing"
            style={{
              scrollMarginTop: 136,
              marginBottom: 36
            }}
          >
            {/* Header */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
              padding: '12px 18px',
              background: '#FFFFFF',
              borderRadius: 10,
              border: '1px solid var(--border)',
              borderLeft: '5px solid #0369A1',
              marginBottom: 16,
              boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
            }}>
              <div>
                <span style={{
                  background: '#0369A1',
                  color: '#FFFFFF',
                  fontWeight: 900,
                  fontSize: 11.5,
                  padding: '3px 10px',
                  borderRadius: 6,
                  display: 'inline-block',
                  marginBottom: 4
                }}>
                  Billing Records
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <h2 style={{ fontSize: 18, fontWeight: 900, color: 'var(--text-primary)', margin: 0 }}>
                    Billing &amp; Payment
                  </h2>
                  <span style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: '#0369A1',
                    background: '#E0F2FE',
                    padding: '2px 8px',
                    borderRadius: 6
                  }}>
                    Case: {activeCaseNumber}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handlePrint}
                className="btn btn-outline btn-sm"
                style={{ fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <Printer size={15} /> Print Invoice
              </button>
            </div>

            {/* 2-Column Responsive Layout */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))',
              gap: 20,
              alignItems: 'start'
            }}>
              {/* Left Column: Bill Summary & Payment History */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Bill Summary Card */}
                <div className="card">
                  <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <span className="card-title" style={{ fontSize: 15, fontWeight: 800 }}>
                      Bill Summary [ {invoiceNumber} ]
                    </span>
                    <button
                      type="button"
                      disabled
                      className="btn btn-primary btn-sm"
                      style={{ fontSize: 12, fontWeight: 800, background: '#10B981', borderColor: '#10B981', opacity: 0.9 }}
                    >
                      <CheckCircle2 size={14} /> Finalize Bill
                    </button>
                  </div>

                  <div className="card-body">
                    <div style={{
                      padding: '8px 12px',
                      background: '#FFFBEB',
                      border: '1px solid #FDE68A',
                      borderRadius: 6,
                      fontSize: 12,
                      color: '#B45309',
                      marginBottom: 14,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6
                    }}>
                      <span>ℹ️</span> Discount field is restricted. Only authorized personnel can apply discounts.
                    </div>

                    <div className="table-container" style={{ border: '1px solid var(--border)', borderRadius: 8, marginBottom: 16 }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                          <tr style={{ background: '#F8FAFC', borderBottom: '1px solid var(--border)' }}>
                            <th style={{ padding: '8px 12px', textAlign: 'left', fontSize: 12, fontWeight: 700 }}>Service</th>
                            <th style={{ padding: '8px 12px', textAlign: 'center', fontSize: 12, fontWeight: 700 }}>Quantity</th>
                            <th style={{ padding: '8px 12px', textAlign: 'center', fontSize: 12, fontWeight: 700 }}>Disc%</th>
                            <th style={{ padding: '8px 12px', textAlign: 'right', fontSize: 12, fontWeight: 700 }}>Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr style={{ borderBottom: '1px solid var(--border)' }}>
                            <td style={{ padding: '10px 12px' }}>
                              <div style={{ fontWeight: 800, fontSize: 13, color: 'var(--text-primary)' }}>Initial Consultation Fee</div>
                              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Standard Consultation</div>
                            </td>
                            <td style={{ padding: '10px 12px', textAlign: 'center', fontSize: 13, fontWeight: 700 }}>x1</td>
                            <td style={{ padding: '10px 12px', textAlign: 'center', fontSize: 13, color: 'var(--text-muted)' }}>-</td>
                            <td style={{ padding: '10px 12px', textAlign: 'right', fontSize: 13, fontWeight: 800, color: 'var(--text-primary)' }}>₹ 500</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    {/* Total Bar */}
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 12,
                      padding: '12px 16px',
                      background: '#F1F5F9',
                      borderRadius: 8,
                      border: '1px solid #CBD5E1',
                      fontSize: 13,
                      fontWeight: 800
                    }}>
                      <div>
                        <span style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', display: 'block', textTransform: 'uppercase' }}>TOTAL GROSS:</span>
                        <span style={{ color: '#0F172A', fontSize: 15 }}>₹ {grossAmount}</span>
                      </div>
                      <div style={{ color: '#CBD5E1' }}>|</div>
                      <div>
                        <span style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', display: 'block', textTransform: 'uppercase' }}>TOTAL DISCOUNT:</span>
                        <span style={{ color: '#059669', fontSize: 15 }}>₹ {discountAmount}</span>
                      </div>
                      <div style={{ color: '#CBD5E1' }}>|</div>
                      <div>
                        <span style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', display: 'block', textTransform: 'uppercase' }}>NET PAYABLE:</span>
                        <span style={{ color: '#0284C7', fontSize: 16 }}>₹ {netAmount}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Payment History Card */}
                <div className="card">
                  <div className="card-header">
                    <span className="card-title" style={{ fontSize: 15, fontWeight: 800 }}>
                      Payment History
                    </span>
                  </div>
                  <div className="card-body">
                    <div style={{
                      padding: '14px 16px',
                      background: '#F8FAFC',
                      borderRadius: 8,
                      border: '1px solid var(--border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 12
                    }}>
                      <div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Amount Received</div>
                        <div style={{ fontSize: 16, fontWeight: 900, color: '#10B981', marginTop: 2 }}>₹ {paidAmount}</div>
                        <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 4, fontFamily: 'monospace' }}>Txn: CHECKIN_PAYMENT</div>
                      </div>
                      <div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Date &amp; Time</div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: '#334155', marginTop: 2 }}>{dateStr}</div>
                      </div>
                      <div>
                        <span className="badge" style={{ background: '#DCFCE7', color: '#166534', fontWeight: 800, fontSize: 12, padding: '4px 10px' }}>
                          CASH
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: RECEIPT & Payment Collection */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Thermal RECEIPT Card */}
                <div className="card" style={{ border: '2px solid #E2E8F0', background: '#FAFAFA' }}>
                  <div className="card-body" style={{ padding: 20 }}>
                    <div style={{
                      textAlign: 'center',
                      borderBottom: '2px dashed #CBD5E1',
                      paddingBottom: 12,
                      marginBottom: 14
                    }}>
                      <div style={{ fontSize: 16, fontWeight: 900, letterSpacing: '2px', color: '#0F172A' }}>RECEIPT</div>
                      <div style={{ fontSize: 13, fontWeight: 800, color: '#334155', marginTop: 4 }}>
                        {patient.firstName} {patient.lastName} | {cleanMrd(patient.mrdNumber)}
                      </div>
                      <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                        Case: {activeCaseNumber}
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: '#334155' }}>
                        <span>Initial Consultation Fee</span>
                        <span style={{ fontWeight: 800 }}>500</span>
                      </div>
                      <div style={{ height: 1, background: '#E2E8F0', margin: '4px 0' }} />
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                        <span>Net Payable:</span>
                        <span>500</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: '#10B981' }}>
                        <span>Total Paid:</span>
                        <span>500</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: '#64748B' }}>
                        <span>Balance Due:</span>
                        <span>0</span>
                      </div>
                      <div style={{ height: 1, background: '#E2E8F0', margin: '4px 0' }} />
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#64748B' }}>
                        <span>Receipt No:</span>
                        <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{invoiceNumber}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#64748B' }}>
                        <span>Date:</span>
                        <span>{receiptDate}</span>
                      </div>
                    </div>

                    <div style={{ marginTop: 18 }}>
                      <button
                        type="button"
                        onClick={handlePrint}
                        className="btn btn-outline btn-sm"
                        style={{ width: '100%', justifyContent: 'center', fontSize: 13, fontWeight: 700 }}
                      >
                        <Printer size={14} /> Print Receipt
                      </button>
                    </div>
                  </div>
                </div>

                {/* Payment Collection Card */}
                <div className="card">
                  <div className="card-header">
                    <span className="card-title" style={{ fontSize: 15, fontWeight: 800 }}>
                      Payment Collection
                    </span>
                  </div>
                  <div className="card-body">
                    <div style={{
                      padding: '16px',
                      background: '#ECFDF5',
                      border: '1px solid #A7F3D0',
                      borderRadius: 8,
                      marginBottom: 16
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#047857', fontWeight: 800, fontSize: 14 }}>
                        <CheckCircle2 size={18} /> Payment Settled
                      </div>
                      <p style={{ fontSize: 12.5, color: '#065F46', marginTop: 6, lineHeight: 1.5, margin: 0 }}>
                        This consultation has been fully paid. No further collections required.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handlePrint}
                      className="btn btn-outline btn-sm"
                      style={{ width: '100%', justifyContent: 'center', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}
                    >
                      <Printer size={14} /> Print
                    </button>
                  </div>
                </div>
              </div>
            </div>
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

      {/* Upload Document Modal */}
      {showUploadModal && (
        <div className="modal-overlay" onClick={() => setShowUploadModal(false)}>
          <div className="modal modal-md" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title">Upload Diagnostic Report / Document</span>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowUploadModal(false)}>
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
                      onChange={e => setDocUploadForm({ ...docUploadForm, category: e.target.value as any })}
                    >
                      <option value="Lab Report">Lab Report</option>
                      <option value="Radiology">Scan / X-Ray / MRI</option>
                      <option value="Prescription">Prescription File</option>
                      <option value="Consent Form">Consent Form</option>
                      <option value="Other">Other Document</option>
                    </select>
                  </div>

                  <div>
                    <label className="form-label">Report Number</label>
                    <input
                      type="text"
                      className="form-input"
                      value={docUploadForm.reportNumber}
                      onChange={e => setDocUploadForm({ ...docUploadForm, reportNumber: e.target.value })}
                    />
                  </div>
                </div>

                {/* Dropzone Simulation */}
                <div style={{
                  border: '2px dashed var(--primary)', borderRadius: 8,
                  padding: 24, textAlign: 'center', background: 'var(--bg-muted)',
                  cursor: 'pointer'
                }}>
                  <Upload size={32} color="var(--primary)" style={{ margin: '0 auto 8px' }} />
                  <div style={{ fontWeight: 700, fontSize: 13 }}>Drop PDF or scanned report here</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                    Supported formats: PDF, PNG, JPG (Max 10MB)
                  </div>
                  <div style={{ marginTop: 8, fontSize: 12, fontFamily: 'monospace', color: 'var(--primary)' }}>
                    Selected: {docUploadForm.fileName}
                  </div>
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setShowUploadModal(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleAddDocument}>Upload &amp; Link to EHR</button>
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
                UPI ID: <strong>medflow@upi</strong> (MedFlow Healthcare)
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
      {showTaxInvoiceModal && createdInvoiceData && (
        <div className="modal-overlay" onClick={() => setShowTaxInvoiceModal(false)}>
          <div className="modal modal-lg" onClick={e => e.stopPropagation()} style={{ maxWidth: 680, width: '95vw', padding: 0, overflow: 'hidden' }}>
            <div className="modal-header" style={{ borderBottom: '1px solid var(--border)', padding: '14px 20px', background: '#F8FAFC' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Printer size={18} color="var(--primary)" />
                <span className="modal-title" style={{ fontSize: 16, fontWeight: 700 }}>
                  GST Tax Invoice &amp; Settlement Receipt
                </span>
              </div>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowTaxInvoiceModal(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="modal-body" style={{ maxHeight: '78vh', overflowY: 'auto', padding: 24, background: '#FFFFFF' }}>
              <div id="tax-invoice-receipt" style={{ border: '2px solid #E2E8F0', borderRadius: 8, padding: 24, background: '#FFFFFF', color: '#0F172A', fontFamily: 'inherit' }}>
                {/* Clinic Header */}
                <div style={{ textAlign: 'center', borderBottom: '2px solid #036d92', paddingBottom: 14, marginBottom: 16 }}>
                  <div style={{ fontSize: 20, fontWeight: 900, color: '#036d92', letterSpacing: '0.5px' }}>
                    MEDFLOW CLINICAL EXCELLENCE &amp; SURGICAL DAYCARE
                  </div>
                  <div style={{ fontSize: 11, color: '#475569', marginTop: 3 }}>
                    101-104 MedFlow Arcade, Ring Road, Surat, Gujarat - 395002 • Ph: +91 98250 12345
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'center', gap: 16, fontSize: 11, fontWeight: 600, color: '#036d92', marginTop: 4, flexWrap: 'wrap' }}>
                    <span>GSTIN: 24AAACH7409R1ZZ</span>
                    <span>•</span>
                    <span>SAC CODE: 999312</span>
                    <span>•</span>
                    <span>CIN: U85110GJ2024PTC123456</span>
                  </div>
                  <div style={{ marginTop: 8, display: 'inline-block', background: '#F1F5F9', padding: '3px 14px', borderRadius: 12, fontSize: 11, fontWeight: 800, letterSpacing: '1px', textTransform: 'uppercase' }}>
                    ORIGINAL TAX INVOICE / OPD SETTLEMENT RECEIPT
                  </div>
                </div>

                {/* Patient & Invoice Meta Grid */}
                <div className="patient-form-grid-2col" style={{ background: '#F8FAFC', padding: 12, borderRadius: 6, border: '1px solid #E2E8F0', marginBottom: 16, fontSize: 12 }}>
                  <div>
                    <div style={{ color: '#64748B', fontSize: 11 }}>INVOICE NO:</div>
                    <div style={{ fontWeight: 800, color: '#036d92' }}>{createdInvoiceData.invoiceNumber}</div>
                    <div style={{ color: '#64748B', fontSize: 11, marginTop: 6 }}>DATE &amp; TIME:</div>
                    <div style={{ fontWeight: 600 }}>{createdInvoiceData.date}</div>
                    <div style={{ color: '#64748B', fontSize: 11, marginTop: 6 }}>PAYMENT STATUS:</div>
                    <div>
                      <span className={`badge ${createdInvoiceData.status === 'PAID' ? 'badge-success' : createdInvoiceData.status === 'FOC' ? 'badge-info' : 'badge-warning'}`} style={{ fontWeight: 700, fontSize: 10 }}>
                        {createdInvoiceData.status}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div style={{ color: '#64748B', fontSize: 11 }}>PATIENT NAME (MRD):</div>
                    <div style={{ fontWeight: 800 }}>{createdInvoiceData.patientName} ({createdInvoiceData.mrdNumber})</div>
                    <div style={{ color: '#64748B', fontSize: 11, marginTop: 6 }}>MOBILE / CONTACT:</div>
                    <div style={{ fontWeight: 600 }}>{patient?.mobile || 'N/A'}</div>
                    <div style={{ color: '#64748B', fontSize: 11, marginTop: 6 }}>ATTENDING CONSULTANT:</div>
                    <div style={{ fontWeight: 600, color: '#036d92' }}>{createdInvoiceData.doctorName}</div>
                  </div>
                </div>

                {/* Line Items Table */}
                <div style={{ overflowX: 'auto', marginBottom: 16 }}>
                  <table style={{ width: '100%', minWidth: 480, borderCollapse: 'collapse', fontSize: 11.5 }}>
                    <thead>
                      <tr style={{ background: '#036d92', color: '#FFFFFF', textAlign: 'left' }}>
                        <th style={{ padding: '8px 10px', width: '35px' }}>#</th>
                        <th style={{ padding: '8px 10px' }}>PARTICULARS / CLINICAL SERVICE</th>
                        <th style={{ padding: '8px 10px', textAlign: 'center', width: '50px' }}>QTY</th>
                        <th style={{ padding: '8px 10px', textAlign: 'right', width: '70px' }}>RATE</th>
                        <th style={{ padding: '8px 10px', textAlign: 'right', width: '70px' }}>DISC</th>
                        <th style={{ padding: '8px 10px', textAlign: 'right', width: '85px' }}>AMOUNT</th>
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
                <div className="patient-hub-grid-2col" style={{ borderTop: '2px solid #E2E8F0', paddingTop: 14, marginBottom: 16 }}>
                  <div style={{ fontSize: 11, color: '#475569', background: '#F8FAFC', padding: 10, borderRadius: 6, border: '1px solid #E2E8F0' }}>
                    <div style={{ fontWeight: 800, color: '#0F172A', marginBottom: 4 }}>PAYMENT &amp; SETTLEMENT DETAILS</div>
                    <div>Mode: <strong style={{ color: '#036d92' }}>{createdInvoiceData.paymentMode || 'CASH'}</strong></div>
                    {paymentSplits && paymentSplits.length > 0 && !isFoc && (
                      <div style={{ marginTop: 4, display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {paymentSplits.filter(p => p.amount > 0).map((p, idx) => (
                          <div key={idx} style={{ fontSize: 10.5 }}>
                            • Split {idx + 1}: <strong>{p.mode}</strong> — ₹{p.amount} {p.txnId ? `(Txn: ${p.txnId})` : ''}
                          </div>
                        ))}
                      </div>
                    )}
                    {isFoc && (
                      <div style={{ marginTop: 4, color: '#036d92', fontWeight: 700, fontSize: 11 }}>
                        • Waived under 100% Free of Charge (FOC) approval. Reason: {focReason || 'Management Discretion'}
                      </div>
                    )}
                    <div style={{ marginTop: 8, fontSize: 10, color: '#64748B' }}>
                      Health Care Services are exempt from GST under Notification No. 12/2017-Central Tax (Rate), Heading 9993.
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748B' }}>Gross Total:</span>
                      <strong>₹{createdInvoiceData.items.reduce((s, it) => s + (it.unitPrice * it.quantity), 0)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#DC2626' }}>
                      <span>Discount:</span>
                      <strong>-₹{createdInvoiceData.items.reduce((s, it) => s + it.discount, 0)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px dashed #CBD5E1', paddingTop: 4 }}>
                      <span>Net Bill Value:</span>
                      <strong style={{ color: '#036d92' }}>₹{createdInvoiceData.netAmount}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#059669' }}>
                      <span>Advance Collected:</span>
                      <strong>-₹{previouslyPaidAdvance}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', background: '#F1F5F9', padding: '4px 6px', borderRadius: 4, fontWeight: 800 }}>
                      <span>Paid at Checkout:</span>
                      <strong style={{ color: '#036d92' }}>₹{createdInvoiceData.collectedAmount - previouslyPaidAdvance > 0 ? createdInvoiceData.collectedAmount - previouslyPaidAdvance : createdInvoiceData.collectedAmount}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, color: createdInvoiceData.balance > 0 ? '#DC2626' : '#059669' }}>
                      <span>Balance Outstanding:</span>
                      <span>₹{createdInvoiceData.balance}</span>
                    </div>
                  </div>
                </div>

                {/* Signatures */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 16, borderTop: '1px solid #E2E8F0', paddingTop: 20, marginTop: 10 }}>
                  <div style={{ fontSize: 10, color: '#64748B', maxWidth: 320 }}>
                    1. This is a computer generated original tax invoice.
                    <br />2. Fees paid are non-refundable. Valid for 7 days follow-up.
                    <br />3. Medicines &amp; consumables subject to return only with original seal.
                  </div>
                  <div style={{ textAlign: 'center', minWidth: 150 }}>
                    <div style={{ height: 28 }} />
                    <div style={{ borderTop: '1px solid #0F172A', paddingTop: 4, fontSize: 11, fontWeight: 700 }}>
                      Authorized Front-Desk Signatory
                    </div>
                    <div style={{ fontSize: 10, color: '#64748B' }}>MedFlow OPD Counter</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="modal-footer" style={{ borderTop: '1px solid var(--border)', background: '#F8FAFC', padding: '12px 20px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <button className="btn btn-ghost" onClick={() => setShowTaxInvoiceModal(false)}>
                Close
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="btn btn-outline"
                  onClick={() => {
                    addNotification({
                      type: 'info',
                      message: `Digital tax invoice copy dispatched via WhatsApp & SMS to ${patient.mobile}`
                    });
                  }}
                >
                  <Send size={14} /> Send SMS / WhatsApp Copy
                </button>
                <button className="btn btn-primary" onClick={() => window.print()}>
                  <Printer size={15} /> Print Official Tax Invoice
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default PatientHubPage;
