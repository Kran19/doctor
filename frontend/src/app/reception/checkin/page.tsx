'use client';

import React, { useState, useEffect, useRef, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  SquareCheckBig, User, Search, Stethoscope, Clock, Calendar,
  CreditCard, Activity, CheckCircle2, AlertCircle, Heart,
  Printer, ArrowRight, ShieldAlert, Sparkles, Tag, X, QrCode,
  Users, UserPlus, RotateCcw, Check, ChevronRight, ChevronDown, FileText, Lock,
  MapPin, Phone
} from 'lucide-react';
import {
  usePatientStore, useQueueStore, useBillingStore, useUIStore, useAdminStore,
  useAppointmentStore, useDoctorStore, PATIENTS,
  type Patient, type Doctor, type VisitType, type BillingStatus, type QueueEntry, type PaymentMode
} from '@/store';
import { checkIn, generateClientId, type Tender } from '@/store/workflow';
import { atomic } from '@/store/persistence';

const PURPOSE_OPTIONS = [
  'CONSULTATION',
  'FOLLOW-UP',
  'PROCEDURE',
  'EMERGENCY',
  'ROUTINE CHECKUP',
  'VACCINATION',
  'REPORT REVIEW',
  'DRESSING',
  'MR Visit'
];

function CheckInContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedPatientId = searchParams.get('patientId');
  const preselectedAppointmentId = searchParams.get('appointmentId');

  const { patients, getPatientById } = usePatientStore();
  const { queue } = useQueueStore();
  const { doctors } = useDoctorStore();
  const { addBill } = useBillingStore();
  const { addNotification } = useUIStore();
  const { settings } = useAdminStore();
  const { appointments } = useAppointmentStore();

  const lockRef = useRef(false);

  // Search input state
  const [searchQuery, setSearchQuery] = useState('');
  const [hasSearched, setHasSearched] = useState(false);

  // Selected Patient State: STRICTLY NULL initially unless explicit patientId in URL query
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(() => {
    if (preselectedPatientId) {
      return getPatientById(preselectedPatientId) || patients.find(p => p.id === preselectedPatientId) || null;
    }
    return null;
  });

  // Only preselect patient if navigated with a specific patientId
  useEffect(() => {
    if (preselectedPatientId) {
      const p = getPatientById(preselectedPatientId) || patients.find(x => x.id === preselectedPatientId);
      if (p) setSelectedPatient(p);
    }
  }, [preselectedPatientId, patients, getPatientById]);

  // Filtered patients for search or full list for all recent patients
  const displayPatients = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) {
      // Show newest/most recent registered patients first
      return [...patients].reverse();
    }
    const cleanDigits = q.replace(/\D/g, '');
    return patients.filter(p => {
      const fullName = `${p.firstName} ${p.lastName}`.toLowerCase();
      const mrd = (p.mrdNumber || '').toLowerCase();
      const mob = (p.mobile || '').replace(/\D/g, '');
      const altMob = (p.alternateMobile || '').replace(/\D/g, '');

      return fullName.includes(q) ||
        mrd.includes(q) ||
        (cleanDigits.length >= 2 && (mob.includes(cleanDigits) || altMob.includes(cleanDigits)));
    });
  }, [patients, searchQuery]);

  // Check-In Form Fields
  const defaultDoctor = doctors.find(d => d.id === 'doc-arvind') || doctors[0];
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>(defaultDoctor?.id || 'doc-arvind');
  const [visitPurpose, setVisitPurpose] = useState('CONSULTATION');
  const [isPurposeDropdownOpen, setIsPurposeDropdownOpen] = useState(false);
  const purposeDropdownRef = useRef<HTMLDivElement>(null);
  const [complaintRemarks, setComplaintRemarks] = useState('');
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string>(preselectedAppointmentId || '');

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (purposeDropdownRef.current && !purposeDropdownRef.current.contains(event.target as Node)) {
        setIsPurposeDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredPurposeOptions = useMemo(() => {
    if (!visitPurpose || !visitPurpose.trim()) return PURPOSE_OPTIONS;
    const q = visitPurpose.trim().toLowerCase();
    const matches = PURPOSE_OPTIONS.filter(opt => opt.toLowerCase().includes(q));
    return matches.length > 0 ? matches : PURPOSE_OPTIONS;
  }, [visitPurpose]);

  // Sorted Doctors to place Dr. Arvind Shah, Dr. Test User, Dr. Sneha Mehta first (matches user screenshot)
  const displayedDoctors = useMemo(() => {
    const preferredIds = ['doc-arvind', 'doc-test', 'doc-sneha'];
    return [...doctors].sort((a, b) => {
      const aIdx = preferredIds.indexOf(a.id);
      const bIdx = preferredIds.indexOf(b.id);
      if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
      if (aIdx !== -1) return -1;
      if (bIdx !== -1) return 1;
      return 0;
    });
  }, [doctors]);

  // Date & Time Selection State
  const [checkInDate, setCheckInDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>(() => {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
  });

  const availableSlots = useMemo(() => {
    try {
      const getSlots = useAppointmentStore.getState().getAvailableSlots;
      if (typeof getSlots === 'function') {
        return getSlots(selectedDoctorId, checkInDate);
      }
    } catch {}
    return [];
  }, [selectedDoctorId, checkInDate]);

  const format12HourTime = (time24: string) => {
    if (!time24) return new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    const [hStr, mStr] = time24.split(':');
    const h = parseInt(hStr, 10);
    const m = parseInt(mStr, 10);
    if (isNaN(h) || isNaN(m)) return time24;
    const period = h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 || 12;
    return `${String(hour12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
  };

  const selectedDoctor = doctors.find(d => d.id === selectedDoctorId) || doctors[0];

  // Billing Options
  const [feeAmount, setFeeAmount] = useState<number>(selectedDoctor?.consultationFee || 500);
  const [billingChoice, setBillingChoice] = useState<'PAY_NOW' | 'PAY_LATER' | 'FOC'>('PAY_NOW');
  const [focReason, setFocReason] = useState('Doctor Courtesy');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('CASH');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentProvider, setPaymentProvider] = useState('');

  // Synchronize selected doctor and fee amount when doctor directory loads or selection changes
  useEffect(() => {
    if (doctors.length > 0 && !doctors.some(d => d.id === selectedDoctorId)) {
      const preferred = doctors.find(d => d.id === 'doc-1') || doctors.find(d => d.id === 'doc-arvind') || doctors[0];
      if (preferred) setSelectedDoctorId(preferred.id);
    }
  }, [doctors, selectedDoctorId]);

  useEffect(() => {
    if (selectedDoctor && selectedDoctor.consultationFee) {
      setFeeAmount(selectedDoctor.consultationFee);
    }
  }, [selectedDoctorId, selectedDoctor]);

  // Doctor waiting count
  const doctorWaitingCount = queue.filter(
    q => q.doctorId === selectedDoctor?.id && (q.status === 'WAITING' || q.status === 'CALLING')
  ).length;

  const todayFormatted = new Date().toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setHasSearched(true);
  };

  const handleGenerateToken = () => {
    if (!selectedPatient) {
      alert('Please select or identify a patient first.');
      return;
    }
    executeCheckIn();
  };

  const executeCheckIn = () => {
    if (!selectedPatient) {
      alert('Please select a patient.');
      return;
    }
    const activeDoctor = selectedDoctor || doctors[0];
    if (!activeDoctor) {
      alert('No active doctor found in the clinic directory. Please add a doctor in Admin → Doctors first.');
      return;
    }
    if (lockRef.current) return;
    lockRef.current = true;

    try {
      const tokenIndex = queue.length + 1;
      const tokenCode = `C${String(tokenIndex).padStart(3, '0')}`;
      const dateFormatted = (checkInDate || new Date().toISOString().slice(0, 10)).replaceAll('-', '');
      const caseNumber = `${tokenCode}-001-${dateFormatted}`;
      const checkInTime = format12HourTime(selectedTimeSlot);

      let finalBilling: BillingStatus = 'PENDING';
      if (billingChoice === 'PAY_NOW' || feeAmount === 0) finalBilling = 'PAID';
      if (billingChoice === 'FOC') finalBilling = 'FOC';

      const tenders: Tender[] = (billingChoice === 'PAY_NOW' && feeAmount > 0) ? [{
        amount: feeAmount,
        mode: paymentMode,
        reference: paymentReference || `REC-${Date.now().toString().slice(-6)}`,
        provider: paymentProvider || (paymentMode === 'UPI' ? 'BHIM-UPI' : paymentMode === 'CARD' ? 'HDFC-POS' : 'Cash Counter')
      }] : [];

      const upperPurpose = (visitPurpose || '').trim().toUpperCase();
      const mappedVisitType: VisitType = 
        upperPurpose.includes('FOLLOW') ? 'Follow-Up' :
        upperPurpose.includes('PROCEDURE') ? 'Procedure' :
        upperPurpose.includes('EMERG') ? 'Emergency' :
        upperPurpose.includes('MR') ? 'MR Visit' : 'Consultation';

      const newEntry: Omit<QueueEntry, 'id'> = {
        caseNumber,
        tokenDisplay: tokenCode,
        patientId: selectedPatient.id,
        patientName: `${selectedPatient.firstName} ${selectedPatient.lastName}`,
        doctorId: activeDoctor.id,
        doctorName: activeDoctor.name,
        visitType: mappedVisitType,
        appointmentTime: checkInTime,
        checkInTime,
        age: selectedPatient.age,
        gender: selectedPatient.gender,
        city: selectedPatient.city || 'Surat',
        billingStatus: finalBilling,
        status: 'WAITING',
        stage: 'NURSING',
        bookingChannel: selectedAppointmentId ? 'ONLINE' : 'WALK_IN',
        arrivalStatus: 'ARRIVED',
        consultationStatus: 'NOT_STARTED',
        overallVisitStatus: 'ACTIVE',
        vitalsRecorded: false,
        complaintsRecorded: Boolean(complaintRemarks?.trim()),
        complaints: complaintRemarks?.trim()
          ? [complaintRemarks.trim()]
          : (visitPurpose && !['CONSULTATION', 'FOLLOW-UP', 'PROCEDURE', 'EMERGENCY', 'ROUTINE CHECKUP'].includes(upperPurpose) ? [visitPurpose.trim()] : []),
        complaintNotes: complaintRemarks?.trim() || (visitPurpose ? `Purpose: ${visitPurpose.trim()}` : undefined),
        isFoc: billingChoice === 'FOC',
        consultationFee: feeAmount
      };

      const freshRequestId = generateClientId();

      atomic(() => {
        checkIn(newEntry, tenders, freshRequestId);
        if (selectedAppointmentId) {
          useAppointmentStore.getState().updateAppointment(selectedAppointmentId, { status: 'ARRIVED' });
        }
      });

      addNotification({
        type: 'success',
        message: `Checked in: ${selectedPatient.firstName} ${selectedPatient.lastName} → Token ${tokenCode} (${activeDoctor.name}). Opening patient file...`
      });

      router.push(`/reception/patients/${selectedPatient.id}?caseId=${encodeURIComponent(caseNumber)}#vitals`);
    } catch (err: any) {
      console.error('CHECKIN_ERROR_DETAILS:', err?.message, err?.stack || err);
      alert(err instanceof Error ? err.message : 'Check-in failed.');
    } finally {
      lockRef.current = false;
    }
  };

  return (
    <div className="checkin-container">
      <style>{`
        .checkin-container {
          max-width: 1360px;
          margin: 0 auto;
          padding: 24px 28px 60px;
          width: 100%;
          box-sizing: border-box;
        }
        .checkin-topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 14px;
          flex-wrap: wrap;
          gap: 10px;
        }
        .checkin-header-wrap {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 14px;
          margin-bottom: 22px;
        }
        .checkin-search-bar {
          display: flex;
          gap: 12px;
          align-items: center;
          width: 100%;
        }
        .checkin-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.25fr) minmax(340px, 1fr);
          gap: 24px;
          align-items: start;
          width: 100%;
        }
        .checkin-patient-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 16px 20px;
          border-bottom: 1px solid var(--border);
          cursor: pointer;
          transition: background 0.15s ease;
          background-color: var(--bg-card);
          gap: 16px;
        }
        .checkin-patient-row:hover {
          background-color: var(--bg-hover) !important;
        }
        .checkin-patient-row:last-child {
          border-bottom: none;
        }
        .checkin-patient-actions {
          flex-shrink: 0;
        }
        .checkin-doctor-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 12px;
        }
        .checkin-datetime-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 14px;
        }
        .checkin-payment-choices {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 10px;
        }

        @media (max-width: 1024px) {
          .checkin-grid,
          .checkin-exact-grid {
            grid-template-columns: 1fr !important;
            gap: 20px !important;
          }
        }

        @media (max-width: 768px) {
          .checkin-container {
            padding: 16px 14px 60px !important;
          }
          .checkin-patient-row {
            flex-direction: column !important;
            align-items: stretch !important;
            gap: 14px !important;
            padding: 14px 16px !important;
          }
          .checkin-patient-actions button {
            width: 100% !important;
            justify-content: center !important;
          }
          .checkin-datetime-grid {
            grid-template-columns: 1fr !important;
            gap: 12px !important;
          }
          .checkin-banner {
            flex-direction: column !important;
            align-items: stretch !important;
            gap: 14px !important;
          }
          .checkin-banner button {
            width: 100% !important;
            justify-content: center !important;
          }
        }

        @media (max-width: 540px) {
          .checkin-search-bar {
            flex-direction: column !important;
            align-items: stretch !important;
            gap: 10px !important;
          }
          .checkin-search-bar button[type="submit"] {
            width: 100% !important;
            height: 46px !important;
          }
          .checkin-doctor-grid {
            grid-template-columns: 1fr !important;
          }
          .checkin-payment-choices {
            grid-template-columns: 1fr !important;
            gap: 8px !important;
          }
        }
      `}</style>

      {/* ======================================================== */}
      {/* 1. TOP BREADCRUMB & STATUS (MedFlow Theme Standard)      */}
      {/* ======================================================== */}
      <div className="checkin-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 700, color: 'var(--primary)', letterSpacing: '0.05em' }}>
          <span style={{ padding: '3px 8px', background: 'var(--primary-light)', borderRadius: 6 }}>RECEPTION</span>
          <span style={{ color: 'var(--text-disabled)' }}>/</span>
          <span style={{ color: 'var(--text-muted)' }}>WALK-IN CHECK-IN</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--success)', fontWeight: 600 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--success)', display: 'inline-block' }} />
          Live OPD Queue Active • {doctorWaitingCount} Waiting for {selectedDoctor?.name || 'Doctor'}
        </div>
      </div>

      {/* ======================================================== */}
      {/* 2. MAIN HEADER                                           */}
      {/* ======================================================== */}
      <div className="checkin-header-wrap">
        <div>
          <h1 style={{ fontSize: 'clamp(22px, 2.5vw, 26px)', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', margin: '0 0 4px 0', fontFamily: 'Outfit, sans-serif' }}>
            Walk-In Management
          </h1>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
            Manage arriving patients, search medical records, and direct counter OPD check-in
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link href="/reception/queue">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ fontWeight: 700, borderRadius: 'var(--radius-sm)', display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Users size={14} /> Live Queue
            </button>
          </Link>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 3. SEARCH BAR (Matches Screenshot UI + Theme Responsive) */}
      {/* ======================================================== */}
      <form onSubmit={handleSearchSubmit} className="checkin-search-bar">
        <div style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'center', minWidth: 220 }}>
          <Search size={18} style={{ position: 'absolute', left: 16, color: 'var(--text-muted)', pointerEvents: 'none' }} />
          <input
            type="text"
            placeholder="Search arriving patient by Name, Mobile Number, or MRD..."
            value={searchQuery}
            onChange={e => {
              setSearchQuery(e.target.value);
              setHasSearched(true);
            }}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                setHasSearched(true);
              }
            }}
            style={{
              width: '100%',
              height: 48,
              paddingLeft: 44,
              paddingRight: searchQuery ? 40 : 18,
              fontSize: 14,
              borderRadius: 'var(--radius-md)',
              border: '1.5px solid var(--border)',
              background: 'var(--bg-card)',
              boxShadow: 'var(--shadow-xs)',
              outline: 'none',
              color: 'var(--text-primary)',
              transition: 'var(--transition)'
            }}
            onFocus={e => {
              e.target.style.borderColor = 'var(--primary)';
              e.target.style.boxShadow = '0 0 0 3px var(--primary-glow)';
            }}
            onBlur={e => {
              e.target.style.borderColor = 'var(--border)';
              e.target.style.boxShadow = 'var(--shadow-xs)';
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setHasSearched(false);
              }}
              style={{
                position: 'absolute',
                right: 12,
                background: 'transparent',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 4
              }}
              title="Clear search"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <button
          type="submit"
          style={{
            height: 48,
            padding: '0 28px',
            background: '#0B132B', // Dark navy/slate from user screenshot
            color: '#FFFFFF',
            fontWeight: 700,
            fontSize: 14,
            borderRadius: 'var(--radius-md)',
            border: 'none',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            transition: 'var(--transition)',
            flexShrink: 0
          }}
          onMouseEnter={e => (e.currentTarget.style.background = '#1E293B')}
          onMouseLeave={e => (e.currentTarget.style.background = '#0B132B')}
        >
          <Search size={16} /> Search
        </button>
      </form>

      {/* ======================================================== */}
      {/* 4. RECENT PATIENTS LIST & SEARCH RESULTS                  */}
      {/* ======================================================== */}
      {!selectedPatient && (
        <div style={{ marginTop: 24, width: '100%' }}>
          {displayPatients.length > 0 ? (
            <div className="card" style={{ borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-sm)', overflow: 'hidden' }}>
              {/* List Header */}
              <div style={{
                padding: '14px 20px',
                background: 'var(--bg-muted)',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Users size={18} style={{ color: 'var(--primary)' }} />
                  <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'Outfit, sans-serif' }}>
                    {searchQuery.trim() ? 'Matching Patients' : 'All Recent Patients'}
                  </span>
                  <span className="badge badge-primary" style={{ fontSize: 11, fontWeight: 700 }}>
                    {displayPatients.length} {displayPatients.length === 1 ? 'Patient' : 'Patients'}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  {searchQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setHasSearched(false);
                      }}
                      className="btn btn-ghost btn-sm"
                      style={{ fontSize: 12, fontWeight: 600, padding: '4px 10px' }}
                    >
                      Clear Filter
                    </button>
                  )}
                </div>
              </div>

              {/* Patient Rows */}
              <div>
                {displayPatients.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => {
                      setSelectedPatient(p);
                      setSearchQuery('');
                      setHasSearched(false);
                    }}
                    className="checkin-patient-row"
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0, flex: 1 }}>
                      <div style={{
                        width: 44,
                        height: 44,
                        borderRadius: '50%',
                        background: p.gender === 'F' ? 'linear-gradient(135deg, #EC4899, #F43F5E)' : 'linear-gradient(135deg, #6366F1, #3B82F6)',
                        color: '#FFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 800,
                        fontSize: 14,
                        flexShrink: 0
                      }}>
                        {p.firstName?.[0] || 'P'}{p.lastName?.[0] || ''}
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 800, fontSize: 15, color: 'var(--text-primary)' }}>
                            {p.firstName} {p.middleName ? `${p.middleName} ` : ''}{p.lastName}
                          </span>
                          <span style={{
                            fontSize: 11,
                            fontWeight: 700,
                            color: 'var(--primary)',
                            background: 'var(--primary-light)',
                            padding: '2px 8px',
                            borderRadius: 'var(--radius-sm)'
                          }}>
                            {p.mrdNumber}
                          </span>
                          {p.category && p.category !== 'Regular' && (
                            <span className="badge badge-warning" style={{ fontSize: 10, fontWeight: 800, padding: '2px 6px' }}>
                              {p.category}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                          <span>{p.age} Yrs • {p.gender === 'M' ? 'Male' : p.gender === 'F' ? 'Female' : 'Other'}</span>
                          <span>•</span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Phone size={12} style={{ color: 'var(--text-disabled)' }} />
                            <strong style={{ color: 'var(--text-primary)' }}>{p.mobile}</strong>
                          </span>
                          {p.city && (
                            <>
                              <span>•</span>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <MapPin size={12} style={{ color: 'var(--text-disabled)' }} />
                                {p.city}
                              </span>
                            </>
                          )}
                          {p.lastVisit && (
                            <>
                              <span>•</span>
                              <span style={{ color: 'var(--text-disabled)' }}>Last: {p.lastVisit}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="checkin-patient-actions">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedPatient(p);
                          setSearchQuery('');
                          setHasSearched(false);
                        }}
                        style={{
                          padding: '8px 18px',
                          background: '#0B132B',
                          color: '#FFF',
                          fontWeight: 700,
                          fontSize: 13,
                          borderRadius: 'var(--radius-sm)',
                          border: 'none',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          transition: 'var(--transition)'
                        }}
                        onMouseEnter={e => (e.currentTarget.style.background = '#1E293B')}
                        onMouseLeave={e => (e.currentTarget.style.background = '#0B132B')}
                      >
                        Select & Check-In <ArrowRight size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div style={{
              padding: '36px 20px',
              background: 'var(--bg-card)',
              borderRadius: 'var(--radius-lg)',
              border: '1.5px dashed var(--border)',
              textAlign: 'center'
            }}>
              <div style={{
                width: 48,
                height: 48,
                borderRadius: '50%',
                background: 'var(--bg-muted)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-muted)',
                marginBottom: 12
              }}>
                <Search size={22} />
              </div>
              <p style={{ margin: '0 0 6px 0', fontSize: 15, color: 'var(--text-primary)', fontWeight: 800 }}>
                No patient found matching "{searchQuery}"
              </p>
              <p style={{ margin: '0 0 18px 0', fontSize: 13, color: 'var(--text-muted)', maxWidth: 440, marginLeft: 'auto', marginRight: 'auto' }}>
                First-time visitor? Register the patient now to generate their digital MRD record and proceed with walk-in check-in.
              </p>
              <Link href="/reception/register?returnTo=/reception/checkin">
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{
                    padding: '10px 24px',
                    fontWeight: 700,
                    fontSize: 13,
                    borderRadius: 'var(--radius-md)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8
                  }}
                >
                  <UserPlus size={16} /> + Register New Patient
                </button>
              </Link>
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* 5. ONCE PATIENT IS SELECTED: USER'S EXACT 2-CARD UI       */}
      {/* ======================================================== */}
      {selectedPatient && (
        <div style={{ marginTop: 24, animation: 'fadeIn 0.25s ease-in-out', width: '100%' }}>
          
          <div className="checkin-exact-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.38fr)', gap: 20, alignItems: 'stretch' }}>
            
            {/* ---------------------------------------------------- */}
            {/* LEFT CARD: Appointment Details                       */}
            {/* ---------------------------------------------------- */}
            <div style={{
              background: '#FFFFFF',
              borderRadius: 14,
              border: '1px solid #E2E8F0',
              boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
              padding: '22px 24px',
              display: 'flex',
              flexDirection: 'column',
              gap: 16
            }}>
              {/* Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ fontSize: 16, fontWeight: 700, color: '#0F172A', margin: 0, fontFamily: 'Outfit, sans-serif' }}>
                  Appointment Details
                </h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: '#2563EB',
                    background: '#EFF6FF',
                    padding: '3px 12px',
                    borderRadius: 20
                  }}>
                    Patient Found
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPatient(null);
                      setSearchQuery('');
                      setHasSearched(false);
                    }}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: '#64748B',
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: 'pointer',
                      textDecoration: 'underline'
                    }}
                  >
                    Change
                  </button>
                </div>
              </div>

              {/* Patient Info Block */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={{
                  width: 44,
                  height: 44,
                  borderRadius: '50%',
                  background: '#F1F5F9',
                  color: '#475569',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 700,
                  fontSize: 14,
                  textTransform: 'lowercase',
                  flexShrink: 0
                }}>
                  {selectedPatient.firstName[0]?.toLowerCase()}{selectedPatient.lastName ? selectedPatient.lastName[0]?.toLowerCase() : ''}
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 16, fontWeight: 800, color: '#0F172A' }}>
                      {selectedPatient.firstName} {selectedPatient.lastName}
                    </span>
                    <span style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: '#64748B',
                      background: '#F1F5F9',
                      padding: '2px 8px',
                      borderRadius: 6
                    }}>
                      {selectedPatient.age}{selectedPatient.gender}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                    MRD: {selectedPatient.mrdNumber}
                  </div>
                </div>
              </div>

              {/* Dual Status Boxes (CASE ID Pending & WALK-IN Select Doctor) */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.35fr', gap: 12 }}>
                {/* Case ID Box */}
                <div style={{
                  background: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  borderRadius: 10,
                  padding: '12px 14px'
                }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: '#64748B', letterSpacing: '0.05em' }}>
                    CASE ID
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#0F172A', marginTop: 2 }}>
                    Pending
                  </div>
                </div>

                {/* Walk-In Box */}
                <div style={{
                  background: '#FFFBEB',
                  border: '1px solid #FEF3C7',
                  borderRadius: 10,
                  padding: '12px 14px'
                }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: '#D97706', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span>👆</span> WALK-IN
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#D97706', marginTop: 2 }}>
                    Select Doctor & Slot →
                  </div>
                </div>
              </div>

              {/* Category & Billing line */}
              <div style={{ fontSize: 12, color: '#64748B', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span>Category:</span>
                <span style={{ background: '#FFFBEB', color: '#D97706', padding: '1px 6px', borderRadius: 4, fontWeight: 600, fontSize: 11 }}>
                  {selectedPatient.category || 'N/A'}
                </span>
                <span>•</span>
                <span>Billing:</span>
                <span style={{ background: '#FFFBEB', color: '#D97706', padding: '1px 6px', borderRadius: 4, fontWeight: 600, fontSize: 11 }}>
                  {billingChoice === 'PAY_NOW' ? `₹${feeAmount}` : billingChoice === 'FOC' ? 'FOC' : 'N/A'}
                </span>
              </div>

              {/* Purpose of Visit & Complaint / Remarks inputs */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div ref={purposeDropdownRef} style={{ position: 'relative' }}>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#475569', marginBottom: 6 }}>
                    Purpose of Visit *
                  </label>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <input
                      type="text"
                      list="visit-purpose-options"
                      value={visitPurpose}
                      onChange={e => {
                        setVisitPurpose(e.target.value);
                        setIsPurposeDropdownOpen(true);
                      }}
                      onFocus={() => setIsPurposeDropdownOpen(true)}
                      onKeyDown={e => {
                        if (e.key === 'Escape') setIsPurposeDropdownOpen(false);
                      }}
                      placeholder="e.g. CONSULTATION, FOLLOW-UP..."
                      style={{
                        width: '100%',
                        height: 42,
                        padding: '0 34px 0 12px',
                        borderRadius: 8,
                        border: isPurposeDropdownOpen ? '1.5px solid #2563EB' : '1px solid #E2E8F0',
                        background: '#FFFFFF',
                        fontSize: 13,
                        fontWeight: 700,
                        color: '#0F172A',
                        outline: 'none'
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setIsPurposeDropdownOpen(prev => !prev)}
                      tabIndex={-1}
                      title="Toggle options"
                      style={{
                        position: 'absolute',
                        right: 8,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'transparent',
                        border: 'none',
                        cursor: 'pointer',
                        padding: '4px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#64748B'
                      }}
                    >
                      <ChevronDown
                        size={16}
                        style={{
                          transform: isPurposeDropdownOpen ? 'rotate(180deg)' : 'none',
                          transition: 'transform 0.15s ease'
                        }}
                      />
                    </button>
                    <datalist id="visit-purpose-options">
                      {PURPOSE_OPTIONS.map(opt => (
                        <option key={opt} value={opt} />
                      ))}
                    </datalist>
                  </div>

                  {isPurposeDropdownOpen && (
                    <div
                      style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        right: 0,
                        marginTop: 4,
                        background: '#FFFFFF',
                        border: '1px solid #CBD5E1',
                        borderRadius: 8,
                        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                        zIndex: 50,
                        maxHeight: 220,
                        overflowY: 'auto'
                      }}
                    >
                      {filteredPurposeOptions.map(opt => {
                        const isSelected = visitPurpose.toUpperCase() === opt.toUpperCase();
                        return (
                          <div
                            key={opt}
                            onClick={() => {
                              setVisitPurpose(opt);
                              setIsPurposeDropdownOpen(false);
                            }}
                            style={{
                              padding: '9px 12px',
                              fontSize: 12,
                              fontWeight: isSelected ? 700 : 500,
                              color: isSelected ? '#2563EB' : '#1E293B',
                              background: isSelected ? '#EFF6FF' : 'transparent',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              transition: 'background 0.1s'
                            }}
                            onMouseEnter={e => {
                              if (!isSelected) (e.currentTarget as HTMLElement).style.background = '#F8FAFC';
                            }}
                            onMouseLeave={e => {
                              if (!isSelected) (e.currentTarget as HTMLElement).style.background = 'transparent';
                            }}
                          >
                            <span>{opt}</span>
                            {isSelected && (
                              <Check size={14} style={{ color: '#2563EB' }} />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#475569', marginBottom: 6 }}>
                    Complaint / Remarks
                  </label>
                  <input
                    type="text"
                    placeholder="Brief details..."
                    value={complaintRemarks}
                    onChange={e => setComplaintRemarks(e.target.value)}
                    style={{
                      width: '100%',
                      height: 42,
                      padding: '0 12px',
                      borderRadius: 8,
                      border: '1px solid #E2E8F0',
                      background: '#FFFFFF',
                      fontSize: 13,
                      color: '#0F172A',
                      outline: 'none'
                    }}
                  />
                </div>
              </div>
            </div>

            {/* ---------------------------------------------------- */}
            {/* RIGHT CARD: Walk-In Clinical Details                 */}
            {/* ---------------------------------------------------- */}
            <div style={{
              background: '#FFFFFF',
              borderRadius: 14,
              border: '1px solid #E2E8F0',
              boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
              padding: '22px 24px',
              display: 'flex',
              flexDirection: 'column',
              gap: 16
            }}>
              {/* Header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Stethoscope size={18} style={{ color: '#475569' }} />
                <h3 style={{ fontSize: 16, fontWeight: 700, color: '#0F172A', margin: 0, fontFamily: 'Outfit, sans-serif' }}>
                  Walk-In Clinical Details
                </h3>
              </div>

              {/* Select Doctor Section */}
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748B', letterSpacing: '0.05em', marginBottom: 10 }}>
                  SELECT DOCTOR *
                </div>

                {/* Horizontal Doctor Cards (matching user screenshot) */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
                  {displayedDoctors.slice(0, 3).map(doc => {
                    const isSelected = selectedDoctorId === doc.id;
                    return (
                      <div
                        key={doc.id}
                        onClick={() => {
                          setSelectedDoctorId(doc.id);
                          setFeeAmount(doc.consultationFee || 500);
                        }}
                        style={{
                          padding: '12px 14px',
                          borderRadius: 10,
                          cursor: 'pointer',
                          border: isSelected ? '1.5px solid #EA580C' : '1px solid #E2E8F0',
                          background: isSelected ? '#FFF7ED' : '#FFFFFF',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <div style={{
                          width: 32,
                          height: 32,
                          borderRadius: '50%',
                          background: isSelected ? '#EA580C' : '#F1F5F9',
                          color: isSelected ? '#FFFFFF' : '#64748B',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 800,
                          fontSize: 12,
                          flexShrink: 0
                        }}>
                          D
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 800, fontSize: 13, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {doc.name}
                          </div>
                          <div style={{ fontSize: 11, color: '#64748B', marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {doc.specialization}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Available Time Slots Section */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#64748B', letterSpacing: '0.05em' }}>
                    AVAILABLE TIME SLOTS *
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 800, color: '#EA580C' }}>
                    {availableSlots.length} SLOTS
                  </span>
                </div>

                <div style={{
                  background: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  borderRadius: 10,
                  padding: '16px',
                  minHeight: 70,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  {availableSlots.length === 0 ? (
                    <span style={{ fontSize: 13, color: '#64748B', fontStyle: 'italic' }}>
                      No slots available for this doctor today.
                    </span>
                  ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, width: '100%' }}>
                      {availableSlots.slice(0, 6).map(slot => (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setSelectedTimeSlot(slot)}
                          style={{
                            padding: '6px 12px',
                            borderRadius: 6,
                            fontSize: 12,
                            fontWeight: 700,
                            border: selectedTimeSlot === slot ? '1.5px solid #EA580C' : '1px solid #CBD5E1',
                            background: selectedTimeSlot === slot ? '#FFF7ED' : '#FFFFFF',
                            color: selectedTimeSlot === slot ? '#EA580C' : '#334155',
                            cursor: 'pointer'
                          }}
                        >
                          {slot}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          const now = new Date();
                          const h = String(now.getHours()).padStart(2, '0');
                          const m = String(now.getMinutes()).padStart(2, '0');
                          setSelectedTimeSlot(`${h}:${m}`);
                        }}
                        style={{
                          padding: '6px 12px',
                          borderRadius: 6,
                          fontSize: 12,
                          fontWeight: 700,
                          border: '1px dashed #0284C7',
                          background: '#F0F9FF',
                          color: '#0284C7',
                          cursor: 'pointer'
                        }}
                      >
                        ⚡ Live ({format12HourTime(selectedTimeSlot)})
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

          </div>

          {/* Bottom Action Button: Proceed to Payment & Check-In */}
          <div style={{ marginTop: 22 }}>
            <button
              type="button"
              onClick={() => setShowPaymentModal(true)}
              style={{
                background: '#EA580C', // Vibrant orange from user screenshot
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: 15,
                padding: '14px 32px',
                borderRadius: 10,
                border: 'none',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                boxShadow: '0 4px 14px rgba(234, 88, 12, 0.3)',
                transition: 'background 0.2s ease'
              }}
              onMouseEnter={e => (e.currentTarget.style.background = '#C2410C')}
              onMouseLeave={e => (e.currentTarget.style.background = '#EA580C')}
            >
              Proceed to Payment & Check-In →
            </button>
          </div>

        </div>
      )}

      {/* ======================================================== */}
      {/* 6. PAYMENT & CHECK-IN CONFIRMATION MODAL                 */}
      {/* ======================================================== */}
      {showPaymentModal && selectedPatient && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15, 23, 42, 0.55)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: 16
        }}>
          <div style={{
            background: '#FFFFFF',
            borderRadius: 16,
            maxWidth: 500,
            width: '100%',
            boxShadow: '0 20px 50px rgba(0,0,0,0.2)',
            overflow: 'hidden',
            animation: 'fadeIn 0.2s ease'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '18px 22px',
              borderBottom: '1px solid #E2E8F0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: '#F8FAFC'
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0F172A', fontFamily: 'Outfit, sans-serif' }}>
                  Confirm Payment & Walk-In Check-In
                </h3>
                <p style={{ margin: '2px 0 0 0', fontSize: 12, color: '#64748B' }}>
                  {selectedPatient.firstName} {selectedPatient.lastName} • {selectedDoctor?.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#94A3B8' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Fee Banner */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 16px',
                background: '#FFF7ED',
                border: '1.5px solid #FFEDD5',
                borderRadius: 10
              }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#EA580C', textTransform: 'uppercase' }}>
                    Consultation Tariff
                  </div>
                  <div style={{ fontSize: 12, color: '#64748B' }}>
                    {visitPurpose || 'Consultation'} • {selectedDoctor?.room || 'OPD Room'}
                  </div>
                </div>
                <div style={{ fontSize: 22, fontWeight: 900, color: '#EA580C', fontFamily: 'Outfit, sans-serif' }}>
                  ₹{feeAmount}.00
                </div>
              </div>

              {/* Settlement Preference */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 8 }}>
                  Settlement Preference *
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                  <div
                    onClick={() => setBillingChoice('PAY_NOW')}
                    style={{
                      padding: '12px 8px',
                      borderRadius: 10,
                      cursor: 'pointer',
                      textAlign: 'center',
                      border: billingChoice === 'PAY_NOW' ? '2px solid #EA580C' : '1px solid #E2E8F0',
                      background: billingChoice === 'PAY_NOW' ? '#FFF7ED' : '#FFFFFF'
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: 13, color: billingChoice === 'PAY_NOW' ? '#EA580C' : '#0F172A' }}>
                      Pay Now
                    </div>
                    <div style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>Counter Cash/UPI</div>
                  </div>

                  <div
                    onClick={() => setBillingChoice('PAY_LATER')}
                    style={{
                      padding: '12px 8px',
                      borderRadius: 10,
                      cursor: 'pointer',
                      textAlign: 'center',
                      border: billingChoice === 'PAY_LATER' ? '2px solid #D97706' : '1px solid #E2E8F0',
                      background: billingChoice === 'PAY_LATER' ? '#FFFBEB' : '#FFFFFF'
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: 13, color: billingChoice === 'PAY_LATER' ? '#D97706' : '#0F172A' }}>
                      Pay Later
                    </div>
                    <div style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>Post-Visit Settle</div>
                  </div>

                  <div
                    onClick={() => setBillingChoice('FOC')}
                    style={{
                      padding: '12px 8px',
                      borderRadius: 10,
                      cursor: 'pointer',
                      textAlign: 'center',
                      border: billingChoice === 'FOC' ? '2px solid #8B5CF6' : '1px solid #E2E8F0',
                      background: billingChoice === 'FOC' ? '#EDE9FE' : '#FFFFFF'
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: 13, color: billingChoice === 'FOC' ? '#8B5CF6' : '#0F172A' }}>
                      FOC
                    </div>
                    <div style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>Doctor Waiver</div>
                  </div>
                </div>
              </div>

              {/* Pay Now Mode Selection */}
              {billingChoice === 'PAY_NOW' && (
                <div style={{ background: '#F8FAFC', padding: 14, borderRadius: 10, border: '1px solid #E2E8F0' }}>
                  <div style={{ marginBottom: 10 }}>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 4 }}>
                      Payment Method
                    </label>
                    <select
                      value={paymentMode}
                      onChange={e => setPaymentMode(e.target.value as PaymentMode)}
                      style={{ width: '100%', height: 38, padding: '0 10px', borderRadius: 8, border: '1px solid #CBD5E1', fontSize: 13, fontWeight: 600 }}
                    >
                      <option value="CASH">CASH (Physical Currency)</option>
                      <option value="UPI">UPI (QR Code / Dynamic Handshake)</option>
                      <option value="CARD">CARD (Credit / Debit Terminal)</option>
                    </select>
                  </div>

                  {paymentMode !== 'CASH' && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <div>
                        <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#64748B', marginBottom: 4 }}>
                          Reference / Txn ID
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. UPI Ref"
                          value={paymentReference}
                          onChange={e => setPaymentReference(e.target.value)}
                          style={{ width: '100%', height: 36, padding: '0 10px', borderRadius: 6, border: '1px solid #CBD5E1', fontSize: 12 }}
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#64748B', marginBottom: 4 }}>
                          Provider
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. GPay / HDFC"
                          value={paymentProvider}
                          onChange={e => setPaymentProvider(e.target.value)}
                          style={{ width: '100%', height: 36, padding: '0 10px', borderRadius: 6, border: '1px solid #CBD5E1', fontSize: 12 }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* FOC Reason */}
              {billingChoice === 'FOC' && (
                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 4 }}>
                    FOC Reason
                  </label>
                  <select
                    value={focReason}
                    onChange={e => setFocReason(e.target.value)}
                    style={{ width: '100%', height: 38, padding: '0 10px', borderRadius: 8, border: '1px solid #CBD5E1', fontSize: 13 }}
                  >
                    <option value="Doctor Courtesy">Doctor Courtesy / Personal Referral</option>
                    <option value="Review within 3 days">Follow-up Review within 3 Days</option>
                    <option value="Hospital Staff Relative">Hospital Staff / Relative</option>
                    <option value="Charity / Indigent Patient">Charity / Indigent Scheme</option>
                  </select>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div style={{
              padding: '16px 22px',
              background: '#F8FAFC',
              borderTop: '1px solid #E2E8F0',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 12
            }}>
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                style={{
                  padding: '9px 18px',
                  background: '#FFFFFF',
                  color: '#475569',
                  border: '1px solid #CBD5E1',
                  borderRadius: 8,
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeCheckIn}
                style={{
                  padding: '10px 22px',
                  background: '#EA580C',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: 8,
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  boxShadow: '0 2px 8px rgba(234, 88, 12, 0.3)'
                }}
              >
                <SquareCheckBig size={16} /> Confirm Check-In & Issue Token →
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default function CheckInPage() {
  return (
    <Suspense fallback={
      <div style={{ padding: 40, textAlign: 'center' }}>
        <div style={{ fontWeight: 700, color: 'var(--primary)' }}>Loading Walk-In Management...</div>
      </div>
    }>
      <CheckInContent />
    </Suspense>
  );
}
