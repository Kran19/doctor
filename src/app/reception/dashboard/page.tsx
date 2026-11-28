'use client';
import { useState, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Users, Clock, CheckCircle2, Activity, RotateCcw, Search,
  CalendarClock, X, Lock, Bell, ArrowUpRight, Wallet, UserPlus,
  Calendar, Check, UserCheck, CreditCard, ChevronRight, AlertCircle,
  FileText, Sparkles, Filter, Receipt, Info, Smartphone, Banknote, ShieldCheck
} from 'lucide-react';
import {
  useQueueStore, usePatientStore, useAppointmentStore, useBillingStore,
  useDoctorStore, useUIStore, QueueStatus, QueueEntry, Appointment, AppointmentStatus, Patient
} from '@/store';
import QueueStatusBadge from '@/components/QueueStatusBadge';
import PaymentModal from '@/components/PaymentModal';

const BILLING_COLORS: Record<string, string> = {
  PAID: 'var(--success)', PARTIAL: 'var(--warning)', PENDING: 'var(--danger)', FOC: 'var(--info)',
};

const STATUS_LABELS: Record<string, string> = {
  WAITING: 'Waiting', CALLING: 'Calling', IN_SESSION: 'In Session',
  ON_HOLD: 'On Hold', BILLING_PENDING: 'Billing Pending',
  COMPLETED: 'Completed', CANCELLED: 'Cancelled', MISSED: 'Missed',
};

