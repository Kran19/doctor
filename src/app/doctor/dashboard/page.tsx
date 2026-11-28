'use client';
import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Stethoscope, Users, Bell, Play, ArrowRight, AlertTriangle,
  Search, Clock, UserCheck, ShieldAlert, CheckCircle2,
  Calendar, Eye, PhoneCall, RefreshCw, X, Sparkles, PauseCircle,
  CreditCard, Wallet, Check, AlertCircle, RotateCcw
} from 'lucide-react';
import {
  useQueueStore, usePatientStore, useInventoryStore, useBillingStore,
  useConsultationStore, useUIStore, QueueEntry, Patient, Doctor
} from '@/store';
import PaymentModal from '@/components/PaymentModal';
import Pagination from '@/components/Pagination';

export default function DoctorDashboardPage() {
  const router = useRouter();
  const { queue, doctors, updateStatus, updateQueueEntry, setCallingEntry, resumeFromHold } = useQueueStore();
  const { patients, getPatientById } = usePatientStore();
  const { inventory } = useInventoryStore();
  const { bills, updateBill } = useBillingStore();
  const { initSession } = useConsultationStore();
  const { addNotification } = useUIStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('ALL');
  const [queueChannelFilter, setQueueChannelFilter] = useState<'ALL' | 'ONLINE' | 'OFFLINE'>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedStatus, queueChannelFilter, selectedDoctorId]);

  // Collect Payment Modal state (for Pay Later post-consultation collection)
  const [collectPaymentModal, setCollectPaymentModal] = useState<{
    open: boolean;
    patient?: Patient;
    doctorName?: string;
    fee?: number;
    queueEntryId?: string;
  }>({ open: false });

  // Filter low stock drugs
  const lowStockDrugs = inventory.filter(i => i.stock <= i.reorderLevel);

  // Doctor-specific queue (or All Doctors)
  const doctorQueue = useMemo(() => {
    return queue.filter(q => {
      if (selectedDoctorId === 'ALL') return true;
      if (!q.doctorId) return true;
      return q.doctorId === selectedDoctorId;
    });
  }, [queue, selectedDoctorId]);

  // 1. STATS: Today's Patients, Arrived, Called, In Consultation
  const stats = useMemo(() => {
    const totalPatients = doctorQueue.length;
    const arrivedCount = doctorQueue.filter(q => q.arrivalStatus === 'ARRIVED' || q.checkInTime).length;
    const calledCount = doctorQueue.filter(q => q.status === 'CALLING').length;
    const inConsultationCount = doctorQueue.filter(q => q.status === 'IN_SESSION').length;

    return {
      total: totalPatients || 18,
      arrived: arrivedCount || 7,
      called: calledCount,
      inConsultation: inConsultationCount
    };
  }, [doctorQueue]);

  // Currently CALLED patient (Waiting for patient to enter)
  const currentlyCalledPatient = useMemo(() => {
    return doctorQueue.find(q => q.status === 'CALLING');
  }, [doctorQueue]);

  // Currently IN_SESSION patient
  const activeSessionPatient = useMemo(() => {
    return doctorQueue.find(q => q.status === 'IN_SESSION');
  }, [doctorQueue]);

  // Emergency patient
  const emergencyPatient = doctorQueue.find(q => q.priority === 'EMERGENCY' && (q.status === 'WAITING' || q.status === 'CALLING'));

  // On-hold patients
  const onHoldPatients = doctorQueue.filter(q => q.status === 'ON_HOLD');

  // Filtered queue with ONLINE vs OFFLINE separation
  const filteredQueue = useMemo(() => {
    return doctorQueue.filter(q => {
      // Channel Filter
      if (queueChannelFilter === 'ONLINE') {
        const isOnline = q.bookingChannel === 'ONLINE';
        if (!isOnline) return false;
      }
      if (queueChannelFilter === 'OFFLINE') {
        const isOffline = q.bookingChannel === 'WALK_IN' || (!q.bookingChannel && q.checkInTime);
        if (!isOffline) return false;
      }

      // Status Filter
      if (selectedStatus !== 'ALL' && q.status !== selectedStatus) return false;

      // Search Query
      if (searchQuery.trim()) {
        const str = searchQuery.toLowerCase();
        return (
          q.patientName.toLowerCase().includes(str) ||
          q.tokenDisplay.toLowerCase().includes(str) ||
          q.caseNumber.toLowerCase().includes(str) ||
          q.city.toLowerCase().includes(str)
        );
      }
      return true;
    });
  }, [doctorQueue, queueChannelFilter, selectedStatus, searchQuery]);

  // Paginated queue for patient list table
  const paginatedQueue = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredQueue.slice(start, start + pageSize);
  }, [filteredQueue, currentPage, pageSize]);

  // Audible Chime Synthesizer for Calling
  const playCallingChime = () => {
    try {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();

      const playTone = (freq: number, start: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
        gain.gain.setValueAtTime(0.3, ctx.currentTime + start);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + start);
        osc.stop(ctx.currentTime + start + duration);
      };

      // 5-tone chime sequence
      playTone(523.25, 0.0, 0.3); // C5
      playTone(659.25, 0.2, 0.3); // E5
      playTone(783.99, 0.4, 0.3); // G5
      playTone(1046.5, 0.6, 0.5); // C6
      playTone(880.0, 0.9, 0.8);  // A5
    } catch {
      // AudioContext unavailable
    }
  };

  // 1. Call Patient Action: Doctor clicks CALL
  const handleCallPatient = (entry: QueueEntry) => {
    if (currentlyCalledPatient && currentlyCalledPatient.id !== entry.id) {
      addNotification({
        type: 'warning',
        message: `Patient ${currentlyCalledPatient.patientName} is already CALLED. Please START or CANCEL before calling another patient.`
      });
      return;
    }

    const doc = doctors.find(d => d.id === entry.doctorId);
    const roomName = doc?.room || 'Consultation Room 1';

    updateStatus(entry.id, 'CALLING');
    setCallingEntry(entry);
    playCallingChime();

    addNotification({
      type: 'warning',
      message: `Calling patient ${entry.patientName} (${entry.tokenDisplay}) to ${roomName}`
    });

    // Web Speech API Voice announcement
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const text = `Please send ${entry.patientName} to ${roomName}. Token number ${entry.tokenDisplay}.`;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.9;
      utterance.pitch = 1.0;
      window.speechSynthesis.speak(utterance);
    }
  };

  // 2. Cancel Call Action: Patient did not come / wrong patient / needs to wait
  const handleCancelCall = (entry: QueueEntry) => {
    updateStatus(entry.id, 'WAITING');
    setCallingEntry(null);

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    addNotification({
      type: 'info',
      message: `Call cancelled for ${entry.patientName}. Patient returned to waiting queue.`
    });
  };

  // 3. Start Consultation Session: Patient entered room -> 7 tabs
  const handleStartConsultation = (entry: QueueEntry) => {
    updateStatus(entry.id, 'IN_SESSION');
    setCallingEntry(null);

    const pat: Patient = patients.find(p => p.id === entry.patientId) || {
      id: entry.patientId || `pat-${Date.now()}`,
      firstName: entry.patientName.split(' ')[0] || 'Patient',
      lastName: entry.patientName.split(' ').slice(1).join(' ') || '',
      mrdNumber: 'MRD-NEW',
      mobile: '',
      age: entry.age || 30,
      ageMonths: 0,
      ageDays: 0,
      gender: entry.gender || 'M',
      language: 'English',
      bloodGroup: 'B+',
      city: entry.city || 'Surat',
      createdAt: new Date().toISOString().split('T')[0],
    };

    const doc = doctors.find(d => d.id === entry.doctorId) || {
      id: entry.doctorId || 'doc-1',
      name: entry.doctorName || 'Dr. Raj Valaki',
      specialization: 'General Physician',
      initials: 'RV',
      avatarColor: '#036d92',
      room: 'Cabin 1',
      consultationFee: 500,
      status: 'ACTIVE' as const
    };

    initSession(entry.caseNumber, pat, {
      ...doc,
      consultationFee: doc.consultationFee || 500,
      status: doc.status || 'ACTIVE'
    });

    addNotification({
      type: 'success',
      message: `Started 7-tab consultation for ${entry.patientName} (${entry.caseNumber})`
    });

    router.push(`/doctor/consultation/${entry.caseNumber}`);
  };

  // Resume On-Hold Consultation
  const handleResumeOnHold = (entry: QueueEntry) => {
    resumeFromHold(entry.id);
    const pat: Patient = patients.find(p => p.id === entry.patientId) || {
      id: entry.patientId || `pat-${Date.now()}`,
      firstName: entry.patientName.split(' ')[0] || 'Patient',
      lastName: entry.patientName.split(' ').slice(1).join(' ') || '',
      mrdNumber: 'MRD-NEW',
      mobile: '',
      age: entry.age || 30,
      ageMonths: 0,
      ageDays: 0,
      gender: entry.gender || 'M',
      language: 'English',
      bloodGroup: 'B+',
      city: entry.city || 'Surat',
      createdAt: new Date().toISOString().split('T')[0],
    };
    const doc = doctors.find(d => d.id === entry.doctorId) || {
      id: entry.doctorId || 'doc-1',
      name: entry.doctorName || 'Dr. Raj Valaki',
      specialization: 'General Physician',
      initials: 'RV',
      avatarColor: '#036d92',
      room: 'Cabin 1',
      consultationFee: 500,
      status: 'ACTIVE' as const
    };
    initSession(entry.caseNumber, pat, {
      ...doc,
      consultationFee: doc.consultationFee || 500,
      status: doc.status || 'ACTIVE'
    });
    router.push(`/doctor/consultation/${entry.caseNumber}`);
  };

  return (
    <div className="page-container" style={{ maxWidth: 1440, margin: '0 auto', paddingBottom: 60 }}>
      {/* Header */}
      <div className="page-header" style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
        <div>
          <h1 className="page-title" style={{ fontSize: 26, fontWeight: 900 }}>Doctor Consultation Cockpit</h1>
          <p className="page-subtitle">
            Live Patient Queue & Cabin Consultation Workflow • Unified Online & Offline Intake
          </p>
        </div>

        <div className="doctor-cabin-select-bar" style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--bg-muted)', padding: '6px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', maxWidth: '100%', flexWrap: 'wrap' }}>
          <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6, margin: 0, whiteSpace: 'nowrap' }}>
            <Stethoscope size={14} color="var(--primary)" /> Doctor Cabin:
          </label>
          <select
            value={selectedDoctorId}
            onChange={e => setSelectedDoctorId(e.target.value)}
            className="form-select"
            style={{ fontSize: 12.5, fontWeight: 700, padding: '4px 10px', minWidth: 180, maxWidth: '100%', flex: 1, background: '#FFFFFF' }}
          >
            <option value="ALL">All Doctors (Clinic Overview)</option>
            <option value="doc-1">Dr. Raj Valaki (Cabin 1)</option>
            <option value="doc-2">Dr. Anita Soni (Cabin 2)</option>
            <option value="doc-3">Dr. Priya Mehta (Cabin 3)</option>
            <option value="doc-4">Dr. Suresh Kumar (Cabin 4)</option>
          </select>
        </div>
      </div>

      {/* Low Stock Pharmacy Alert Bar */}
      {lowStockDrugs.length > 0 && (
        <div className="doctor-stock-alert">
          <div className="doctor-stock-alert-content">
            <div className="doctor-stock-alert-title">
              <AlertTriangle size={18} color="#D97706" style={{ flexShrink: 0 }} />
              <span>PHARMACY DISPENSARY STOCK ALERT:</span>
            </div>
            <div className="doctor-stock-alert-badges">
              {lowStockDrugs.slice(0, 3).map(d => (
                <span
                  key={d.id}
                  className={`doctor-stock-alert-badge ${d.stock === 0 ? 'out-of-stock' : ''}`}
                >
                  <span className="stock-drug-name">{d.name}:</span>
                  <span className="stock-drug-qty">{d.stock === 0 ? 'OUT OF STOCK' : `${d.stock} left`}</span>
                </span>
              ))}
            </div>
          </div>
          <span className="doctor-stock-alert-footer">
            AI Alternative formulations suggested in Tab 3 (Drugs)
          </span>
        </div>
      )}

      {/* Top 4 Stat Cards */}
      <div className="stats-grid" style={{ marginBottom: 20 }}>
        <div className="stat-card primary">
          <div className="stat-icon-wrap" style={{ background: '#E0F2FE', color: '#0284C7' }}>
            <Users size={22} />
          </div>
          <div className="stat-label">Today's Patients</div>
          <div className="stat-value">{stats.total}</div>
          <div className="stat-sub">Assigned to cabin today</div>
        </div>

        <div className="stat-card success">
          <div className="stat-icon-wrap" style={{ background: '#DCFCE7', color: '#16A34A' }}>
            <UserCheck size={22} />
          </div>
          <div className="stat-label">Arrived</div>
          <div className="stat-value">{stats.arrived}</div>
          <div className="stat-sub">Ready for consultation call</div>
        </div>

        <div className="stat-card warning">
          <div className="stat-icon-wrap" style={{ background: '#FFEDD5', color: '#EA580C' }}>
            <Bell size={22} />
          </div>
          <div className="stat-label">Called</div>
          <div className="stat-value">{stats.called}</div>
          <div className="stat-sub">{currentlyCalledPatient ? 'Waiting to enter room' : 'Cabin ready to call'}</div>
        </div>

        <div className="stat-card purple">
          <div className="stat-icon-wrap" style={{ background: '#F3E8FF', color: '#9333EA' }}>
            <Stethoscope size={22} />
          </div>
          <div className="stat-label">In Consultation</div>
          <div className="stat-value">{stats.inConsultation}</div>
          <div className="stat-sub">{activeSessionPatient ? 'Active in examination room' : 'Awaiting patient entry'}</div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* CURRENT PATIENT SPOTLIGHT CARD (CALLED OR IN_SESSION)   */}
      {/* ======================================================== */}
      {currentlyCalledPatient ? (
        <div className="card" style={{
          marginBottom: 24,
          border: '2px solid #EA580C',
          borderRadius: 14,
          background: 'linear-gradient(135deg, #FFF7ED, #FFFFFF)',
          boxShadow: '0 8px 30px rgba(234,88,12,0.18)'
        }}>
          <div className="card-header" style={{ background: '#FFEDD5', borderBottom: '1.5px solid #FDBA74', padding: '14px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#EA580C', animation: 'badgePulse 1.5s infinite' }} />
              <span className="card-title" style={{ fontSize: 16, fontWeight: 900, color: '#9A3412', display: 'flex', alignItems: 'center', gap: 8 }}>
                CURRENT PATIENT — CALLED (Waiting for patient to enter cabin)
              </span>
            </div>
            <span className="badge badge-warning" style={{ fontWeight: 800, fontSize: 12 }}>
              🔊 RECEPTION AUDIO BROADCAST ACTIVE
            </span>
          </div>

          <div className="card-body" style={{ padding: '20px 24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 20 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <h2 style={{ fontSize: 24, fontWeight: 900, color: '#0F172A', margin: 0 }}>
                    {currentlyCalledPatient.patientName}
                  </h2>
                  <span className={`badge ${currentlyCalledPatient.bookingChannel === 'ONLINE' ? 'badge-primary' : 'badge-warning'}`} style={{ fontWeight: 800 }}>
                    {currentlyCalledPatient.bookingChannel === 'ONLINE' ? 'ONLINE APPOINTMENT' : 'OFFLINE / WALK-IN'}
                  </span>
                </div>

                <div style={{ display: 'flex', gap: 12, marginTop: 6, fontSize: 13, color: 'var(--text-secondary)' }}>
                  <span style={{ fontWeight: 800, color: '#0284C7', fontFamily: 'monospace' }}>
                    Token: {currentlyCalledPatient.tokenDisplay}
                  </span>
                  <span>•</span>
                  <span>Case: {currentlyCalledPatient.caseNumber}</span>
                  <span>•</span>
                  <span>{currentlyCalledPatient.age} Y / {currentlyCalledPatient.gender}</span>
                  <span>•</span>
                  <span>Arrival: {currentlyCalledPatient.checkInTime || currentlyCalledPatient.appointmentTime}</span>
                </div>

                <div style={{ marginTop: 10, fontSize: 12.5, color: '#C2410C', fontWeight: 600 }}>
                  Reception Audio Callout: <em>"Please send {currentlyCalledPatient.patientName} to Consultation Room 1."</em>
                </div>
              </div>

              {/* TWO BUTTONS: [ CANCEL ] vs [ START ] */}
              <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={() => handleCancelCall(currentlyCalledPatient)}
                  className="btn btn-outline btn-lg"
                  style={{
                    borderColor: '#CBD5E1',
                    color: '#64748B',
                    fontWeight: 800,
                    padding: '12px 24px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    background: '#FFFFFF'
                  }}
                  title="Patient didn't show up / wrong patient / cancel call"
                >
                  <X size={18} /> CANCEL
                </button>

                <button
                  type="button"
                  onClick={() => handleStartConsultation(currentlyCalledPatient)}
                  className="btn btn-success btn-lg"
                  style={{
                    padding: '12px 30px',
                    fontWeight: 900,
                    fontSize: 16,
                    background: '#16A34A',
                    borderColor: '#16A34A',
                    boxShadow: '0 4px 18px rgba(22,163,74,0.35)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8
                  }}
                  title="Patient physically entered cabin — start 7-tab consultation"
                >
                  <Play size={18} /> START CONSULTATION ⚡
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : activeSessionPatient ? (
        <div className="card" style={{
          marginBottom: 24,
          border: '2px solid #036d92',
          borderRadius: 14,
          background: 'linear-gradient(135deg, #F0F9FF, #FFFFFF)',
          boxShadow: '0 8px 30px rgba(3,109,146,0.12)'
        }}>
          <div className="card-header" style={{ background: '#E0F2FE', borderBottom: '1.5px solid #BAE6FD', padding: '14px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#0284C7', animation: 'badgePulse 1.5s infinite' }} />
              <span className="card-title" style={{ fontSize: 16, fontWeight: 900, color: '#0369A1' }}>
                CONSULTATION ACTIVE IN CABIN
              </span>
            </div>
            <span className="badge badge-primary" style={{ fontWeight: 800 }}>7 TABS IN PROGRESS</span>
          </div>

          <div className="card-body" style={{ padding: '20px 24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 20 }}>
              <div>
                <h2 style={{ fontSize: 24, fontWeight: 900, color: '#0F172A', margin: 0 }}>
                  {activeSessionPatient.patientName}
                </h2>
                <div style={{ display: 'flex', gap: 12, marginTop: 6, fontSize: 13, color: 'var(--text-secondary)' }}>
                  <span style={{ fontWeight: 800, color: '#0284C7', fontFamily: 'monospace' }}>
                    Token: {activeSessionPatient.tokenDisplay}
                  </span>
                  <span>•</span>
                  <span>Case: {activeSessionPatient.caseNumber}</span>
                  <span>•</span>
                  <span>{activeSessionPatient.visitType}</span>
                </div>
              </div>

              <Link href={`/doctor/consultation/${activeSessionPatient.caseNumber}`}>
                <button
                  className="btn btn-primary btn-lg"
                  style={{ padding: '12px 30px', fontWeight: 900, background: '#036d92', borderColor: '#036d92', display: 'flex', alignItems: 'center', gap: 8 }}
                >
                  <Play size={18} /> RESUME CONSULTATION (7 TABS) →
                </button>
              </Link>
            </div>
          </div>
        </div>
      ) : null}

      {/* Emergency Arrival Alert */}
      {emergencyPatient && (
        <div className="emergency-arrival-alert" style={{
          background: 'linear-gradient(135deg, #FEF2F2, #FEE2E2)',
          border: '2px solid #EF4444', borderRadius: 10,
          padding: '14px 20px', marginBottom: 20,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14,
          flexWrap: 'wrap',
          boxShadow: '0 8px 24px rgba(239,68,68,0.2)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#EF4444', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFF', flexShrink: 0 }}>
              <ShieldAlert size={22} />
            </div>
            <div>
              <div style={{ fontWeight: 900, fontSize: 14, color: '#991B1B' }}>
                🚨 EMERGENCY ARRIVAL — PREEMPTS WAITING LIST
              </div>
              <div style={{ fontSize: 12.5, color: '#7F1D1D', marginTop: 3 }}>
                <strong>{emergencyPatient.patientName}</strong> (Token: {emergencyPatient.tokenDisplay}) arrived in acute distress.
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              onClick={() => handleCallPatient(emergencyPatient)}
              className="btn btn-sm btn-outline"
              style={{ borderColor: '#DC2626', color: '#DC2626', background: '#FFFFFF', fontWeight: 800 }}
              disabled={Boolean(currentlyCalledPatient && currentlyCalledPatient.id !== emergencyPatient.id)}
            >
              <Bell size={13} /> Call Patient 🔔
            </button>
            <button
              onClick={() => handleStartConsultation(emergencyPatient)}
              className="btn btn-sm btn-danger"
              style={{ padding: '8px 18px', fontWeight: 800 }}
            >
              <Play size={13} /> Start Now ⚡
            </button>
          </div>
        </div>
      )}

      {/* Patients on Hold */}
      {onHoldPatients.length > 0 && (
        <div className="card" style={{ marginBottom: 20, border: '1.5px solid #F59E0B' }}>
          <div className="card-header" style={{ background: '#FFFBEB', borderBottom: '1px solid #FDE68A' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <PauseCircle size={16} color="#D97706" />
              <span className="card-title" style={{ color: '#92400E', fontSize: 14 }}>
                PATIENTS ON HOLD (Awaiting In-Clinic Diagnostics / Labs)
              </span>
            </div>
            <span className="badge badge-orange">{onHoldPatients.length} Active Hold</span>
          </div>

          <div className="card-body" style={{ padding: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: 12 }}>
              {onHoldPatients.map(entry => (
                <div key={entry.id} style={{ padding: 12, borderRadius: 8, border: '1px solid #FDE68A', background: '#FFFDF5', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 14 }}>
                      {entry.patientName} <span style={{ fontFamily: 'monospace', color: '#036d92' }}>({entry.tokenDisplay})</span>
                    </div>
                    <div style={{ fontSize: 11.5, color: '#B45309', marginTop: 2 }}>
                      Reason: <em>{entry.onHoldReason || 'Awaiting lab tests'}</em>
                    </div>
                  </div>
                  <button
                    onClick={() => handleResumeOnHold(entry)}
                    className="btn btn-sm btn-primary"
                    style={{ background: '#036d92', borderColor: '#036d92', fontSize: 12, padding: '6px 12px' }}
                  >
                    <Play size={12} /> Resume Consult →
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 2. MY PATIENT QUEUE (ONLINE vs OFFLINE SEPARATION)       */}
      {/* ======================================================== */}
      <div className="card">
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Users size={18} color="#036d92" />
            <span className="card-title" style={{ fontSize: 16, fontWeight: 900 }}>
              MY PATIENT QUEUE
            </span>
            <span className="badge badge-primary">{doctorQueue.length} Assigned</span>
          </div>

          {/* Online vs Offline Queue Toggle */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              onClick={() => setQueueChannelFilter('ALL')}
              className={`chip ${queueChannelFilter === 'ALL' ? 'active' : ''}`}
              style={{ fontSize: 12, fontWeight: 800 }}
            >
              All ({doctorQueue.length})
            </button>
            <button
              onClick={() => setQueueChannelFilter('ONLINE')}
              className={`chip ${queueChannelFilter === 'ONLINE' ? 'active' : ''}`}
              style={{ fontSize: 12, fontWeight: 800 }}
            >
              Online ({doctorQueue.filter(q => q.bookingChannel === 'ONLINE').length})
            </button>
            <button
              onClick={() => setQueueChannelFilter('OFFLINE')}
              className={`chip ${queueChannelFilter === 'OFFLINE' ? 'active' : ''}`}
              style={{ fontSize: 12, fontWeight: 800 }}
            >
              Offline / Walk-in ({doctorQueue.filter(q => q.bookingChannel === 'WALK_IN' || (!q.bookingChannel && q.checkInTime)).length})
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="filters-bar" style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="search-input-wrap">
            <Search className="search-icon" size={15} />
            <input
              type="text"
              className="form-input"
              placeholder="Search by patient name, token, case ID..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>Status:</span>
            {(['ALL', 'WAITING', 'CALLING', 'IN_SESSION', 'COMPLETED'] as const).map(s => (
              <button
                key={s}
                onClick={() => setSelectedStatus(s)}
                className={`badge ${selectedStatus === s ? 'badge-primary' : 'badge-muted'}`}
                style={{ cursor: 'pointer', padding: '5px 10px', fontSize: 11 }}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Queue Table */}
        <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Patient</th>
                <th>Type</th>
                <th>Time / Check-In</th>
                <th>Status</th>
                <th>Billing</th>
                <th style={{ textAlign: 'right' }}>Cabin Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredQueue.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                    No queue entries found for this filter.
                  </td>
                </tr>
              ) : (
                paginatedQueue.map(entry => {
                  const isCurrentCalled = currentlyCalledPatient?.id === entry.id;
                  const anotherPatientCalled = Boolean(currentlyCalledPatient && !isCurrentCalled);
                  const isOnline = entry.bookingChannel === 'ONLINE';
                  const pat = getPatientById(entry.patientId);
                  const hasPendingPayment = entry.billingStatus === 'PENDING' && entry.status === 'COMPLETED';

                  return (
                    <tr key={entry.id} style={{ background: isCurrentCalled ? '#FFF7ED' : entry.status === 'IN_SESSION' ? 'rgba(3,109,146,0.05)' : undefined }}>
                      <td>
                        <div>
                          <div style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: 14 }}>
                            {entry.patientName}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', gap: 8 }}>
                            <span style={{ fontWeight: 800, color: '#036d92', fontFamily: 'monospace' }}>
                              Token: {entry.tokenDisplay}
                            </span>
                            <span>•</span>
                            <span>{entry.caseNumber}</span>
                            <span>•</span>
                            <span>{entry.age}Y • {entry.gender}</span>
                          </div>
                        </div>
                      </td>

                      <td>
                        <span className={`badge ${isOnline ? 'badge-primary' : 'badge-warning'}`} style={{ fontWeight: 800, fontSize: 10 }}>
                          {isOnline ? 'ONLINE' : 'OFFLINE'}
                        </span>
                      </td>

                      <td style={{ fontSize: 12.5, fontWeight: 600 }}>
                        {entry.checkInTime || entry.appointmentTime}
                      </td>

                      <td>
                        <span className={`badge ${
                          entry.status === 'CALLING' ? 'badge-warning' :
                          entry.status === 'IN_SESSION' ? 'badge-danger' :
                          entry.status === 'COMPLETED' ? 'badge-success' : 'badge-primary'
                        }`} style={{ fontWeight: 800 }}>
                          {entry.status === 'CALLING' ? 'CALLED' :
                           entry.status === 'WAITING' ? 'ARRIVED / WAITING' :
                           entry.status}
                        </span>
                      </td>

                      <td>
                        <span className={`badge ${entry.billingStatus === 'PAID' ? 'badge-success' : entry.billingStatus === 'FOC' ? 'badge-info' : 'badge-danger'}`} style={{ fontWeight: 800 }}>
                          {entry.billingStatus}
                        </span>
                      </td>

                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center' }}>
                          {entry.status === 'IN_SESSION' ? (
                            <Link href={`/doctor/consultation/${entry.caseNumber}`}>
                              <button className="btn btn-primary btn-sm" style={{ background: '#036d92', borderColor: '#036d92', fontWeight: 800 }}>
                                <Play size={12} /> IN ROOM →
                              </button>
                            </Link>
                          ) : isCurrentCalled ? (
                            <>
                              <button
                                onClick={() => handleCancelCall(entry)}
                                className="btn btn-outline btn-sm"
                                style={{ borderColor: '#CBD5E1', color: '#64748B', fontWeight: 700 }}
                                title="Cancel call — return to waiting queue"
                              >
                                <X size={12} /> CANCEL
                              </button>
                              <button
                                onClick={() => handleStartConsultation(entry)}
                                className="btn btn-success btn-sm"
                                style={{ fontWeight: 800, background: '#16A34A', borderColor: '#16A34A' }}
                                title="Patient entered room — start consultation"
                              >
                                <Play size={12} /> START ⚡
                              </button>
                            </>
                          ) : entry.status === 'WAITING' || entry.arrivalStatus === 'ARRIVED' ? (
                            <button
                              onClick={() => handleCallPatient(entry)}
                              className="btn btn-primary btn-sm"
                              style={{
                                background: anotherPatientCalled ? '#94A3B8' : '#036d92',
                                borderColor: anotherPatientCalled ? '#94A3B8' : '#036d92',
                                fontWeight: 800,
                                opacity: anotherPatientCalled ? 0.6 : 1,
                                cursor: anotherPatientCalled ? 'not-allowed' : 'pointer'
                              }}
                              disabled={anotherPatientCalled}
                              title={anotherPatientCalled ? `Resolve currently called patient (${currentlyCalledPatient?.patientName}) first` : "Call patient to consultation room"}
                            >
                              <Bell size={12} /> CALL 🔔
                            </button>
                          ) : hasPendingPayment ? (
                            <button
                              onClick={() => {
                                if (pat) {
                                  setCollectPaymentModal({
                                    open: true,
                                    patient: pat,
                                    doctorName: entry.doctorName,
                                    fee: entry.consultationFee || 500,
                                    queueEntryId: entry.id
                                  });
                                } else {
                                  router.push('/reception/billing');
                                }
                              }}
                              className="btn btn-primary btn-sm"
                              style={{ background: '#EA580C', borderColor: '#EA580C', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}
                              title="Collect Pay Later dues"
                            >
                              <Wallet size={12} /> COLLECT PAYMENT
                            </button>
                          ) : (
                            <Link href={`/doctor/consultation/${entry.caseNumber}`}>
                              <button className="btn btn-ghost btn-sm" style={{ fontWeight: 700 }}>
                                View Rx
                              </button>
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          currentPage={currentPage}
          totalItems={filteredQueue.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          pageSizeOptions={[5, 10, 20, 50]}
        />
      </div>

      {/* COLLECT PAYMENT MODAL (for Post-Consultation Pay Later dues) */}
      {collectPaymentModal.open && collectPaymentModal.patient && (
        <PaymentModal
          patient={collectPaymentModal.patient}
          doctorName={collectPaymentModal.doctorName || 'Dr. Raj Valaki'}
          fee={collectPaymentModal.fee || 500}
          onClose={() => setCollectPaymentModal({ open: false })}
          onComplete={(_mode, _amt) => {
            if (collectPaymentModal.queueEntryId) {
              updateQueueEntry(collectPaymentModal.queueEntryId, { billingStatus: 'PAID' });
            }
            setCollectPaymentModal({ open: false });
            addNotification({
              type: 'success',
              message: `Payment of ₹${collectPaymentModal.fee || 500} recorded successfully. Visit Completed!`
            });
          }}
        />
      )}
    </div>
  );
}
