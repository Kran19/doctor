'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { printElementA4 } from '@/lib/printUtils';
import {
  CalendarPlus, Calendar, Clock, User, Stethoscope,
  CheckCircle2, Search, ArrowRight, Printer, X, Tag,
  AlertCircle, ChevronRight, ChevronLeft, Phone, MessageSquare,
  Users, UserPlus, MapPin, Check, Info, Scan
} from 'lucide-react';
import {
  usePatientStore, useAppointmentStore, useQueueStore, useUIStore, useDoctorLeaveStore, useDoctorStore,
  Patient, Doctor, Appointment, VisitType, SLOTS
} from '@/store';
import Pagination from '@/components/Pagination';

function AppointmentsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedPatientId = searchParams.get('patientId');

  const { patients, getPatientById } = usePatientStore();
  const { doctors: queueDoctors } = useQueueStore();
  const { doctors: allDoctors } = useDoctorStore();
  const doctorsList = allDoctors.length > 0 ? allDoctors : queueDoctors;

  const { appointments, addAppointment, cancelAppointment, getAvailableSlots } = useAppointmentStore();
  const { leaves } = useDoctorLeaveStore();
  const { addNotification } = useUIStore();

  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsMounted(true);
  }, []);

  const [activeTab, setActiveTab] = useState<'book' | 'upcoming'>('book');

  // Selected Patient State: If preselected in URL, start with that patient; otherwise null
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(() => {
    if (preselectedPatientId) {
      return getPatientById(preselectedPatientId) || patients.find(p => p.id === preselectedPatientId) || null;
    }
    return null;
  });

  const [patientSearch, setPatientSearch] = useState('');

  // Priority sorted doctors matching user screenshot (Dr. Arvind Shah, Dr. Test User, Dr. Sneha Mehta)
  const displayedDoctors = useMemo(() => {
    const preferredIds = ['doc-arvind', 'doc-test', 'doc-sneha'];
    return [...doctorsList].sort((a, b) => {
      const aIdx = preferredIds.indexOf(a.id);
      const bIdx = preferredIds.indexOf(b.id);
      if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
      if (aIdx !== -1) return -1;
      if (bIdx !== -1) return 1;
      return 0;
    });
  }, [doctorsList]);

  const defaultDoctor = displayedDoctors[0] || doctorsList[0];
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>(defaultDoctor?.id || 'doc-arvind');
  const selectedDoctor = doctorsList.find(d => d.id === selectedDoctorId) || displayedDoctors[0] || doctorsList[0];

  // Calendar State (Defaults to today's date)
  const todayObj = new Date();
  const [calendarYear, setCalendarYear] = useState(todayObj.getFullYear());
  const [calendarMonth, setCalendarMonth] = useState(todayObj.getMonth());
  const [selectedDate, setSelectedDate] = useState<string>(() => todayObj.toISOString().slice(0, 10));
  const [selectedSlot, setSelectedSlot] = useState<string>('10:00');
  const [visitPurpose, setVisitPurpose] = useState('');
  const [remarks, setRemarks] = useState('');

  // Booking Confirmation Modal
  const [bookedAppointment, setBookedAppointment] = useState<Appointment | null>(null);

  // Cancellation State
  const [cancellingApt, setCancellingApt] = useState<Appointment | null>(null);
  const [cancelReason, setCancelReason] = useState('Patient Requested');

  // Date filter for Upcoming list
  const [filterDate, setFilterDate] = useState<string>('ALL');

  useEffect(() => {
    if (preselectedPatientId) {
      const p = getPatientById(preselectedPatientId) || patients.find(x => x.id === preselectedPatientId);
      if (p) setSelectedPatient(p);
    }
  }, [preselectedPatientId, patients, getPatientById]);

  // Filtered patients for search or full list of all patients
  const filteredPatients = useMemo(() => {
    const q = patientSearch.toLowerCase().trim();
    if (!q) return [...patients];
    const cleanDigits = q.replace(/\D/g, '');
    return patients.filter(p => {
      const fullName = `${p.firstName} ${p.middleName ? p.middleName + ' ' : ''}${p.lastName}`.toLowerCase();
      const mrd = (p.mrdNumber || '').toLowerCase();
      const mob = (p.mobile || '').replace(/\D/g, '');
      const altMob = (p.alternateMobile || '').replace(/\D/g, '');
      const city = (p.city || '').toLowerCase();

      return fullName.includes(q) ||
        mrd.includes(q) ||
        city.includes(q) ||
        (cleanDigits.length >= 2 && (mob.includes(cleanDigits) || altMob.includes(cleanDigits)));
    });
  }, [patients, patientSearch]);

  // Check if doctor is on approved leave on selected date
  const doctorLeaveOnDate = useMemo(() => {
    return leaves.find(
      l => l.doctorId === selectedDoctorId &&
           l.status === 'APPROVED' &&
           selectedDate >= l.startDate &&
           selectedDate <= l.endDate
    );
  }, [leaves, selectedDoctorId, selectedDate]);

  // Time formatting helpers
  const format12Hour = (time24: string) => {
    if (!time24) return '';
    const [hStr, mStr] = time24.split(':');
    const h = parseInt(hStr, 10);
    const m = parseInt(mStr, 10);
    if (isNaN(h)) return time24;
    const period = h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 || 12;
    return `${String(hour12).padStart(2, '0')}:${String(m || 0).padStart(2, '0')} ${period}`;
  };

  const formatDisplayDate = (dateStr: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  // Pastel styles for patient avatars matching screenshot
  const getAvatarPastel = (index: number) => {
    const list = [
      { bg: '#D1FAE5', color: '#059669' }, // Mint (KS)
      { bg: '#FEF3C7', color: '#D97706' }, // Soft yellow (HH)
      { bg: '#FFEDD5', color: '#EA580C' }, // Soft orange (RR)
      { bg: '#CCFBF1', color: '#0D9488' }, // Teal (AD)
      { bg: '#FEF3C7', color: '#B45309' }, // Amber (VS)
      { bg: '#E0E7FF', color: '#4F46E5' }, // Indigo (AR)
      { bg: '#D1FAE5', color: '#047857' }, // Emerald (AP)
      { bg: '#FCE7F3', color: '#DB2777' }, // Pink
    ];
    return list[index % list.length];
  };

  const getInitials = (p: Patient) => {
    const f = p.firstName?.[0] || '';
    const l = p.lastName?.[0] || '';
    return `${f}${l}`.toUpperCase() || 'P';
  };

  // Calendar calculations
  const monthNames = [
    'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
    'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'
  ];

  const daysInCurrentMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
  const firstDayOfMonth = new Date(calendarYear, calendarMonth, 1).getDay(); // 0 is Sunday
  const mondayOffset = (firstDayOfMonth + 6) % 7; // Convert to Monday-start (0 = Mon, 6 = Sun)

  const handlePrevMonth = () => {
    if (calendarMonth === 0) {
      setCalendarMonth(11);
      setCalendarYear(y => y - 1);
    } else {
      setCalendarMonth(m => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calendarMonth === 11) {
      setCalendarMonth(0);
      setCalendarYear(y => y + 1);
    } else {
      setCalendarMonth(m => m + 1);
    }
  };

  // Morning, Afternoon, Evening Slot definitions
  const morningSlots = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30'];
  const afternoonSlots = ['12:00', '12:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30'];
  const eveningSlots = ['17:00', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00'];

  const totalSlotsCount = morningSlots.length + afternoonSlots.length + eveningSlots.length;

  const handleBook = () => {
    if (!selectedPatient) {
      alert('Please select a patient first.');
      return;
    }

    if (doctorLeaveOnDate) {
      alert(`Cannot reserve slot: Dr. ${selectedDoctor.name} is on approved leave (${doctorLeaveOnDate.reason}) on ${selectedDate}.`);
      return;
    }

    const newApt = {
      patientId: selectedPatient.id,
      patientName: `${selectedPatient.firstName} ${selectedPatient.lastName}`,
      doctorId: selectedDoctor.id,
      doctorName: selectedDoctor.name,
      date: selectedDate,
      time: selectedSlot || '10:00',
      visitType: 'Consultation' as VisitType,
      status: 'SCHEDULED' as const,
      remarks: (visitPurpose ? `[${visitPurpose}] ` : '') + (remarks ? remarks.trim() : ''),
    };

    addAppointment(newApt);

    addNotification({
      type: 'success',
      message: `Appointment booked for ${selectedPatient.firstName} ${selectedPatient.lastName} on ${selectedDate} at ${selectedSlot}`
    });

    setBookedAppointment({ ...newApt, id: `apt-${Date.now()}` });
  };

  const handleConfirmCancel = () => {
    if (!cancellingApt) return;
    cancelAppointment(cancellingApt.id, cancelReason);
    addNotification({
      type: 'warning',
      message: `Appointment cancelled for ${cancellingApt.patientName}`
    });
    setCancellingApt(null);
  };

  const handleMarkArrived = (apt: Appointment) => {
    router.push('/reception/checkin?patientId=' + apt.patientId + '&appointmentId=' + apt.id);
  };

  // Filtered appointments for Upcoming tab
  const [upcomingPage, setUpcomingPage] = useState(1);
  const [upcomingPageSize, setUpcomingPageSize] = useState(10);

  const filteredAppointments = useMemo(() => {
    let list = appointments;
    if (filterDate !== 'ALL') {
      list = list.filter(a => a.date === filterDate);
    }
    return list;
  }, [appointments, filterDate]);

  useEffect(() => {
    setUpcomingPage(1);
  }, [filterDate]);

  const paginatedAppointments = useMemo(() => {
    const start = (upcomingPage - 1) * upcomingPageSize;
    return filteredAppointments.slice(start, start + upcomingPageSize);
  }, [filteredAppointments, upcomingPage, upcomingPageSize]);

  if (!isMounted) {
    return (
      <div className="page-container" style={{ padding: '24px 0', minHeight: '80vh' }}>
        <div style={{ height: 28, width: 340, background: '#E2E8F0', borderRadius: 6, marginBottom: 8 }} />
      </div>
    );
  }

  return (
    <div className="page-container" style={{ maxWidth: 1280, margin: '0 auto', paddingBottom: 60 }}>
      <style>{`
        .book-patient-card {
          transition: all 0.18s ease;
          background: #FFFFFF;
          border: 1px solid #F1F5F9;
        }
        .book-patient-card:hover {
          transform: translateY(-2px);
          border-color: #EA580C !important;
          box-shadow: 0 6px 18px rgba(234, 88, 12, 0.12) !important;
        }
        .doctor-choice-card {
          transition: all 0.15s ease;
        }
        .doctor-choice-card:hover {
          border-color: #EA580C !important;
        }
        .slot-pill-btn {
          transition: all 0.15s ease;
        }
        .slot-pill-btn:hover {
          border-color: #EA580C !important;
        }
        @media (max-width: 1024px) {
          .book-step2-grid {
            grid-template-columns: 1fr !important;
            gap: 20px !important;
          }
        }
      `}</style>

      {/* ======================================================== */}
      {/* 1. TOP HEADER WITH STEP INDICATOR                        */}
      {/* ======================================================== */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 16,
        marginBottom: 24,
        marginTop: 6
      }}>
        <div>
          <h1 style={{
            fontSize: 26,
            fontWeight: 900,
            color: '#0F172A',
            letterSpacing: '-0.02em',
            margin: 0,
            fontFamily: 'Outfit, sans-serif'
          }}>
            BOOK APPOINTMENT
          </h1>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 11,
            fontWeight: 800,
            color: '#64748B',
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            marginTop: 4
          }}>
            <Calendar size={13} style={{ color: '#EA580C' }} />
            <span>OPD SCHEDULING WORKFLOW</span>
          </div>
        </div>

        {/* Step Indicator & Tab Switcher */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {/* Step Pill (Matches user screenshot) */}
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 12,
            background: '#FFFFFF',
            border: '1.5px solid #E2E8F0',
            borderRadius: 40,
            padding: '6px 18px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
          }}>
            <div
              onClick={() => {
                if (selectedPatient) setSelectedPatient(null);
                setActiveTab('book');
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                cursor: selectedPatient ? 'pointer' : 'default'
              }}
            >
              <span style={{
                width: 22,
                height: 22,
                borderRadius: '50%',
                background: !selectedPatient ? '#EA580C' : '#16A34A',
                color: '#FFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 11,
                fontWeight: 800
              }}>
                {!selectedPatient ? '1' : '✓'}
              </span>
              <span style={{
                fontSize: 12,
                fontWeight: 800,
                color: !selectedPatient ? '#0F172A' : '#64748B',
                letterSpacing: '0.04em'
              }}>
                SELECT PATIENT
              </span>
            </div>

            <span style={{ color: '#CBD5E1' }}>—</span>

            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              opacity: selectedPatient ? 1 : 0.5
            }}>
              <span style={{
                width: 22,
                height: 22,
                borderRadius: '50%',
                background: selectedPatient ? '#EA580C' : '#F1F5F9',
                color: selectedPatient ? '#FFFFFF' : '#64748B',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 11,
                fontWeight: 800
              }}>
                2
              </span>
              <span style={{
                fontSize: 12,
                fontWeight: 800,
                color: selectedPatient ? '#0F172A' : '#64748B',
                letterSpacing: '0.04em'
              }}>
                BOOKING
              </span>
            </div>
          </div>

          {/* Tab Button for Upcoming Schedule */}
          <button
            type="button"
            onClick={() => setActiveTab(activeTab === 'book' ? 'upcoming' : 'book')}
            className="btn btn-ghost btn-sm"
            style={{ fontWeight: 700, fontSize: 12 }}
          >
            {activeTab === 'book' ? `View Upcoming (${appointments.length})` : '← Back to Booking'}
          </button>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 2. UPCOMING TAB (Scheduled appointments table)           */}
      {/* ======================================================== */}
      {activeTab === 'upcoming' ? (
        <div className="card" style={{ borderRadius: 16 }}>
          <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="card-title">
              <Calendar size={18} color="var(--primary)" />
              Scheduled OPD Appointments ({filteredAppointments.length})
            </span>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={() => setFilterDate('ALL')}
                className={`btn btn-sm ${filterDate === 'ALL' ? 'btn-primary' : 'btn-ghost'}`}
              >
                All Dates
              </button>
              <button
                onClick={() => setFilterDate('2026-09-27')}
                className={`btn btn-sm ${filterDate === '2026-09-27' ? 'btn-primary' : 'btn-ghost'}`}
              >
                Today (27 Sep)
              </button>
            </div>
          </div>

          <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
            <table>
              <thead>
                <tr>
                  <th>Date & Time</th>
                  <th>Patient Name</th>
                  <th>Doctor & Room</th>
                  <th>Visit Type</th>
                  <th>Status</th>
                  <th>Notes</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredAppointments.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
                      <Calendar size={32} style={{ margin: '0 auto 10px', opacity: 0.4 }} />
                      <p style={{ fontWeight: 600 }}>No scheduled appointments found for this filter.</p>
                    </td>
                  </tr>
                ) : (
                  paginatedAppointments.map(apt => (
                    <tr key={apt.id}>
                      <td>
                        <div style={{ fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'monospace' }}>
                          {format12Hour(apt.time) || apt.time}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{formatDisplayDate(apt.date)}</div>
                      </td>

                      <td>
                        <Link href={`/reception/patients/${apt.patientId}`} style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                          {apt.patientName}
                        </Link>
                      </td>

                      <td>
                        <div style={{ fontWeight: 600 }}>{apt.doctorName}</div>
                      </td>

                      <td>
                        <span className="badge badge-purple">{apt.visitType}</span>
                      </td>

                      <td>
                        <span className={`badge ${
                          apt.status === 'SCHEDULED' ? 'badge-primary' :
                          apt.status === 'ARRIVED' ? 'badge-success' : 'badge-danger'
                        }`}>
                          {apt.status}
                        </span>
                      </td>

                      <td>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{apt.remarks || '—'}</span>
                      </td>

                      <td>
                        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', alignItems: 'center' }}>
                          {apt.status === 'SCHEDULED' && (
                            <>
                              <button
                                onClick={() => handleMarkArrived(apt)}
                                className="btn btn-success btn-sm"
                                style={{ display: 'flex', alignItems: 'center', gap: 4, fontWeight: 700, padding: '4px 10px' }}
                                title="Mark Patient Arrived & Enqueue"
                              >
                                <CheckCircle2 size={13} /> Arrived
                              </button>

                              <Link href={`/reception/checkin?patientId=${apt.patientId}`} title="Check-In Patient Now">
                                <button className="btn btn-outline btn-sm">
                                  Check In
                                </button>
                              </Link>

                              <button
                                onClick={() => setCancellingApt(apt)}
                                className="btn btn-ghost btn-sm"
                                style={{ color: 'var(--danger)' }}
                                title="Cancel Appointment"
                              >
                                Cancel
                              </button>
                            </>
                          )}
                          {apt.status === 'ARRIVED' && (
                            <Link href="/reception/queue">
                              <span className="badge badge-success" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <CheckCircle2 size={12} /> In Queue →
                              </span>
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {filteredAppointments.length > 0 && (
            <Pagination
              currentPage={upcomingPage}
              totalItems={filteredAppointments.length}
              pageSize={upcomingPageSize}
              onPageChange={setUpcomingPage}
              onPageSizeChange={setUpcomingPageSize}
              pageSizeOptions={[5, 10, 20]}
            />
          )}
        </div>
      ) : !selectedPatient ? (
        /* ======================================================== */
        /* 3. STEP 1: PATIENT DIRECTORY GRID (Matches Screenshot 1) */
        /* ======================================================== */
        <div style={{
          background: '#FFFFFF',
          borderRadius: 16,
          border: '1px solid #E2E8F0',
          boxShadow: '0 4px 18px rgba(0,0,0,0.03)',
          overflow: 'hidden'
        }}>
          {/* Top Search & Actions Bar */}
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid #F1F5F9',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            flexWrap: 'wrap'
          }}>
            <div style={{ flex: 1, minWidth: 260, position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Search size={18} style={{ position: 'absolute', left: 14, color: '#94A3B8' }} />
              <input
                type="text"
                placeholder="Search by name, MRD, or mobile number..."
                value={patientSearch}
                onChange={e => setPatientSearch(e.target.value)}
                style={{
                  width: '100%',
                  height: 44,
                  paddingLeft: 42,
                  paddingRight: patientSearch ? 36 : 14,
                  fontSize: 13.5,
                  borderRadius: 8,
                  border: '1px solid #E2E8F0',
                  outline: 'none',
                  color: '#0F172A',
                  background: '#FFFFFF'
                }}
              />
              {patientSearch && (
                <button
                  type="button"
                  onClick={() => setPatientSearch('')}
                  style={{
                    position: 'absolute', right: 10,
                    background: 'transparent', border: 'none',
                    color: '#94A3B8', cursor: 'pointer', padding: 4
                  }}
                >
                  <X size={16} />
                </button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button
                type="button"
                style={{
                  height: 42,
                  padding: '0 16px',
                  background: '#FFFFFF',
                  border: '1px solid #E2E8F0',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 800,
                  color: '#0F172A',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  cursor: 'pointer',
                  letterSpacing: '0.04em'
                }}
              >
                <Scan size={15} style={{ color: '#64748B' }} /> SEARCH DB
              </button>

              <Link href="/reception/register?returnTo=/reception/appointments">
                <button
                  type="button"
                  style={{
                    height: 42,
                    padding: '0 18px',
                    background: 'transparent',
                    border: 'none',
                    fontSize: 12,
                    fontWeight: 800,
                    color: '#EA580C',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    cursor: 'pointer',
                    letterSpacing: '0.04em'
                  }}
                >
                  <UserPlus size={16} /> + NEW PATIENT
                </button>
              </Link>
            </div>
          </div>

          {/* Section Sub-Header: Patient Directory Bar */}
          <div style={{
            padding: '12px 20px',
            background: '#FAFAFA',
            borderBottom: '1px solid #F1F5F9',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 11,
              fontWeight: 800,
              color: '#64748B',
              letterSpacing: '0.06em',
              textTransform: 'uppercase'
            }}>
              <Users size={14} style={{ color: '#64748B' }} />
              <span>PATIENT DIRECTORY</span>
            </div>
            <span style={{
              fontSize: 11,
              fontWeight: 600,
              color: '#64748B',
              background: '#F1F5F9',
              padding: '2px 10px',
              borderRadius: 12
            }}>
              {filteredPatients.length} patients
            </span>
          </div>

          {/* Grid of Patient Cards (Exact 5-column / responsive grid) */}
          <div style={{
            padding: 20,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 14
          }}>
            {filteredPatients.length > 0 ? (
              filteredPatients.map((p, idx) => {
                const pastel = getAvatarPastel(idx);
                return (
                  <div
                    key={p.id}
                    onClick={() => setSelectedPatient(p)}
                    className="book-patient-card"
                    style={{
                      borderRadius: 12,
                      padding: '12px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      cursor: 'pointer',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <div style={{
                        width: 38,
                        height: 38,
                        borderRadius: '50%',
                        background: pastel.bg,
                        color: pastel.color,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 800,
                        fontSize: 12,
                        letterSpacing: '0.04em',
                        flexShrink: 0
                      }}>
                        {getInitials(p)}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{
                          fontWeight: 800,
                          fontSize: 12.5,
                          color: '#0F172A',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          letterSpacing: '0.02em'
                        }}>
                          {p.firstName.toUpperCase()} {p.lastName.toUpperCase()}
                        </div>
                        <div style={{
                          fontSize: 10,
                          color: '#64748B',
                          marginTop: 2,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}>
                          {p.mrdNumber}
                        </div>
                      </div>
                    </div>
                    <ArrowRight size={14} style={{ color: '#CBD5E1', flexShrink: 0 }} />
                  </div>
                );
              })
            ) : (
              <div style={{ gridColumn: '1 / -1', padding: '40px 20px', textAlign: 'center' }}>
                <p style={{ fontSize: 14, fontWeight: 700, color: '#0F172A', margin: '0 0 6px 0' }}>
                  No patient found matching "{patientSearch}"
                </p>
                <p style={{ fontSize: 12, color: '#64748B', margin: '0 0 16px 0' }}>
                  Register a new patient now to immediately schedule an appointment.
                </p>
                <Link href="/reception/register?returnTo=/reception/appointments">
                  <button type="button" className="btn btn-primary btn-sm">
                    <UserPlus size={14} /> + Register New Patient
                  </button>
                </Link>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ======================================================== */
        /* 4. STEP 2: BOOKING DETAILS (Matches Screenshot 2)        */
        /* ======================================================== */
        <div style={{ animation: 'fadeIn 0.2s ease-in-out' }}>
          
          {/* Top Patient Header Bar */}
          <div style={{
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: 14,
            padding: '14px 22px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
            marginBottom: 20
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{
                width: 38,
                height: 38,
                borderRadius: '50%',
                background: '#FFF7ED',
                border: '1px solid #FFEDD5',
                color: '#EA580C',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}>
                <User size={18} />
              </div>
              <div>
                <div style={{ fontSize: 14.5, fontWeight: 800, color: '#0F172A', letterSpacing: '0.02em' }}>
                  {selectedPatient.firstName.toUpperCase()} {selectedPatient.lastName.toUpperCase()}
                </div>
                <div style={{ fontSize: 11, color: '#64748B', marginTop: 2, display: 'flex', gap: 6, alignItems: 'center' }}>
                  <span>{selectedPatient.mrdNumber}</span>
                  <span>•</span>
                  <span>{selectedPatient.gender}</span>
                  <span>•</span>
                  <span>{selectedPatient.mobile}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedPatient(null)}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#64748B',
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: '0.05em',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              ← CHANGE PATIENT
            </button>
          </div>

          {/* 2-Column Booking Layout */}
          <div className="book-step2-grid" style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1fr)',
            gap: 20,
            alignItems: 'stretch'
          }}>
            
            {/* ---------------------------------------------------- */}
            {/* LEFT COLUMN: Clinical Details                        */}
            {/* ---------------------------------------------------- */}
            <div style={{
              background: '#FFFFFF',
              borderRadius: 14,
              border: '1px solid #E2E8F0',
              padding: '22px 24px',
              boxShadow: '0 2px 10px rgba(0,0,0,0.02)',
              display: 'flex',
              flexDirection: 'column',
              gap: 18
            }}>
              {/* Header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Stethoscope size={17} style={{ color: '#64748B' }} />
                <span style={{ fontSize: 13, fontWeight: 800, color: '#0F172A', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                  CLINICAL DETAILS
                </span>
              </div>

              {/* Assign Consultant */}
              <div>
                <div style={{ fontSize: 11, fontWeight: 800, color: '#64748B', letterSpacing: '0.05em', marginBottom: 10, textTransform: 'uppercase' }}>
                  ASSIGN CONSULTANT *
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {displayedDoctors.slice(0, 3).map(doc => {
                    const isSelected = selectedDoctorId === doc.id;
                    return (
                      <div
                        key={doc.id}
                        onClick={() => setSelectedDoctorId(doc.id)}
                        className="doctor-choice-card"
                        style={{
                          padding: '12px 16px',
                          borderRadius: 10,
                          cursor: 'pointer',
                          border: isSelected ? '1.5px solid #EA580C' : '1px solid #E2E8F0',
                          background: isSelected ? '#FFF7ED' : '#FFFFFF',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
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
                          <div>
                            <div style={{ fontWeight: 800, fontSize: 12.5, color: '#0F172A', textTransform: 'uppercase' }}>
                              {doc.name.toUpperCase().startsWith('DR.') ? doc.name.toUpperCase() : `DR. ${doc.name.toUpperCase()}`}
                            </div>
                            <div style={{ fontSize: 11, color: '#64748B', marginTop: 1 }}>
                              {doc.specialization}
                            </div>
                          </div>
                        </div>

                        {isSelected && (
                          <div style={{
                            width: 20,
                            height: 20,
                            borderRadius: '50%',
                            border: '1.5px solid #EA580C',
                            color: '#EA580C',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 11,
                            fontWeight: 900
                          }}>
                            ✓
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Purpose of Visit */}
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#64748B', letterSpacing: '0.05em', marginBottom: 6, textTransform: 'uppercase' }}>
                  PURPOSE OF VISIT *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Follow-up, Chest Pain..."
                  value={visitPurpose}
                  onChange={e => setVisitPurpose(e.target.value)}
                  style={{
                    width: '100%',
                    height: 42,
                    padding: '0 14px',
                    borderRadius: 8,
                    border: '1px solid #E2E8F0',
                    background: '#FFFFFF',
                    fontSize: 13,
                    color: '#0F172A',
                    outline: 'none'
                  }}
                />
              </div>

              {/* Remarks */}
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#64748B', letterSpacing: '0.05em', marginBottom: 6, textTransform: 'uppercase' }}>
                  REMARKS
                </label>
                <textarea
                  rows={2}
                  placeholder="Any special notes for the doctor..."
                  value={remarks}
                  onChange={e => setRemarks(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: 8,
                    border: '1px solid #E2E8F0',
                    background: '#FFFFFF',
                    fontSize: 13,
                    color: '#0F172A',
                    outline: 'none',
                    resize: 'none'
                  }}
                />
              </div>

              {/* Summary Pill Bar at bottom left (Matches Screenshot 2) */}
              <div style={{
                background: '#F8FAFC',
                border: '1px solid #E2E8F0',
                borderRadius: 8,
                padding: '10px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: 16,
                fontSize: 12,
                color: '#64748B',
                fontWeight: 700
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Calendar size={14} style={{ color: '#94A3B8' }} />
                  <span>{formatDisplayDate(selectedDate)}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Clock size={14} style={{ color: '#94A3B8' }} />
                  <span>{selectedSlot ? format12Hour(selectedSlot) : 'No slot selected'}</span>
                </div>
              </div>
            </div>

            {/* ---------------------------------------------------- */}
            {/* RIGHT COLUMN: Calendar & Available Slots             */}
            {/* ---------------------------------------------------- */}
            <div style={{
              background: '#FFFFFF',
              borderRadius: 14,
              border: '1px solid #E2E8F0',
              padding: '22px 24px',
              boxShadow: '0 2px 10px rgba(0,0,0,0.02)',
              display: 'flex',
              flexDirection: 'column',
              gap: 20
            }}>
              {/* Appointment Date Selection (Today, Tomorrow, and Calendar picker) */}
              <div>
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 10
                }}>
                  <div style={{
                    fontSize: 11,
                    fontWeight: 800,
                    color: '#64748B',
                    letterSpacing: '0.05em',
                    textTransform: 'uppercase',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6
                  }}>
                    <Calendar size={14} style={{ color: '#EA580C' }} />
                    <span>APPOINTMENT DATE *</span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700 }}>
                    <span style={{ color: '#64748B' }}>Selected:</span>
                    <strong style={{ color: '#0F172A' }}>{formatDisplayDate(selectedDate)}</strong>
                    {selectedDate === '2026-09-27' && (
                      <span style={{ fontSize: 9.5, background: '#DCFCE7', color: '#16A34A', padding: '1px 6px', borderRadius: 4, fontWeight: 800 }}>
                        TODAY
                      </span>
                    )}
                    {selectedDate === '2026-09-28' && (
                      <span style={{ fontSize: 9.5, background: '#EFF6FF', color: '#2563EB', padding: '1px 6px', borderRadius: 4, fontWeight: 800 }}>
                        TOMORROW
                      </span>
                    )}
                  </div>
                </div>

                {/* Quick Date Selectors: Today, Tomorrow, and Calendar */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap'
                }}>
                  {/* Today Button */}
                  <button
                    type="button"
                    onClick={() => setSelectedDate('2026-09-27')}
                    style={{
                      height: 42,
                      padding: '0 16px',
                      borderRadius: 8,
                      fontSize: 12.5,
                      fontWeight: 800,
                      cursor: 'pointer',
                      border: selectedDate === '2026-09-27' ? '1.5px solid #EA580C' : '1px solid #E2E8F0',
                      background: selectedDate === '2026-09-27' ? '#FFF7ED' : '#FFFFFF',
                      color: selectedDate === '2026-09-27' ? '#EA580C' : '#334155',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      boxShadow: selectedDate === '2026-09-27' ? '0 2px 6px rgba(234, 88, 12, 0.15)' : 'none',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <span>⚡ Today</span>
                    <span style={{ fontSize: 11, opacity: 0.8, fontWeight: 700 }}>(27 Sep)</span>
                  </button>

                  {/* Tomorrow Button */}
                  <button
                    type="button"
                    onClick={() => setSelectedDate('2026-09-28')}
                    style={{
                      height: 42,
                      padding: '0 16px',
                      borderRadius: 8,
                      fontSize: 12.5,
                      fontWeight: 800,
                      cursor: 'pointer',
                      border: selectedDate === '2026-09-28' ? '1.5px solid #EA580C' : '1px solid #E2E8F0',
                      background: selectedDate === '2026-09-28' ? '#FFF7ED' : '#FFFFFF',
                      color: selectedDate === '2026-09-28' ? '#EA580C' : '#334155',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      boxShadow: selectedDate === '2026-09-28' ? '0 2px 6px rgba(234, 88, 12, 0.15)' : 'none',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <span>Tomorrow</span>
                    <span style={{ fontSize: 11, opacity: 0.8, fontWeight: 700 }}>(28 Sep)</span>
                  </button>

                  {/* Calendar Date Picker Input */}
                  <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                    <Calendar
                      size={15}
                      style={{
                        position: 'absolute',
                        left: 12,
                        color: (selectedDate !== '2026-09-27' && selectedDate !== '2026-09-28') ? '#EA580C' : '#64748B',
                        pointerEvents: 'none'
                      }}
                    />
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={e => {
                        if (e.target.value) setSelectedDate(e.target.value);
                      }}
                      style={{
                        height: 42,
                        paddingLeft: 36,
                        paddingRight: 12,
                        borderRadius: 8,
                        border: (selectedDate !== '2026-09-27' && selectedDate !== '2026-09-28') ? '1.5px solid #EA580C' : '1px solid #E2E8F0',
                        background: (selectedDate !== '2026-09-27' && selectedDate !== '2026-09-28') ? '#FFF7ED' : '#FFFFFF',
                        color: (selectedDate !== '2026-09-27' && selectedDate !== '2026-09-28') ? '#EA580C' : '#334155',
                        fontSize: 12.5,
                        fontWeight: 800,
                        outline: 'none',
                        cursor: 'pointer'
                      }}
                      title="Select date from Calendar"
                    />
                  </div>
                </div>
              </div>

              {/* Available Slots Section */}
              <div style={{ borderTop: '1px solid #F1F5F9', paddingTop: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Clock size={15} style={{ color: '#64748B' }} />
                    <span style={{ fontSize: 11, fontWeight: 800, color: '#64748B', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                      AVAILABLE SLOTS
                    </span>
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 800, color: '#EA580C' }}>
                    {totalSlotsCount} total
                  </span>
                </div>

                {/* Morning Session */}
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 10, fontWeight: 800, color: '#EA580C', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                    🌅 MORNING
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {morningSlots.map(slot => {
                      const isSel = selectedSlot === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setSelectedSlot(slot)}
                          className="slot-pill-btn"
                          style={{
                            padding: '4px 10px',
                            borderRadius: 6,
                            fontSize: 11.5,
                            fontWeight: 700,
                            border: isSel ? '1.5px solid #EA580C' : '1px solid #E2E8F0',
                            background: isSel ? '#FFF7ED' : '#FFFFFF',
                            color: isSel ? '#EA580C' : '#334155',
                            cursor: 'pointer'
                          }}
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Afternoon Session */}
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 10, fontWeight: 800, color: '#EA580C', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                    ☀️ AFTERNOON
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {afternoonSlots.map(slot => {
                      const isSel = selectedSlot === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setSelectedSlot(slot)}
                          className="slot-pill-btn"
                          style={{
                            padding: '4px 10px',
                            borderRadius: 6,
                            fontSize: 11.5,
                            fontWeight: 700,
                            border: isSel ? '1.5px solid #EA580C' : '1px solid #E2E8F0',
                            background: isSel ? '#FFF7ED' : '#FFFFFF',
                            color: isSel ? '#EA580C' : '#334155',
                            cursor: 'pointer'
                          }}
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Evening Session */}
                <div>
                  <div style={{ fontSize: 10, fontWeight: 800, color: '#EA580C', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                    🌆 EVENING
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {eveningSlots.map(slot => {
                      const isSel = selectedSlot === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setSelectedSlot(slot)}
                          className="slot-pill-btn"
                          style={{
                            padding: '4px 10px',
                            borderRadius: 6,
                            fontSize: 11.5,
                            fontWeight: 700,
                            border: isSel ? '1.5px solid #EA580C' : '1px solid #E2E8F0',
                            background: isSel ? '#FFF7ED' : '#FFFFFF',
                            color: isSel ? '#EA580C' : '#334155',
                            cursor: 'pointer'
                          }}
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>
                </div>

              </div>
            </div>

          </div>

          {/* ======================================================== */}
          {/* BOTTOM FOOTER BAR (Matches Screenshot 2)                 */}
          {/* ======================================================== */}
          <div style={{
            marginTop: 24,
            padding: '16px 20px',
            background: '#FFFFFF',
            borderRadius: 14,
            border: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 14
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#94A3B8' }}>
              <Info size={15} />
              <span>SMS confirmation sent on booking</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button
                type="button"
                onClick={() => setSelectedPatient(null)}
                style={{
                  height: 42,
                  padding: '0 20px',
                  borderRadius: 8,
                  border: '1px solid #E2E8F0',
                  background: '#FFFFFF',
                  color: '#64748B',
                  fontWeight: 800,
                  fontSize: 12.5,
                  letterSpacing: '0.04em',
                  cursor: 'pointer'
                }}
              >
                CANCEL
              </button>

              <button
                type="button"
                onClick={handleBook}
                disabled={!!doctorLeaveOnDate}
                style={{
                  height: 42,
                  padding: '0 24px',
                  borderRadius: 8,
                  border: 'none',
                  background: '#F97316', // Vibrant coral/orange button from user screenshot
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: 13,
                  letterSpacing: '0.04em',
                  cursor: doctorLeaveOnDate ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  boxShadow: '0 4px 12px rgba(249, 115, 22, 0.25)'
                }}
              >
                <CalendarPlus size={16} />
                CONFIRM BOOKING
              </button>
            </div>
          </div>

        </div>
      )}

      {/* Booking Confirmation Dialog */}
      {bookedAppointment && (
        <div className="modal-overlay" onClick={() => setBookedAppointment(null)}>
          <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title" style={{ color: 'var(--success)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={20} /> Appointment Confirmed!
              </span>
              <button className="btn btn-ghost btn-icon" onClick={() => setBookedAppointment(null)}>
                <X size={16} />
              </button>
            </div>

            <div className="modal-body">
              <div id="appointment-slip-printable" style={{ textAlign: 'center', padding: '16px 12px', background: '#FFFFFF', color: '#0F172A' }}>
                <div style={{ fontSize: 13, fontWeight: 900, letterSpacing: '0.06em', color: '#0F172A', borderBottom: '1px solid #CBD5E1', paddingBottom: 8, marginBottom: 12 }}>
                  MEDFLOW CLINIC — APPOINTMENT SLIP
                </div>
                <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>
                  {bookedAppointment.patientName}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                  Confirmed with {bookedAppointment.doctorName}
                </div>
                <div style={{
                  fontSize: 20, fontWeight: 800, color: 'var(--primary)',
                  margin: '14px 0', background: 'var(--primary-light)', padding: '12px', borderRadius: 8
                }}>
                  {formatDisplayDate(bookedAppointment.date)} at {format12Hour(bookedAppointment.time)}
                </div>
                <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Please arrive 10 minutes before your scheduled consultation slot.
                </p>
              </div>
            </div>

            <div className="modal-footer no-print" style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn btn-ghost" onClick={() => {
                setBookedAppointment(null);
                setSelectedPatient(null);
              }}>
                Book Another
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="btn btn-outline"
                  onClick={() => {
                    setBookedAppointment(null);
                    setActiveTab('upcoming');
                  }}
                >
                  <Calendar size={15} /> View Schedule ➔
                </button>
                <button
                  className="btn btn-primary"
                  onClick={() => printElementA4('appointment-slip-printable', `MedFlow_Appointment_${bookedAppointment.patientName}`)}
                >
                  <Printer size={15} /> Print Slip
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cancellation Dialog */}
      {cancellingApt && (
        <div className="modal-overlay" onClick={() => setCancellingApt(null)}>
          <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title" style={{ color: 'var(--danger)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <AlertCircle size={18} /> Cancel Appointment
              </span>
              <button className="btn btn-ghost btn-icon" onClick={() => setCancellingApt(null)}>
                <X size={16} />
              </button>
            </div>

            <div className="modal-body">
              <p style={{ fontSize: 13, marginBottom: 12 }}>
                Cancel scheduled visit for <strong>{cancellingApt.patientName}</strong> with {cancellingApt.doctorName} on {cancellingApt.date} at {cancellingApt.time}?
              </p>

              <div className="form-group">
                <label className="form-label required">Reason for Cancellation</label>
                <select
                  className="form-select"
                  value={cancelReason}
                  onChange={e => setCancelReason(e.target.value)}
                >
                  <option value="Patient Requested">Patient Requested / Cannot Attend</option>
                  <option value="Doctor Unavailable">Doctor Emergency Leave</option>
                  <option value="Rescheduled to Future Date">Rescheduled to Future Date</option>
                  <option value="Duplicate Booking">Duplicate Booking</option>
                </select>
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setCancellingApt(null)}>
                Keep Appointment
              </button>
              <button className="btn btn-danger" onClick={handleConfirmCancel}>
                Confirm Cancellation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AppointmentsPage() {
  return (
    <Suspense fallback={<div className="page-container"><div className="card"><div className="card-body">Loading appointments...</div></div></div>}>
      <AppointmentsContent />
    </Suspense>
  );
}