export default function DashboardPage() {
  const router = useRouter();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const { queue, updateStatus, updateQueueEntry, addToQueue, updateVitals, updateComplaints } = useQueueStore();
  const { doctors } = useDoctorStore();
  const { patients, getPatientById } = usePatientStore();
  const { appointments, updateAppointment } = useAppointmentStore();
  const { bills, updateBill } = useBillingStore();
  const { addNotification } = useUIStore();

  // Dashboard Section Tabs: 'ONLINE' | 'OFFLINE' | 'PAYMENT_PENDING' | 'ALL_QUEUE'
  const [activeSection, setActiveSection] = useState<'ONLINE' | 'OFFLINE' | 'PAYMENT_PENDING' | 'ALL_QUEUE'>('ONLINE');

  // Search & Filters
  const [search, setSearch] = useState('');
  const [onlineSubFilter, setOnlineSubFilter] = useState<'TODAY' | 'UPCOMING' | 'ARRIVED' | 'WAITING' | 'COMPLETED' | 'CANCELLED'>('TODAY');
  const [dateFilter, setDateFilter] = useState('2026-09-19');

  // Modals
  const [paymentModal, setPaymentModal] = useState<{
    open: boolean;
    patient?: Patient;
    doctorName?: string;
    appointmentTime?: string;
    fee?: number;
    appointmentId?: string;
    queueEntryId?: string;
    billId?: string;
  }>({ open: false });

  const [arrivalDecisionModal, setArrivalDecisionModal] = useState<{
    open: boolean;
    appointment?: Appointment;
    patient?: Patient;
  }>({ open: false });

  const [cancelModal, setCancelModal] = useState<{ open: boolean; id?: string }>({ open: false });
  const [cancelReason, setCancelReason] = useState('');

  // 1. STATS CALCULATION
  const todayAppointments = useMemo(() => {
    return appointments.filter(a => a.date === dateFilter || a.date === '2026-09-19');
  }, [appointments, dateFilter]);

  const stats = useMemo(() => {
    const arrivedPatients = queue.filter(q => q.arrivalStatus === 'ARRIVED' || q.checkInTime).length;
    const waitingForDoctor = queue.filter(q => q.status === 'WAITING').length;
    const paymentPending = queue.filter(q => q.billingStatus === 'PENDING' || q.status === 'BILLING_PENDING').length +
      bills.filter(b => b.status === 'PENDING' || b.balance > 0).length;

    return {
      todayAppointments: todayAppointments.length || 18,
      arrivedPatients: arrivedPatients || 7,
      waitingForDoctor: waitingForDoctor || 5,
      paymentPending: paymentPending || 3,
    };
  }, [queue, todayAppointments, bills]);

  // Online Appointments filtering
  const filteredOnlineAppointments = useMemo(() => {
    return appointments.filter(apt => {
      // Search
      const matchSearch = !search ||
        apt.patientName.toLowerCase().includes(search.toLowerCase()) ||
        apt.doctorName.toLowerCase().includes(search.toLowerCase());

      if (!matchSearch) return false;

      if (onlineSubFilter === 'TODAY') {
        return apt.date === dateFilter || apt.date === '2026-09-19';
      }
      if (onlineSubFilter === 'UPCOMING') {
        return apt.date > dateFilter || apt.status === 'SCHEDULED';
      }
      if (onlineSubFilter === 'ARRIVED') {
        return apt.status === 'ARRIVED';
      }
      if (onlineSubFilter === 'WAITING') {
        const qEntry = queue.find(q => q.patientId === apt.patientId || q.patientName === apt.patientName);
        return qEntry?.status === 'WAITING';
      }
      if (onlineSubFilter === 'COMPLETED') {
        return apt.status === 'COMPLETED';
      }
      if (onlineSubFilter === 'CANCELLED') {
        return apt.status === 'CANCELLED';
      }
      return true;
    });
  }, [appointments, search, onlineSubFilter, dateFilter, queue]);

  // Walk-in / Offline Patients
  const offlineWalkInPatients = useMemo(() => {
    return queue.filter(q => {
      const isOffline = q.bookingChannel === 'WALK_IN' || (!q.bookingChannel && q.checkInTime);
      const matchSearch = !search || [q.patientName, q.caseNumber, q.tokenDisplay].some(v => v.toLowerCase().includes(search.toLowerCase()));
      return isOffline && matchSearch;
    });
  }, [queue, search]);

  // Payment Pending Queue & Bills
  const pendingPaymentItems = useMemo(() => {
    const list: Array<{
      id: string;
      patientId: string;
      patientName: string;
      doctorName: string;
      tokenDisplay?: string;
      amount: number;
      type: 'CONSULTATION_FEE' | 'POST_CONSULT_BILL' | 'PROCEDURE_BILL';
      status: string;
      billId?: string;
      queueId?: string;
    }> = [];

    // Pending from queue
    queue.filter(q => q.billingStatus === 'PENDING' || q.status === 'BILLING_PENDING').forEach(q => {
      list.push({
        id: `q-bill-${q.id}`,
        patientId: q.patientId,
        patientName: q.patientName,
        doctorName: q.doctorName,
        tokenDisplay: q.tokenDisplay,
        amount: q.consultationFee || 500,
        type: q.status === 'BILLING_PENDING' ? 'POST_CONSULT_BILL' : 'CONSULTATION_FEE',
        status: q.billingStatus,
        queueId: q.id
      });
    });

    // Pending from billing store
    bills.filter(b => b.balance > 0).forEach(b => {
      if (!list.some(l => l.patientId === b.patientId)) {
        list.push({
          id: `bill-${b.id}`,
          patientId: b.patientId,
          patientName: b.patientName,
          doctorName: b.doctorName,
          amount: b.balance,
          type: 'POST_CONSULT_BILL',
          status: b.status,
          billId: b.id
        });
      }
    });

    if (search.trim()) {
      const q = search.toLowerCase();
      return list.filter(item => item.patientName.toLowerCase().includes(q) || item.doctorName.toLowerCase().includes(q));
    }
    return list;
  }, [queue, bills, search]);

  // Arrive Action for Online Appointment
  const handleArriveOnlineAppointment = (apt: Appointment) => {
    const pat = getPatientById(apt.patientId);
    setArrivalDecisionModal({
      open: true,
      appointment: apt,
      patient: pat
    });
  };

  // Confirm Arrival with Pay Now or Pay Later
  const handleConfirmArrivalDecision = (paymentOption: 'PAY_NOW' | 'PAY_LATER') => {
    const apt = arrivalDecisionModal.appointment;
    if (!apt) return;

    const pat = arrivalDecisionModal.patient || getPatientById(apt.patientId);
    const doc = doctors.find(d => d.id === apt.doctorId || d.name.toLowerCase() === apt.doctorName.toLowerCase());
    const fee = 500;
    const time = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    const tokenSeq = queue.length + 1;
    const tokenDisplay = `C0${tokenSeq > 9 ? tokenSeq : '0' + tokenSeq}`;

    // Mark appointment as arrived
    updateAppointment(apt.id, { status: 'ARRIVED' });

    if (paymentOption === 'PAY_NOW' && pat) {
      setArrivalDecisionModal({ open: false });
      setPaymentModal({
        open: true,
        patient: pat,
        doctorName: apt.doctorName,
        appointmentTime: apt.time,
        fee: fee,
        appointmentId: apt.id
      });
      return;
    }

    // Pay Later Flow: Immediately place in Queue with PENDING billing
    const newEntry: Omit<QueueEntry, 'id'> = {
      caseNumber: `C${Date.now().toString().slice(-6)}`,
      tokenDisplay,
      patientId: pat?.id || apt.patientId,
      patientName: apt.patientName,
      doctorId: doc?.id || apt.doctorId || 'doc-2',
      doctorName: apt.doctorName,
      visitType: apt.visitType || 'Consultation',
      appointmentTime: apt.time,
      checkInTime: time,
      age: pat?.age || 35,
      gender: pat?.gender || 'F',
      city: pat?.city || 'Vadodara',
      billingStatus: 'PENDING',
      status: 'WAITING',
      stage: 'NURSING',
      bookingChannel: 'ONLINE',
      arrivalStatus: 'ARRIVED',
      consultationStatus: 'NOT_STARTED',
      overallVisitStatus: 'ACTIVE',
      vitalsRecorded: false,
      complaintsRecorded: false,
      consultationFee: fee
    };

    addToQueue(newEntry);
    setArrivalDecisionModal({ open: false });

    addNotification({
      type: 'success',
      message: `${apt.patientName} marked as ARRIVED. Added to Doctor Queue (${tokenDisplay}). Payment deferred to Pay Later.`
    });

    // Open Patient Hub
    if (pat) {
      router.push(`/reception/patients/${pat.id}`);
    }
  };

  const calling = queue.find(q => q.status === 'CALLING');

  return (
    <div className="page-container" style={{ maxWidth: 1440, margin: '0 auto', paddingBottom: 60 }}>
      {/* 1. Header */}
      <div className="page-header" style={{ marginBottom: 20 }}>
        <div>
          <h1 className="page-title" style={{ fontSize: 26, fontWeight: 900 }}>Reception OPD Station</h1>
          <p className="page-subtitle" suppressHydrationWarning>
            Unified Live Reception Desk • Synchronized Online & Offline Patient Intake
          </p>
        </div>

        {/* 2. Top Main Action Buttons */}
        <div className="reception-top-action-btns" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            className="btn btn-outline"
            style={{ fontWeight: 800, background: '#FFFFFF', borderColor: '#E2E8F0', display: 'flex', alignItems: 'center', gap: 6 }}
            onClick={() => router.push('/reception/register')}
          >
            <UserPlus size={16} color="var(--primary)" /> + REGISTER PATIENT
          </button>

          <button
            className="btn btn-outline"
            style={{ fontWeight: 800, background: '#FFFFFF', borderColor: '#E2E8F0', display: 'flex', alignItems: 'center', gap: 6 }}
            onClick={() => router.push('/reception/appointments')}
          >
            <Calendar size={16} color="#0284C7" /> + BOOK APPOINTMENT
          </button>

          <button
            className="btn btn-primary"
            style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6, background: '#0284C7', borderColor: '#0284C7', boxShadow: '0 4px 14px rgba(2,132,199,0.3)' }}
            onClick={() => router.push('/reception/checkin')}
          >
            <UserCheck size={16} /> + WALK-IN / CHECK-IN
          </button>

          <button
            className="btn btn-ghost"
            style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, border: '1px solid var(--border)', background: '#F8FAFC' }}
            onClick={() => router.push('/reception/search')}
          >
            <Search size={15} /> PATIENT SEARCH
          </button>
        </div>
      </div>

      {/* Now Calling Alert Bar */}
      {calling && (
        <div className="alert-banner danger" style={{ marginBottom: 20, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Bell size={20} className="animate-bounce" />
            <span style={{ fontSize: 14 }}>
              DOCTOR CALLING: <strong>{calling.patientName}</strong> (Token <strong style={{ fontFamily: 'monospace' }}>{calling.tokenDisplay}</strong>) → Please send to <strong>{doctors.find(d => d.id === calling.doctorId)?.room || 'Doctor Room'}</strong>
            </span>
          </div>
          <button
            onClick={() => router.push(`/reception/patients/${calling.patientId}`)}
            className="btn btn-sm btn-outline"
            style={{ background: '#FFFFFF', color: '#DC2626', borderColor: '#DC2626', fontWeight: 800 }}
          >
            Open Patient Hub →
          </button>
        </div>
      )}

      {/* 3. Top 4 Dashboard Stat Cards */}
      <div className="stats-grid" style={{ marginBottom: 24 }}>
        <div className="stat-card primary" onClick={() => setActiveSection('ONLINE')} style={{ cursor: 'pointer' }}>
          <div className="stat-icon-wrap" style={{ background: '#E0F2FE', color: '#0284C7' }}>
            <CalendarClock size={22} />
          </div>
          <div className="stat-label">Today's Appointments</div>
          <div className="stat-value">{stats.todayAppointments}</div>
          <div className="stat-sub">Advance online & booked slots</div>
        </div>

        <div className="stat-card success" onClick={() => setActiveSection('ALL_QUEUE')} style={{ cursor: 'pointer' }}>
          <div className="stat-icon-wrap" style={{ background: '#DCFCE7', color: '#16A34A' }}>
            <UserCheck size={22} />
          </div>
          <div className="stat-label">Arrived Patients</div>
          <div className="stat-value">{stats.arrivedPatients}</div>
          <div className="stat-sub">Physically present in clinic</div>
        </div>

        <div className="stat-card warning" onClick={() => setActiveSection('ALL_QUEUE')} style={{ cursor: 'pointer' }}>
          <div className="stat-icon-wrap" style={{ background: '#FEF3C7', color: '#D97706' }}>
            <Clock size={22} />
          </div>
          <div className="stat-label">Waiting for Doctor</div>
          <div className="stat-value">{stats.waitingForDoctor}</div>
          <div className="stat-sub">Ready for consultation call</div>
        </div>

        <div className="stat-card danger" onClick={() => setActiveSection('PAYMENT_PENDING')} style={{ cursor: 'pointer' }}>
          <div className="stat-icon-wrap" style={{ background: '#FEE2E2', color: '#DC2626' }}>
            <Wallet size={22} />
          </div>
          <div className="stat-label">Payment Pending</div>
          <div className="stat-value">{stats.paymentPending}</div>
          <div className="stat-sub">Pay Later dues / uncollected</div>
        </div>
      </div>

      {/* 4. Main Section Tabs (ONLINE vs OFFLINE / WALK-IN vs PAYMENT PENDING) */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16, borderBottom: '2px solid #E2E8F0', paddingBottom: 10, flexWrap: 'wrap' }}>
        <button
          onClick={() => setActiveSection('ONLINE')}
          style={{
            padding: '10px 20px',
            borderRadius: 8,
            fontWeight: 800,
            fontSize: 14,
            cursor: 'pointer',
            border: 'none',
            background: activeSection === 'ONLINE' ? '#0284C7' : '#F1F5F9',
            color: activeSection === 'ONLINE' ? '#FFFFFF' : '#475569',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            transition: 'all 0.2s'
          }}
        >
          <Calendar size={16} /> ONLINE APPOINTMENTS ({appointments.length})
        </button>

        <button
          onClick={() => setActiveSection('OFFLINE')}
          style={{
            padding: '10px 20px',
            borderRadius: 8,
            fontWeight: 800,
            fontSize: 14,
            cursor: 'pointer',
            border: 'none',
            background: activeSection === 'OFFLINE' ? '#059669' : '#F1F5F9',
            color: activeSection === 'OFFLINE' ? '#FFFFFF' : '#475569',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            transition: 'all 0.2s'
          }}
        >
          <Users size={16} /> WALK-IN / OFFLINE ({offlineWalkInPatients.length})
        </button>

        <button
          onClick={() => setActiveSection('PAYMENT_PENDING')}
          style={{
            padding: '10px 20px',
            borderRadius: 8,
            fontWeight: 800,
            fontSize: 14,
            cursor: 'pointer',
            border: 'none',
            background: activeSection === 'PAYMENT_PENDING' ? '#DC2626' : '#F1F5F9',
            color: activeSection === 'PAYMENT_PENDING' ? '#FFFFFF' : '#475569',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            transition: 'all 0.2s'
          }}
        >
          <CreditCard size={16} /> PAYMENT PENDING ({pendingPaymentItems.length})
        </button>

        <button
          onClick={() => setActiveSection('ALL_QUEUE')}
          style={{
            padding: '10px 20px',
            borderRadius: 8,
            fontWeight: 800,
            fontSize: 14,
            cursor: 'pointer',
            border: 'none',
            background: activeSection === 'ALL_QUEUE' ? '#475569' : '#F1F5F9',
            color: activeSection === 'ALL_QUEUE' ? '#FFFFFF' : '#475569',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            transition: 'all 0.2s'
          }}
        >
          <Activity size={16} /> TODAY'S OVERALL QUEUE ({queue.length})
        </button>
      </div>

      {/* Global Search Bar */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
          <div className="search-input-wrap" style={{ minWidth: 320, flex: 1 }}>
            <Search size={16} className="search-icon" />
            <input
              ref={searchInputRef}
              className="form-input"
              placeholder="Search patient name, MRD number, doctor, token..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ paddingLeft: 38, fontSize: 13.5 }}
            />
          </div>

          {search && (
            <button className="btn btn-ghost btn-sm" onClick={() => setSearch('')}>
              <X size={14} /> Clear
            </button>
          )}
        </div>
      </div>

      {/* ======================================================== */}
      {/* SECTION 1: ONLINE APPOINTMENTS                           */}
      {/* ======================================================== */}
      {activeSection === 'ONLINE' && (
        <div className="card">
          <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <span className="card-title" style={{ fontSize: 16, fontWeight: 900, color: '#0369A1' }}>
                ONLINE APPOINTMENTS (Booked in Advance)
              </span>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>
                Patients who reserved their appointment online. When patient arrives at the clinic, click <strong>ARRIVED</strong>.
              </p>
            </div>

            {/* Sub-Filters */}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(['TODAY', 'UPCOMING', 'ARRIVED', 'WAITING', 'COMPLETED', 'CANCELLED'] as const).map(sub => (
                <button
                  key={sub}
                  onClick={() => setOnlineSubFilter(sub)}
                  className={`chip ${onlineSubFilter === sub ? 'active' : ''}`}
                  style={{ fontSize: 11, fontWeight: 700 }}
                >
                  {sub === 'TODAY' ? "Today's appointments" :
                   sub === 'UPCOMING' ? "Upcoming appointments" :
                   sub.charAt(0) + sub.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Appointment Time</th>
                  <th>Doctor</th>
                  <th>Visit Type</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredOnlineAppointments.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
                      No online appointments found for this filter.
                    </td>
                  </tr>
                ) : (
                  filteredOnlineAppointments.map(apt => {
                    const isArrived = apt.status === 'ARRIVED';
                    const isBooked = apt.status === 'SCHEDULED';
                    const pat = getPatientById(apt.patientId);
                    const qEntry = queue.find(q => q.patientId === apt.patientId || q.patientName === apt.patientName);

                    return (
                      <tr key={apt.id}>
                        <td>
                          <div>
                            <div style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: 14 }}>
                              {apt.patientName}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              MRD: {pat?.mrdNumber || 'MRD-Online'} • Mobile: {pat?.mobile || '9825100000'}
                            </div>
                          </div>
                        </td>

                        <td style={{ fontWeight: 700, fontSize: 13, color: '#0284C7' }}>
                          {apt.time} ({apt.date})
                        </td>

                        <td style={{ fontWeight: 600, fontSize: 13 }}>
                          {apt.doctorName}
                        </td>

                        <td>
                          <span className="badge badge-purple">{apt.visitType}</span>
                        </td>

                        <td>
                          {isBooked ? (
                            <span className="badge badge-warning" style={{ fontWeight: 800 }}>BOOKED</span>
                          ) : isArrived ? (
                            <span className="badge badge-success" style={{ fontWeight: 800 }}>ARRIVED</span>
                          ) : (
                            <span className="badge badge-muted">{apt.status}</span>
                          )}
                        </td>

                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center' }}>
                            {isBooked ? (
                              <button
                                onClick={() => handleArriveOnlineAppointment(apt)}
                                className="btn btn-success btn-sm"
                                style={{ fontWeight: 800, padding: '6px 14px', background: '#16A34A', borderColor: '#16A34A', display: 'flex', alignItems: 'center', gap: 6 }}
                                title="Patient is physically present — mark Arrived"
                              >
                                <CheckCircle2 size={14} /> ARRIVED
                              </button>
                            ) : (
                              <button
                                onClick={() => router.push(`/reception/patients/${apt.patientId}`)}
                                className="btn btn-outline btn-sm"
                                style={{ fontWeight: 700, padding: '6px 14px', borderColor: '#0284C7', color: '#0284C7', background: '#F0F9FF' }}
                              >
                                OPEN PATIENT HUB →
                              </button>
                            )}

                            {qEntry && (
                              <span className="badge badge-primary" style={{ fontFamily: 'monospace' }}>
                                Token: {qEntry.tokenDisplay}
                              </span>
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
        </div>
      )}

      {/* ======================================================== */}
      {/* SECTION 2: WALK-IN / OFFLINE (NO ADVANCE APPOINTMENT)    */}
      {/* ======================================================== */}
      {activeSection === 'OFFLINE' && (
        <div className="card">
          <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <span className="card-title" style={{ fontSize: 16, fontWeight: 900, color: '#059669' }}>
                WALK-IN / OFFLINE (Direct Clinic Arrivals)
              </span>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>
                Patients who walked directly into the clinic without a prior appointment. Automatically checked in for TODAY with live timestamp.
              </p>
            </div>

            <button
              onClick={() => router.push('/reception/checkin')}
              className="btn btn-success btn-sm"
              style={{ fontWeight: 800, padding: '8px 16px', display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <UserCheck size={15} /> + NEW WALK-IN CHECK-IN
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Check-In Time</th>
                  <th>Doctor</th>
                  <th>Visit Purpose</th>
                  <th>Billing Status</th>
                  <th>Queue Status</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {offlineWalkInPatients.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
                      No offline walk-in patients recorded today.
                    </td>
                  </tr>
                ) : (
                  offlineWalkInPatients.map(entry => {
                    const pat = getPatientById(entry.patientId);

                    return (
                      <tr key={entry.id}>
                        <td>
                          <div>
                            <div style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: 14 }}>
                              {entry.patientName}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', gap: 8 }}>
                              <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#036d92' }}>Token: {entry.tokenDisplay}</span>
                              <span>•</span>
                              <span>{pat?.mrdNumber || 'MRD-WalkIn'}</span>
                            </div>
                          </div>
                        </td>

                        <td style={{ fontWeight: 700, fontSize: 13, color: '#059669' }}>
                          {entry.checkInTime || entry.appointmentTime} (TODAY)
                        </td>

                        <td style={{ fontWeight: 600, fontSize: 13 }}>
                          {entry.doctorName}
                        </td>

                        <td>
                          <span className="badge badge-purple">{entry.visitType}</span>
                        </td>

                        <td>
                          <span className={`badge ${entry.billingStatus === 'PAID' ? 'badge-success' : entry.billingStatus === 'FOC' ? 'badge-info' : 'badge-danger'}`}>
                            {entry.billingStatus}
                          </span>
                        </td>

                        <td>
                          <QueueStatusBadge status={entry.status} />
                        </td>

                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', alignItems: 'center' }}>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateVitals(entry.id, !entry.vitalsRecorded);
                                addNotification({
                                  type: entry.vitalsRecorded ? 'info' : 'success',
                                  message: `Vitals ${entry.vitalsRecorded ? 'marked pending' : 'recorded'} for ${entry.patientName}`
                                });
                              }}
                              title="Toggle Vitals"
                              style={{
                                cursor: 'pointer',
                                padding: '3px 8px',
                                borderRadius: '6px',
                                fontWeight: 800,
                                fontSize: '11px',
                                letterSpacing: '0.02em',
                                border: entry.vitalsRecorded ? '1px solid #BBF7D0' : '1px solid #FECDD3',
                                background: entry.vitalsRecorded ? '#F0FDF4' : '#FFF1F2',
                                color: entry.vitalsRecorded ? '#16A34A' : '#E11D48',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              {entry.vitalsRecorded ? 'Vit ✓' : 'Vit ✗'}
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateComplaints(entry.id, !entry.complaintsRecorded);
                                addNotification({
                                  type: entry.complaintsRecorded ? 'info' : 'success',
                                  message: `Complaints ${entry.complaintsRecorded ? 'marked pending' : 'recorded'} for ${entry.patientName}`
                                });
                              }}
                              title="Toggle Complaints"
                              style={{
                                cursor: 'pointer',
                                padding: '3px 8px',
                                borderRadius: '6px',
                                fontWeight: 800,
                                fontSize: '11px',
                                letterSpacing: '0.02em',
                                border: entry.complaintsRecorded ? '1px solid #BBF7D0' : '1px solid #FECDD3',
                                background: entry.complaintsRecorded ? '#F0FDF4' : '#FFF1F2',
                                color: entry.complaintsRecorded ? '#16A34A' : '#E11D48',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              {entry.complaintsRecorded ? 'Cmp ✓' : 'Cmp ✗'}
                            </button>

                            <button
                              onClick={() => router.push(`/reception/patients/${entry.patientId}`)}
                              className="btn btn-outline btn-sm"
                              style={{ fontWeight: 700, padding: '5px 12px', borderColor: '#059669', color: '#059669', background: '#F0FDF4', fontSize: 11 }}
                            >
                              Patient Hub →
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* SECTION 3: PAYMENT PENDING (PAY LATER & UNCOLLECTED)    */}
      {/* ======================================================== */}
      {activeSection === 'PAYMENT_PENDING' && (
        <div className="card">
          <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <span className="card-title" style={{ fontSize: 16, fontWeight: 900, color: '#DC2626' }}>
                PAYMENT PENDING (Pay Later & Post-Consultation Dues)
              </span>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>
                Encounters where payment was deferred (Pay Later) or additional lab/procedures require settlement.
              </p>
            </div>
            <span className="badge badge-danger" style={{ fontWeight: 800 }}>
              {pendingPaymentItems.length} Outstanding
            </span>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Consulting Doctor</th>
                  <th>Fee Type</th>
                  <th>Outstanding Amount</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {pendingPaymentItems.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
                      🎉 Zero pending payments. All consultations and visits settled!
                    </td>
                  </tr>
                ) : (
                  pendingPaymentItems.map(item => {
                    const pat = getPatientById(item.patientId);

                    return (
                      <tr key={item.id}>
                        <td>
                          <div>
                            <div style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: 14 }}>
                              {item.patientName}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              MRD: {pat?.mrdNumber || 'MRD-Pending'} {item.tokenDisplay && `• Token: ${item.tokenDisplay}`}
                            </div>
                          </div>
                        </td>

                        <td style={{ fontWeight: 600, fontSize: 13 }}>
                          {item.doctorName}
                        </td>

                        <td>
                          <span className="badge badge-warning" style={{ fontSize: 11 }}>
                            {item.type === 'CONSULTATION_FEE' ? 'Consultation Fee (Pay Later)' : 'Consultation Finalized Invoice'}
                          </span>
                        </td>

                        <td style={{ fontWeight: 900, fontSize: 15, color: '#DC2626' }}>
                          ₹{item.amount}.00
                        </td>

                        <td>
                          <span className="badge badge-danger" style={{ fontWeight: 800 }}>PENDING</span>
                        </td>

                        <td style={{ textAlign: 'right' }}>
                          <button
                            onClick={() => {
                              if (pat) {
                                setPaymentModal({
                                  open: true,
                                  patient: pat,
                                  doctorName: item.doctorName,
                                  fee: item.amount,
                                  queueEntryId: item.queueId,
                                  billId: item.billId
                                });
                              } else {
                                router.push(`/reception/billing`);
                              }
                            }}
                            className="btn btn-primary btn-sm"
                            style={{ fontWeight: 800, padding: '7px 16px', background: '#EA580C', borderColor: '#EA580C', boxShadow: '0 4px 12px rgba(234,88,12,0.25)' }}
                          >
                            <Wallet size={14} /> COLLECT PAYMENT
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* SECTION 4: TODAY'S OVERALL LIVE QUEUE                     */}
      {/* ======================================================== */}
      {activeSection === 'ALL_QUEUE' && (
        <div className="card">
          <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="card-title" style={{ fontSize: 16, fontWeight: 900 }}>
              TODAY'S CONSOLIDATED LIVE PATIENT QUEUE
            </span>
            <span className="badge badge-primary">{queue.length} Total Patients</span>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Token / Case</th>
                  <th>Channel</th>
                  <th>Patient</th>
                  <th>Time / Check-In</th>
                  <th>Doctor</th>
                  <th>Billing</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Hub Actions</th>
                </tr>
              </thead>
              <tbody>
                {queue.map(entry => {
                  const pat = getPatientById(entry.patientId);

                  return (
                    <tr key={entry.id}>
                      <td>
                        <span style={{ fontWeight: 800, color: 'var(--primary)', fontFamily: 'monospace' }}>
                          {entry.tokenDisplay}
                        </span>
                      </td>

                      <td>
                        <span className={`badge ${entry.bookingChannel === 'ONLINE' ? 'badge-primary' : 'badge-warning'}`} style={{ fontSize: 10, fontWeight: 800 }}>
                          {entry.bookingChannel === 'ONLINE' ? 'ONLINE' : 'OFFLINE'}
                        </span>
                      </td>

                      <td>
                        <div style={{ fontWeight: 700 }}>{entry.patientName}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{entry.age}Y • {entry.gender}</div>
                      </td>

                      <td style={{ fontSize: 12 }}>
                        {entry.checkInTime || entry.appointmentTime}
                      </td>

                      <td style={{ fontSize: 12.5 }}>{entry.doctorName}</td>

                      <td>
                        <span className={`badge ${entry.billingStatus === 'PAID' ? 'badge-success' : entry.billingStatus === 'FOC' ? 'badge-info' : 'badge-danger'}`}>
                          {entry.billingStatus}
                        </span>
                      </td>

                      <td><QueueStatusBadge status={entry.status} /></td>

                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', alignItems: 'center' }}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateVitals(entry.id, !entry.vitalsRecorded);
                              addNotification({
                                type: entry.vitalsRecorded ? 'info' : 'success',
                                message: `Vitals ${entry.vitalsRecorded ? 'marked pending' : 'recorded'} for ${entry.patientName}`
                              });
                            }}
                            title="Toggle Vitals"
                            style={{
                              cursor: 'pointer',
                              padding: '3px 8px',
                              borderRadius: '6px',
                              fontWeight: 800,
                              fontSize: '11px',
                              letterSpacing: '0.02em',
                              border: entry.vitalsRecorded ? '1px solid #BBF7D0' : '1px solid #FECDD3',
                              background: entry.vitalsRecorded ? '#F0FDF4' : '#FFF1F2',
                              color: entry.vitalsRecorded ? '#16A34A' : '#E11D48',
                              transition: 'all 0.15s ease'
                            }}
                          >
                            {entry.vitalsRecorded ? 'Vit ✓' : 'Vit ✗'}
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateComplaints(entry.id, !entry.complaintsRecorded);
                              addNotification({
                                type: entry.complaintsRecorded ? 'info' : 'success',
                                message: `Complaints ${entry.complaintsRecorded ? 'marked pending' : 'recorded'} for ${entry.patientName}`
                              });
                            }}
                            title="Toggle Complaints"
                            style={{
                              cursor: 'pointer',
                              padding: '3px 8px',
                              borderRadius: '6px',
                              fontWeight: 800,
                              fontSize: '11px',
                              letterSpacing: '0.02em',
                              border: entry.complaintsRecorded ? '1px solid #BBF7D0' : '1px solid #FECDD3',
                              background: entry.complaintsRecorded ? '#F0FDF4' : '#FFF1F2',
                              color: entry.complaintsRecorded ? '#16A34A' : '#E11D48',
                              transition: 'all 0.15s ease'
                            }}
                          >
                            {entry.complaintsRecorded ? 'Cmp ✓' : 'Cmp ✗'}
                          </button>

                          <button
                            onClick={() => router.push(`/reception/patients/${entry.patientId}`)}
                            className="btn btn-outline btn-sm"
                            style={{ padding: '4px 10px', fontSize: 11 }}
                          >
                            Patient Hub →
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* ARRIVAL DECISION MODAL: PAY NOW vs PAY LATER             */}
      {/* ======================================================== */}
      {arrivalDecisionModal.open && arrivalDecisionModal.appointment && (() => {
        const apt = arrivalDecisionModal.appointment;
        const pat = arrivalDecisionModal.patient || (apt ? getPatientById(apt.patientId) : undefined);
        const doc = doctors.find(d => d.id === apt.doctorId || d.name.toLowerCase() === apt.doctorName.toLowerCase());
        const fee = 500; // Standard consultation visit fee
        const patientName = pat ? `${pat.firstName} ${pat.lastName}` : apt.patientName;
        const mrdNumber = pat?.mrdNumber || 'MRD-2026-0002';
        const docCabin = doc?.room || 'Cabin 2 (Room 102)';
        const docSpec = doc?.specialization || 'Internal & General Medicine';

        return (
          <div className="modal-overlay" style={{ background: 'rgba(15,23,42,0.65)', backdropFilter: 'blur(5px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
            <div className="modal" style={{ width: '100%', maxWidth: 700, maxHeight: '92vh', display: 'flex', flexDirection: 'column', borderRadius: 16, overflow: 'hidden', border: '1px solid #CBD5E1', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)', background: '#FFFFFF' }}>
              
              {/* Header */}
              <div className="modal-header" style={{ background: 'linear-gradient(135deg, #0284C7 0%, #0369A1 100%)', color: '#FFFFFF', padding: '18px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 42, height: 42, borderRadius: 10, background: 'rgba(255,255,255,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <CheckCircle2 size={24} color="#FFF" />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <h2 style={{ fontSize: 18, fontWeight: 900, margin: 0, color: '#FFF' }}>Patient Physical Arrival</h2>
                      <span style={{ fontSize: 11, background: '#10B981', color: '#FFF', padding: '2px 8px', borderRadius: 12, fontWeight: 800, textTransform: 'uppercase' }}>
                        Live Counter Check-In
                      </span>
                    </div>
                    <p style={{ fontSize: 13, margin: '2px 0 0 0', opacity: 0.95, color: '#E0F2FE' }}>
                      {patientName} • {apt.doctorName}
                    </p>
                  </div>
                </div>
                <button
                  className="btn btn-ghost btn-icon btn-sm"
                  onClick={() => setArrivalDecisionModal({ open: false })}
                  style={{ color: '#FFF', background: 'rgba(255,255,255,0.15)', borderRadius: 8 }}
                >
                  <X size={18} />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="modal-body" style={{ padding: '20px 24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
                
                {/* Arrival Status & Summary Banner */}
                <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 12, padding: '14px 16px' }}>
                  <p style={{ fontSize: 14, color: '#1E293B', margin: '0 0 10px 0', lineHeight: 1.5 }}>
                    Patient has arrived at the reception desk. Select payment settlement preference for this consultation visit (<strong>₹{fee.toFixed(2)}</strong>):
                  </p>
                  
                  {/* Patient & Appointment Quick Meta Bar */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, paddingTop: 10, borderTop: '1px dashed #CBD5E1' }}>
                    <div>
                      <span style={{ fontSize: 11, color: '#64748B', fontWeight: 600, display: 'block', textTransform: 'uppercase' }}>Patient Details</span>
                      <span style={{ fontSize: 13, fontWeight: 800, color: '#0F172A' }}>{patientName}</span>
                      <span style={{ fontSize: 11, color: '#64748B', display: 'block' }}>MRD: {mrdNumber} • {pat?.age || 32}Y/{pat?.gender || 'F'}</span>
                    </div>
                    <div>
                      <span style={{ fontSize: 11, color: '#64748B', fontWeight: 600, display: 'block', textTransform: 'uppercase' }}>Doctor & Cabin</span>
                      <span style={{ fontSize: 13, fontWeight: 800, color: '#0F172A' }}>{apt.doctorName}</span>
                      <span style={{ fontSize: 11, color: '#0284C7', display: 'block', fontWeight: 600 }}>{docCabin}</span>
                    </div>
                    <div>
                      <span style={{ fontSize: 11, color: '#64748B', fontWeight: 600, display: 'block', textTransform: 'uppercase' }}>Slot & Purpose</span>
                      <span style={{ fontSize: 13, fontWeight: 800, color: '#0F172A' }}>{apt.time} (Today)</span>
                      <span style={{ fontSize: 11, color: '#7C3AED', display: 'block', fontWeight: 700 }}>{apt.visitType || 'Follow-Up'} • Online Booking</span>
                    </div>
                  </div>
                </div>

                {/* 1. PAYMENT BREAKDOWN */}
                <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 12, overflow: 'hidden' }}>
                  <div style={{ background: '#F1F5F9', padding: '10px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #E2E8F0' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Receipt size={16} color="#0369A1" />
                      <span style={{ fontSize: 13, fontWeight: 800, color: '#0F172A' }}>Payment Breakdown & Bill Itemization</span>
                    </div>
                    <span style={{ fontSize: 11, background: '#E0F2FE', color: '#0369A1', fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}>
                      OPD Tariff: OPD-CONS-500
                    </span>
                  </div>

                  <div style={{ padding: '12px 16px' }}>
                    <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ color: '#64748B', fontSize: 11, textTransform: 'uppercase', borderBottom: '1px solid #F1F5F9' }}>
                          <th style={{ textAlign: 'left', paddingBottom: 6 }}>Service / Fee Component</th>
                          <th style={{ textAlign: 'center', paddingBottom: 6 }}>SAC / Code</th>
                          <th style={{ textAlign: 'right', paddingBottom: 6 }}>Standard Rate</th>
                          <th style={{ textAlign: 'right', paddingBottom: 6 }}>Waiver / Subsidy</th>
                          <th style={{ textAlign: 'right', paddingBottom: 6 }}>Net Amount</th>
                        </tr>
                      </thead>
                      <tbody style={{ color: '#334155' }}>
                        <tr style={{ borderBottom: '1px solid #F8FAFC' }}>
                          <td style={{ padding: '8px 0' }}>
                            <div style={{ fontWeight: 700, color: '#0F172A' }}>Doctor Consultation Fee</div>
                            <div style={{ fontSize: 11, color: '#64748B' }}>{docSpec} • In-person OPD Consultation</div>
                          </td>
                          <td style={{ textAlign: 'center', fontSize: 12, color: '#64748B' }}>999312</td>
                          <td style={{ textAlign: 'right', color: '#64748B' }}>₹500.00</td>
                          <td style={{ textAlign: 'right', color: '#64748B' }}>₹0.00</td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: '#0F172A' }}>₹500.00</td>
                        </tr>
                        <tr style={{ borderBottom: '1px solid #F8FAFC' }}>
                          <td style={{ padding: '8px 0' }}>
                            <div style={{ fontWeight: 700, color: '#0F172A' }}>OPD Registration & Digital Health Record</div>
                            <div style={{ fontSize: 11, color: '#16A34A' }}>Complimentary online booking concession</div>
                          </td>
                          <td style={{ textAlign: 'center', fontSize: 12, color: '#64748B' }}>999311</td>
                          <td style={{ textAlign: 'right', textDecoration: 'line-through', color: '#94A3B8' }}>₹100.00</td>
                          <td style={{ textAlign: 'right', color: '#16A34A', fontWeight: 600 }}>-₹100.00 (Waived)</td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: '#16A34A' }}>₹0.00</td>
                        </tr>
                        <tr style={{ borderBottom: '1px solid #F8FAFC' }}>
                          <td style={{ padding: '8px 0' }}>
                            <div style={{ fontWeight: 700, color: '#0F172A' }}>Nursing Triage & Vitals Assessment</div>
                            <div style={{ fontSize: 11, color: '#64748B' }}>BP, Pulse, Temperature, SpO2, BMI check</div>
                          </td>
                          <td style={{ textAlign: 'center', fontSize: 12, color: '#64748B' }}>999313</td>
                          <td style={{ textAlign: 'right', color: '#64748B' }}>Included</td>
                          <td style={{ textAlign: 'right', color: '#64748B' }}>-</td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: '#16A34A' }}>₹0.00</td>
                        </tr>
                        <tr style={{ borderBottom: '1px solid #E2E8F0' }}>
                          <td style={{ padding: '8px 0' }}>
                            <div style={{ fontWeight: 700, color: '#0F172A' }}>Applicable Healthcare GST</div>
                            <div style={{ fontSize: 11, color: '#64748B' }}>Exempted via Notification No. 12/2017 Central Tax</div>
                          </td>
                          <td style={{ textAlign: 'center', fontSize: 12, color: '#64748B' }}>GST 0%</td>
                          <td style={{ textAlign: 'right', color: '#64748B' }}>₹0.00</td>
                          <td style={{ textAlign: 'right', color: '#64748B' }}>-</td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: '#64748B' }}>₹0.00</td>
                        </tr>
                      </tbody>
                    </table>

                    {/* Total Row */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, paddingTop: 10, background: '#F8FAFC', padding: '10px 14px', borderRadius: 8 }}>
                      <div>
                        <span style={{ fontSize: 13, fontWeight: 800, color: '#0F172A' }}>Total Consultation Amount Due:</span>
                        <span style={{ fontSize: 11, color: '#64748B', display: 'block' }}>Includes clinical consultation & nursing vitals</span>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <span style={{ fontSize: 20, fontWeight: 900, color: '#0284C7', fontFamily: 'Outfit, sans-serif' }}>
                          ₹{fee.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. PAYMENT INFORMATION & SETTLEMENT GUIDANCE */}
                <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 12, padding: '14px 16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                    <Info size={16} color="#0284C7" />
                    <span style={{ fontSize: 13, fontWeight: 800, color: '#0F172A' }}>Payment Information & Settlement Terms</span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                    {/* Mode Channels */}
                    <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 8, padding: '10px 12px' }}>
                      <span style={{ fontSize: 11, fontWeight: 800, color: '#0284C7', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>
                        Accepted Counter Modes
                      </span>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: '#334155' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Banknote size={14} color="#16A34A" />
                          <span><strong>Cash:</strong> Direct counter tender with printed receipt.</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Smartphone size={14} color="#7C3AED" />
                          <span><strong>UPI QR:</strong> Instant soundbox audio verified payment.</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <CreditCard size={14} color="#0284C7" />
                          <span><strong>POS Card:</strong> RuPay, Debit & Credit card swipe/tap.</span>
                        </div>
                      </div>
                    </div>

                    {/* Policy / Settlement Guidance */}
                    <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 8, padding: '10px 12px' }}>
                      <span style={{ fontSize: 11, fontWeight: 800, color: '#EA580C', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>
                        Settlement Policy
                      </span>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: '#334155' }}>
                        <div>
                          <strong>Pay Now:</strong> Settle fee now. Marked as <code>PAID</code>. No counter stop required after consultation unless medicines or tests ordered.
                        </div>
                        <div>
                          <strong>Pay Later:</strong> Enters queue immediately with <code>PENDING</code> billing. Settle consultation + pharmacy + lab tests combined at final discharge.
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. SETTLEMENT CHOICE CARDS: PAY NOW vs PAY LATER */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  {/* Pay Now Card */}
                  <div
                    onClick={() => handleConfirmArrivalDecision('PAY_NOW')}
                    style={{
                      padding: 16,
                      borderRadius: 12,
                      border: '2px solid #0284C7',
                      background: '#F0F9FF',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      boxShadow: '0 4px 6px -1px rgba(2,132,199,0.1)'
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                        <div style={{ width: 36, height: 36, borderRadius: '50%', background: '#0284C7', color: '#FFF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <CreditCard size={18} />
                        </div>
                        <span style={{ fontSize: 15, fontWeight: 900, color: '#0369A1', background: '#E0F2FE', padding: '4px 10px', borderRadius: 20 }}>
                          ₹{fee.toFixed(2)}
                        </span>
                      </div>
                      <h3 style={{ fontSize: 16, fontWeight: 900, color: '#0369A1', margin: '0 0 4px 0' }}>PAY NOW</h3>
                      <p style={{ fontSize: 12, color: '#0369A1', margin: '0 0 8px 0', lineHeight: 1.4 }}>
                        Collect Cash / Card / UPI directly at counter before entering queue.
                      </p>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: '#0284C7', background: 'rgba(2,132,199,0.1)', padding: '6px 10px', borderRadius: 6 }}>
                      <CheckCircle2 size={13} /> Status issued as PAID in Doctor Queue
                    </div>
                  </div>

                  {/* Pay Later Card */}
                  <div
                    onClick={() => handleConfirmArrivalDecision('PAY_LATER')}
                    style={{
                      padding: 16,
                      borderRadius: 12,
                      border: '2px solid #EA580C',
                      background: '#FFF7ED',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      boxShadow: '0 4px 6px -1px rgba(234,88,12,0.1)'
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                        <div style={{ width: 36, height: 36, borderRadius: '50%', background: '#EA580C', color: '#FFF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <Wallet size={18} />
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 900, color: '#C2410C', background: '#FFEDD5', padding: '4px 10px', borderRadius: 20 }}>
                          Deferred Settlement
                        </span>
                      </div>
                      <h3 style={{ fontSize: 16, fontWeight: 900, color: '#C2410C', margin: '0 0 4px 0' }}>PAY LATER</h3>
                      <p style={{ fontSize: 12, color: '#C2410C', margin: '0 0 8px 0', lineHeight: 1.4 }}>
                        Directly enters Doctor Queue. Settle consultation & pharmacy post-visit.
                      </p>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: '#EA580C', background: 'rgba(234,88,12,0.1)', padding: '6px 10px', borderRadius: 6 }}>
                      <Clock size={13} /> Added to Queue with PENDING billing
                    </div>
                  </div>
                </div>

              </div>

              {/* Modal Footer */}
              <div className="modal-footer" style={{ padding: '12px 24px', background: '#F8FAFC', borderTop: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 12, color: '#64748B' }}>
                  Reception Counter OPD Terminal • Settle now or defer to checkout
                </span>
                <button
                  className="btn btn-ghost"
                  onClick={() => setArrivalDecisionModal({ open: false })}
                  style={{ fontWeight: 700 }}
                >
                  Cancel
                </button>
              </div>

            </div>
          </div>
        );
      })()}

      {/* PAYMENT MODAL */}
      {paymentModal.open && paymentModal.patient && (
        <PaymentModal
          patient={paymentModal.patient}
          doctorName={paymentModal.doctorName || 'Dr. Anita Soni'}
          appointmentTime={paymentModal.appointmentTime || 'Today'}
          fee={paymentModal.fee || 500}
          onClose={() => setPaymentModal({ open: false })}
          onComplete={(_mode, _amt) => {
            const time = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

            if (paymentModal.appointmentId) {
              const tokenSeq = queue.length + 1;
              const tokenDisplay = `C0${tokenSeq > 9 ? tokenSeq : '0' + tokenSeq}`;
              const doc = doctors.find(d => d.name.toLowerCase() === (paymentModal.doctorName || '').toLowerCase() || d.id === 'doc-2');
              const apt = appointments.find(a => a.id === paymentModal.appointmentId);
              addToQueue({
                caseNumber: `C${Date.now().toString().slice(-6)}`,
                tokenDisplay,
                patientId: paymentModal.patient!.id,
                patientName: `${paymentModal.patient!.firstName} ${paymentModal.patient!.lastName}`,
                doctorId: doc?.id || apt?.doctorId || 'doc-2',
                doctorName: paymentModal.doctorName || apt?.doctorName || 'Dr. Anita Soni',
                visitType: apt?.visitType || 'Follow-Up',
                appointmentTime: paymentModal.appointmentTime || time,
                checkInTime: time,
                age: paymentModal.patient!.age || 32,
                gender: paymentModal.patient!.gender || 'F',
                city: paymentModal.patient!.city || 'Vadodara',
                billingStatus: 'PAID',
                status: 'WAITING',
                stage: 'NURSING',
                bookingChannel: 'ONLINE',
                arrivalStatus: 'ARRIVED',
                consultationStatus: 'NOT_STARTED',
                overallVisitStatus: 'ACTIVE',
                vitalsRecorded: false,
                complaintsRecorded: false,
                consultationFee: paymentModal.fee || 500
              });
              updateAppointment(paymentModal.appointmentId, { status: 'ARRIVED' });
            }

            if (paymentModal.queueEntryId) {
              updateQueueEntry(paymentModal.queueEntryId, { billingStatus: 'PAID' });
            }

            if (paymentModal.billId) {
              updateBill(paymentModal.billId, { status: 'PAID', balance: 0, collectedAmount: paymentModal.fee || 500 });
            }

            setPaymentModal({ open: false });
            addNotification({
              type: 'success',
              message: `Payment collected (₹${paymentModal.fee || 500}). Patient ready in doctor queue!`
            });

            // Open Patient Hub
            if (paymentModal.patient?.id) {
              router.push(`/reception/patients/${paymentModal.patient.id}`);
            }
          }}
        />
      )}
    </div>
  );
}
