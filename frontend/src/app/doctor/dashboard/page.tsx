'use client';
import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Stethoscope, Users, Bell, Play, ArrowRight,
  Search, Clock, UserCheck, CheckCircle2,
  Calendar, Eye, PhoneCall, RefreshCw, X, Sparkles,
  CreditCard, Wallet, Check, AlertCircle, RotateCcw, FileText,
  GripVertical, ArrowUpToLine, ArrowDownToLine
} from 'lucide-react';
import {
  useQueueStore, usePatientStore, useBillingStore, useClinicalStore, useAppointmentStore,
  useConsultationStore, useUIStore, QueueEntry, Patient, Doctor
} from '@/store';
import PaymentModal from '@/components/PaymentModal';
import Pagination from '@/components/Pagination';

const formatOrdinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

export default function DoctorDashboardPage() {
  const router = useRouter();
  const { queue, doctors, updateStatus, updateQueueEntry, setCallingEntry, reorderQueue, setCustomOrderIds } = useQueueStore();
  const { patients, getPatientById } = usePatientStore();
  const { bills, updateBill } = useBillingStore();
  const { sessions: consultationSessions, initSession } = useConsultationStore();
  const { records: clinicalRecords } = useClinicalStore();
  const { appointments } = useAppointmentStore();
  const { addNotification } = useUIStore();

  const getPriorCompletedVisits = (entry: QueueEntry): number => {
    if (!entry.patientId) return 0;
    const completedCases = new Set<string>();
    queue.forEach(q => {
      if (q.patientId === entry.patientId && q.caseNumber !== entry.caseNumber && (q.status === 'COMPLETED' || q.status === 'BILLING_PENDING')) {
        completedCases.add(q.caseNumber || q.id);
      }
    });
    Object.values(consultationSessions || {}).forEach((s: any) => {
      if (s && s.patientId === entry.patientId && s.isFinalized && s.caseId !== entry.caseNumber) {
        completedCases.add(s.caseId);
      }
    });
    const completedAppts = (appointments || []).filter(
      a => a.patientId === entry.patientId && a.status === 'COMPLETED'
    ).length;
    const completedClinRecs = (clinicalRecords || []).filter(
      r => r.patientId === entry.patientId && r.department !== 'OPD Triage'
    ).length;
    return Math.max(completedCases.size, completedAppts, completedClinRecs);
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('ALL');
  const [queueChannelFilter, setQueueChannelFilter] = useState<'ALL' | 'ONLINE' | 'OFFLINE'>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  // Drag-and-Drop Reorder State
  const [draggedKey, setDraggedKey] = useState<string | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [dragPosition, setDragPosition] = useState<'before' | 'after'>('before');
  const [dragZone, setDragZone] = useState<'top' | 'bottom' | null>(null);

  // Hydrate server-persisted doctor queue order on load
  useEffect(() => {
    let active = true;
    fetch('/api/queue-order', { cache: 'no-store' })
      .then(r => r.json())
      .then(res => {
        if (!active || !res?.success || !Array.isArray(res.order) || res.order.length === 0) return;
        setCustomOrderIds(res.order);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [setCustomOrderIds]);

  const getRowKey = (entry: QueueEntry) => entry.caseNumber || entry.id;

  const clearDragState = () => {
    setDraggedKey(null);
    setDragOverKey(null);
    setDragZone(null);
  };

  const handleRowDrop = (targetKey: string, position: 'before' | 'after') => {
    if (!draggedKey || draggedKey === targetKey) {
      clearDragState();
      return;
    }
    reorderQueue(draggedKey, targetKey, position);
    clearDragState();
  };

  const handleMoveToTop = (entry: QueueEntry) => {
    reorderQueue(getRowKey(entry), null, 'top');
    addNotification({ type: 'info', message: `Moved ${entry.patientName} to top of queue.` });
  };

  const handleMoveToBottom = (entry: QueueEntry) => {
    reorderQueue(getRowKey(entry), null, 'bottom');
    addNotification({ type: 'info', message: `Moved ${entry.patientName} to bottom of queue.` });
  };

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
      total: totalPatients,
      arrived: arrivedCount,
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
    const resolvedCaseNumber = entry.caseNumber || (entry as any).caseId || entry.tokenDisplay || entry.id || `CASE-${Date.now()}`;
    const safePatientName = entry.patientName || 'Patient';

    updateStatus(entry.id, 'IN_SESSION');
    setCallingEntry(null);

    const pat: Patient = patients.find(p => p.id === entry.patientId) || {
      id: entry.patientId || `pat-${Date.now()}`,
      firstName: safePatientName.split(' ')[0] || 'Patient',
      lastName: safePatientName.split(' ').slice(1).join(' ') || '',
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

    initSession(resolvedCaseNumber, pat, {
      ...doc,
      consultationFee: doc.consultationFee || 500,
      status: doc.status || 'ACTIVE'
    });

    addNotification({
      type: 'success',
      message: `Started 7-tab consultation for ${safePatientName} (${resolvedCaseNumber})`
    });

    router.push(`/doctor/consultation/${resolvedCaseNumber}`);
  };

  return (
    <div className="page-container" style={{ maxWidth: 1440, margin: '0 auto', paddingBottom: 60 }}>
      {/* Header */}
      <div className="page-header" style={{ marginBottom: 16 }}>
        <div>
          <h1 className="page-title" style={{ fontSize: 26, fontWeight: 900 }}>Doctor Consultation Cockpit</h1>
          <p className="page-subtitle">
            Live Patient Queue & Cabin Consultation Workflow • Unified Online & Offline Intake
          </p>
        </div>
      </div>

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

        {/* Explicit Top Drop Zone while dragging */}
        {draggedKey && (
          <div
            data-testid="queue-drop-top"
            onDragOver={e => { e.preventDefault(); setDragZone('top'); setDragOverKey(null); }}
            onDragLeave={() => setDragZone(prev => (prev === 'top' ? null : prev))}
            onDrop={e => {
              e.preventDefault();
              if (draggedKey) reorderQueue(draggedKey, null, 'top');
              clearDragState();
            }}
            style={{
              padding: '9px 16px',
              textAlign: 'center',
              fontSize: 12,
              fontWeight: 800,
              color: dragZone === 'top' ? '#FFFFFF' : '#0369A1',
              background: dragZone === 'top' ? '#0284C7' : '#F0F9FF',
              borderBottom: '2px dashed #0284C7',
              transition: 'all 0.15s ease'
            }}
          >
            ↑ Drop here to move patient to TOP of list
          </div>
        )}

        {/* Queue Table */}
        <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 78, textAlign: 'center' }} title="Drag row or use Top/Bottom arrows to reorder">Order</th>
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
                  <td colSpan={7} style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                    No queue entries found for this filter.
                  </td>
                </tr>
              ) : (
                paginatedQueue.map((entry, idx) => {
                  const rowKey = getRowKey(entry);
                  const isDragging = draggedKey === rowKey;
                  const isDropTarget = dragOverKey === rowKey && draggedKey && draggedKey !== rowKey;
                  const isFirst = idx === 0 && currentPage === 1;
                  const isLast = idx === paginatedQueue.length - 1 && (currentPage * pageSize >= filteredQueue.length);
                  const isCurrentCalled = currentlyCalledPatient?.id === entry.id;
                  const anotherPatientCalled = Boolean(currentlyCalledPatient && !isCurrentCalled);
                  const isOnline = entry.bookingChannel === 'ONLINE';
                  const pat = getPatientById(entry.patientId);
                  const hasPendingPayment = entry.billingStatus === 'PENDING' && entry.status === 'COMPLETED';
                  const priorDone = getPriorCompletedVisits(entry);
                  const visitNum = entry.status === 'COMPLETED' ? Math.max(1, priorDone + 1) : priorDone + 1;

                  return (
                    <tr
                      key={entry.id}
                      data-testid={`queue-row-${rowKey}`}
                      draggable
                      onDragStart={e => {
                        setDraggedKey(rowKey);
                        e.dataTransfer.effectAllowed = 'move';
                        try { e.dataTransfer.setData('text/plain', rowKey); } catch {}
                      }}
                      onDragOver={e => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        const rect = e.currentTarget.getBoundingClientRect();
                        const midY = rect.top + rect.height / 2;
                        setDragOverKey(rowKey);
                        setDragPosition(e.clientY < midY ? 'before' : 'after');
                        setDragZone(null);
                      }}
                      onDragLeave={() => {
                        setDragOverKey(prev => (prev === rowKey ? null : prev));
                      }}
                      onDrop={e => {
                        e.preventDefault();
                        const rect = e.currentTarget.getBoundingClientRect();
                        const pos = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                        handleRowDrop(rowKey, pos);
                      }}
                      onDragEnd={clearDragState}
                      style={{
                        background: isDropTarget
                          ? '#F0F9FF'
                          : isCurrentCalled
                            ? '#FFF7ED'
                            : entry.status === 'IN_SESSION'
                              ? 'rgba(3,109,146,0.05)'
                              : undefined,
                        opacity: isDragging ? 0.45 : 1,
                        borderTop: isDropTarget && dragPosition === 'before' ? '3px solid #0284C7' : undefined,
                        borderBottom: isDropTarget && dragPosition === 'after' ? '3px solid #0284C7' : undefined,
                        cursor: isDragging ? 'grabbing' : 'grab',
                        transition: 'background 0.12s ease, opacity 0.12s ease'
                      }}
                    >
                      {/* Drag Handle + Quick Top/Bottom Reorder Controls */}
                      <td style={{ textAlign: 'center', padding: '8px 6px', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <span
                            title="Drag to reorder"
                            style={{ display: 'inline-flex', alignItems: 'center', color: '#94A3B8', cursor: 'grab', padding: '2px' }}
                          >
                            <GripVertical size={16} />
                          </span>
                          <div style={{ display: 'inline-flex', flexDirection: 'column', gap: 2 }}>
                            <button
                              type="button"
                              data-testid={`move-top-${rowKey}`}
                              disabled={isFirst}
                              onClick={e => { e.stopPropagation(); handleMoveToTop(entry); }}
                              title="Move to Top"
                              style={{
                                border: '1px solid #E2E8F0',
                                background: isFirst ? '#F8FAFC' : '#FFFFFF',
                                color: isFirst ? '#CBD5E1' : '#0369A1',
                                borderRadius: 4,
                                padding: '2px 4px',
                                cursor: isFirst ? 'default' : 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                lineHeight: 1
                              }}
                            >
                              <ArrowUpToLine size={11} />
                            </button>
                            <button
                              type="button"
                              data-testid={`move-bottom-${rowKey}`}
                              disabled={isLast}
                              onClick={e => { e.stopPropagation(); handleMoveToBottom(entry); }}
                              title="Move to Bottom"
                              style={{
                                border: '1px solid #E2E8F0',
                                background: isLast ? '#F8FAFC' : '#FFFFFF',
                                color: isLast ? '#CBD5E1' : '#475569',
                                borderRadius: 4,
                                padding: '2px 4px',
                                cursor: isLast ? 'default' : 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                lineHeight: 1
                              }}
                            >
                              <ArrowDownToLine size={11} />
                            </button>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: 14 }}>
                              {entry.patientName}
                            </span>
                            {priorDone > 0 ? (
                              <>
                                <span style={{
                                  fontSize: 10, fontWeight: 800, padding: '2px 7px', borderRadius: 999,
                                  background: '#DCFCE7', color: '#15803D', border: '1px solid #86EFAC'
                                }}>
                                  ✓ {priorDone === 1 ? '1st Visit Done' : `${priorDone} Visits Done`}
                                </span>
                                <span style={{
                                  fontSize: 10, fontWeight: 800, padding: '2px 7px', borderRadius: 999,
                                  background: '#E0F2FE', color: '#0369A1', border: '1px solid #BAE6FD'
                                }}>
                                  {formatOrdinal(visitNum)} Visit
                                </span>
                              </>
                            ) : (
                              <span style={{
                                fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 999,
                                background: '#F1F5F9', color: '#475569'
                              }}>
                                1st Visit
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', gap: 8, marginTop: 2 }}>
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
                        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap' }}>
                          {(() => {
                            const resolvedPid = entry.patientId || pat?.id;
                            if (!resolvedPid) return null;
                            const fileHref = `/doctor/patients/${resolvedPid}${entry.caseNumber ? `?caseId=${encodeURIComponent(entry.caseNumber)}` : ''}`;
                            return (
                              <Link href={fileHref}>
                                <button
                                  type="button"
                                  data-testid={`doctor-view-file-${entry.id}`}
                                  className="btn btn-outline btn-sm"
                                  style={{
                                    borderColor: '#CBD5E1',
                                    color: '#0F172A',
                                    background: '#FFFFFF',
                                    fontWeight: 700,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 5
                                  }}
                                  title="Open full patient file, reports, vitals & history"
                                >
                                  <FileText size={13} color="#036d92" /> View File
                                </button>
                              </Link>
                            );
                          })()}
                          {entry.status === 'IN_SESSION' ? (
                            <Link href={`/doctor/consultation/${entry.caseNumber}`}>
                              <button className="btn btn-primary btn-sm" style={{ background: '#036d92', borderColor: '#036d92', fontWeight: 800 }}>
                                <Play size={12} /> {priorDone > 0 ? `CONTINUE VISIT #${visitNum} →` : 'IN ROOM →'}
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
                                <Play size={12} /> {priorDone > 0 ? `CONTINUE VISIT #${visitNum} ⚡` : 'START ⚡'}
                              </button>
                            </>
                          ) : entry.status === 'COMPLETED' ? (
                            <>
                              <span
                                className="badge badge-success"
                                style={{ fontWeight: 800, padding: '5px 10px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                              >
                                ✓ Completed
                              </span>
                              <Link href={`/doctor/consultation/${entry.caseNumber}`}>
                                <button className="btn btn-ghost btn-sm" style={{ fontWeight: 700 }}>
                                  View Rx
                                </button>
                              </Link>
                            </>
                          ) : entry.status === 'WAITING' ? (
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
                              <Bell size={12} /> {priorDone > 0 ? `CALL (VISIT #${visitNum}) 🔔` : 'CALL 🔔'}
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

        {/* Explicit Bottom Drop Zone while dragging */}
        {draggedKey && (
          <div
            data-testid="queue-drop-bottom"
            onDragOver={e => { e.preventDefault(); setDragZone('bottom'); setDragOverKey(null); }}
            onDragLeave={() => setDragZone(prev => (prev === 'bottom' ? null : prev))}
            onDrop={e => {
              e.preventDefault();
              if (draggedKey) reorderQueue(draggedKey, null, 'bottom');
              clearDragState();
            }}
            style={{
              padding: '9px 16px',
              textAlign: 'center',
              fontSize: 12,
              fontWeight: 800,
              color: dragZone === 'bottom' ? '#FFFFFF' : '#475569',
              background: dragZone === 'bottom' ? '#0284C7' : '#F8FAFC',
              borderTop: '2px dashed #0284C7',
              transition: 'all 0.15s ease'
            }}
          >
            ↓ Drop here to move patient to BOTTOM of list
          </div>
        )}

        <Pagination
          currentPage={currentPage}
          totalItems={filteredQueue.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          pageSizeOptions={[10, 20, 50, 100]}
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
