'use client';

import React, { useState, useMemo, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  CalendarPlus, Calendar, Clock, User, UserPlus, Stethoscope,
  Search, CheckCircle2, X, ArrowRight, Lock
} from 'lucide-react';
import {
  usePatientStore, useAppointmentStore, useQueueStore, useDoctorStore, useUIStore,
  type Patient, type VisitType, type Gender
} from '@/store';
import {
  getDoctorDayScheduleForDate,
  timeToMinutes,
  formatTime12h,
} from '@/lib/doctorSchedule';

const VISIT_TYPES: Array<{ label: string; value: VisitType }> = [
  { label: 'Consultation', value: 'Consultation' },
  { label: 'Follow-Up', value: 'Follow-Up' },
  { label: 'Procedure', value: 'Procedure' },
  { label: 'Emergency', value: 'Emergency' },
];

function getLocalIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatSlot12h(slot24: string): string {
  const [hStr, mStr] = slot24.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (isNaN(h) || isNaN(m)) return slot24;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

function BookAppointmentContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedPatientId = searchParams.get('patientId');

  const { patients, addPatient, getPatientById } = usePatientStore();
  const { doctors: storeDoctors } = useDoctorStore();
  const { doctors: queueDoctors } = useQueueStore();
  const { appointments, addAppointment, getAvailableSlots } = useAppointmentStore();
  const { addNotification } = useUIStore();

  const doctorsList = storeDoctors.length > 0 ? storeDoctors : queueDoctors;

  // Patient Mode: Existing vs Quick New Patient
  const [patientMode, setPatientMode] = useState<'existing' | 'new'>('existing');
  const [patientSearch, setPatientSearch] = useState('');
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(() => {
    if (preselectedPatientId) {
      return getPatientById(preselectedPatientId) || patients.find(p => p.id === preselectedPatientId) || null;
    }
    return null;
  });

  // Inline Quick New Patient fields
  const [newFirstName, setNewFirstName] = useState('');
  const [newLastName, setNewLastName] = useState('');
  const [newMobile, setNewMobile] = useState('');
  const [newAge, setNewAge] = useState('30');
  const [newGender, setNewGender] = useState<Gender>('M');

  // Appointment Form State
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>(() => doctorsList[0]?.id || 'doc-1');
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalIsoDate(0));
  const [selectedSlot, setSelectedSlot] = useState<string>('10:00');
  const [visitType, setVisitType] = useState<VisitType>('Consultation');
  const [remarks, setRemarks] = useState('');
  const [formError, setFormError] = useState('');

  // SweetAlert-style Booking Confirmation Modal
  const [confirmedBooking, setConfirmedBooking] = useState<{
    patientId: string;
    patientName: string;
    mobile: string;
    doctorName: string;
    date: string;
    time: string;
    visitType: string;
  } | null>(null);

  useEffect(() => {
    if (preselectedPatientId) {
      const p = getPatientById(preselectedPatientId) || patients.find(x => x.id === preselectedPatientId);
      if (p) {
        setSelectedPatient(p);
        setPatientMode('existing');
      }
    }
  }, [preselectedPatientId, patients, getPatientById]);

  useEffect(() => {
    if (!doctorsList.some(d => d.id === selectedDoctorId) && doctorsList[0]) {
      setSelectedDoctorId(doctorsList[0].id);
    }
  }, [doctorsList, selectedDoctorId]);

  // Hydrate Admin-configured day-wise doctor schedules live from server
  useEffect(() => {
    let active = true;
    const loadSchedules = () => {
      fetch('/api/doctor-schedules', { cache: 'no-store' })
        .then(r => r.json())
        .then(res => {
          if (!active || !res?.success || !res.schedules) return;
          const map = res.schedules as Record<string, any>;
          useDoctorStore.setState(state => ({
            doctors: state.doctors.map(d => {
              const saved = map[d.id];
              if (!saved) return d;
              return {
                ...d,
                slotDurationMins: saved.slotDurationMins || d.slotDurationMins || 15,
                weeklySchedule: saved.weeklySchedule || d.weeklySchedule,
                schedule: saved.schedule || d.schedule,
              };
            }),
          }));
        })
        .catch(() => {});
    };
    loadSchedules();
    const onFocus = () => loadSchedules();
    window.addEventListener('focus', onFocus);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  const selectedDoctor = doctorsList.find(d => d.id === selectedDoctorId) || doctorsList[0];

  // Dynamic day-wise schedule from Admin -> Doctors (/admin/doctors)
  const doctorDayInfo = useMemo(
    () => getDoctorDayScheduleForDate(selectedDoctor, selectedDate),
    [selectedDoctor, selectedDate]
  );
  const doctorDaySlots = doctorDayInfo.slots;

  // Filter patients ONLY when user types a search query (no unsolicited suggestions)
  const filteredPatients = useMemo(() => {
    const q = patientSearch.trim().toLowerCase();
    if (!q) return [];
    const list = [...patients].reverse();
    const digits = q.replace(/\D/g, '');
    return list.filter(p => {
      const full = `${p.firstName} ${p.middleName || ''} ${p.lastName}`.toLowerCase();
      const mrd = (p.mrdNumber || '').toLowerCase();
      const mob = (p.mobile || '').replace(/\D/g, '');
      return full.includes(q) || mrd.includes(q) || (digits.length >= 2 && mob.includes(digits));
    }).slice(0, 12);
  }, [patients, patientSearch]);

  // Live current time (updates every 15s so past slots lock automatically in real time)
  const [nowDate, setNowDate] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNowDate(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const todayIso = useMemo(() => {
    const y = nowDate.getFullYear();
    const m = String(nowDate.getMonth() + 1).padStart(2, '0');
    const d = String(nowDate.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, [nowDate]);

  const currentMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();
  const liveClockLabel = nowDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

  const isSlotPastLocked = (slot24: string): boolean => {
    if (selectedDate < todayIso) return true;
    if (selectedDate > todayIso) return false;
    return timeToMinutes(slot24) <= currentMinutes;
  };

  // Booked & available slots for selected doctor + date (using Admin day-wise schedule)
  const bookedSlotSet = useMemo(() => {
    const set = new Set<string>();
    appointments
      .filter(a => a.doctorId === selectedDoctorId && a.date === selectedDate && a.status !== 'CANCELLED')
      .forEach(a => set.add(a.time));
    return set;
  }, [appointments, selectedDoctorId, selectedDate]);

  const availableSlots = useMemo(() => {
    return doctorDaySlots.filter(slot => {
      if (bookedSlotSet.has(slot)) return false;
      if (selectedDate < todayIso) return false;
      if (selectedDate === todayIso && timeToMinutes(slot) <= currentMinutes) return false;
      return true;
    });
  }, [doctorDaySlots, bookedSlotSet, selectedDate, todayIso, currentMinutes]);

  // Auto-select the next upcoming available live slot whenever doctor/day/time changes
  useEffect(() => {
    const currentInvalid =
      !selectedSlot ||
      !doctorDaySlots.includes(selectedSlot) ||
      bookedSlotSet.has(selectedSlot) ||
      selectedDate < todayIso ||
      (selectedDate === todayIso && timeToMinutes(selectedSlot) <= currentMinutes);

    if (currentInvalid) {
      if (availableSlots.length > 0) {
        setSelectedSlot(availableSlots[0]);
      } else {
        setSelectedSlot('');
      }
    }
  }, [doctorDaySlots, bookedSlotSet, availableSlots, selectedSlot, selectedDate, todayIso, currentMinutes]);

  const findNextWorkingIsoDate = () => {
    for (let offset = 1; offset <= 14; offset++) {
      const candidate = getLocalIsoDate(offset);
      const info = getDoctorDayScheduleForDate(selectedDoctor, candidate);
      if (info.slots.length > 0) return candidate;
    }
    return getLocalIsoDate(1);
  };

  const todayCount = useMemo(() => {
    const today = getLocalIsoDate(0);
    return appointments.filter(a => a.date === today && a.status !== 'CANCELLED').length;
  }, [appointments]);

  const handleBookAppointment = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    let targetPatient = selectedPatient;

    if (patientMode === 'new') {
      if (!newFirstName.trim() || !newMobile.trim()) {
        setFormError('Please enter Patient First Name and 10-digit Mobile Number.');
        return;
      }
      try {
        targetPatient = addPatient({
          firstName: newFirstName.trim(),
          lastName: newLastName.trim() || '',
          mobile: newMobile.trim(),
          age: Math.max(0, parseInt(newAge, 10) || 30),
          ageMonths: 0,
          ageDays: 0,
          gender: newGender,
          language: 'Gujarati',
          bloodGroup: '',
          city: 'Surat',
          isNew: true,
        });
        setSelectedPatient(targetPatient);
        setPatientMode('existing');
        setNewFirstName('');
        setNewLastName('');
        setNewMobile('');
      } catch (err: any) {
        setFormError(err instanceof Error ? err.message : 'Unable to register patient.');
        return;
      }
    }

    if (!targetPatient) {
      setFormError('Please search and select a patient or switch to "New Patient" to register & book.');
      return;
    }

    if (!selectedDoctor) {
      setFormError('Please select a doctor.');
      return;
    }

    if (!selectedDate || !selectedSlot) {
      setFormError('No upcoming time slot selected. Please pick an available future slot or choose Tomorrow.');
      return;
    }

    if (isSlotPastLocked(selectedSlot)) {
      setFormError('This time slot has already passed and is locked. Please choose an upcoming time slot.');
      return;
    }

    if (bookedSlotSet.has(selectedSlot)) {
      setFormError('That time slot is already booked. Please choose another available slot.');
      return;
    }

    const fullName = `${targetPatient.firstName} ${targetPatient.lastName || ''}`.trim();
    addAppointment({
      patientId: targetPatient.id,
      patientName: fullName,
      doctorId: selectedDoctor.id,
      doctorName: selectedDoctor.name,
      date: selectedDate,
      time: selectedSlot,
      status: 'SCHEDULED',
      visitType,
      remarks: remarks.trim() || undefined,
    });

    addNotification({
      type: 'success',
      message: `Appointment booked for ${fullName} with ${selectedDoctor.name} on ${selectedDate} at ${formatSlot12h(selectedSlot)}.`
    });

    setConfirmedBooking({
      patientId: targetPatient.id,
      patientName: fullName,
      mobile: targetPatient.mobile || '',
      doctorName: selectedDoctor.name,
      date: selectedDate,
      time: selectedSlot,
      visitType,
    });
    setRemarks('');
  };

  const previewPatientName = patientMode === 'new'
    ? (`${newFirstName} ${newLastName}`.trim() || 'New Patient')
    : (selectedPatient ? `${selectedPatient.firstName} ${selectedPatient.lastName || ''}`.trim() : 'Not selected yet');

  return (
    <div style={{ maxWidth: 1400, margin: '0 auto', padding: '18px 20px 44px' }}>
      {/* Clean Page Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
        marginBottom: 18
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 38, height: 38, borderRadius: 10,
            background: '#FFF7ED', border: '1px solid #FED7AA', color: '#EA580C',
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            <CalendarPlus size={20} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 900, color: '#0F172A' }}>
              Book Appointment
            </h1>
            <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#64748B' }}>
              Schedule OPD appointments in seconds — syncs live with Doctor &amp; Reception queues
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{
            padding: '6px 12px', borderRadius: 999, fontSize: 12, fontWeight: 800,
            background: '#FFF7ED', color: '#C2410C', border: '1px solid #FED7AA'
          }}>
            Today: {todayCount} Scheduled
          </span>
          <Link
            href="/reception/checkin"
            className="btn btn-outline btn-sm"
            style={{ textDecoration: 'none', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}
          >
            Walk-In Check-In <ArrowRight size={13} />
          </Link>
        </div>
      </div>

      {formError && (
        <div style={{
          background: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B',
          borderRadius: 10, padding: '10px 14px', fontSize: 12.5, fontWeight: 700,
          marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
        }}>
          <span>{formError}</span>
          <button type="button" onClick={() => setFormError('')} style={{ background: 'none', border: 'none', color: '#991B1B', cursor: 'pointer' }}>
            <X size={15} />
          </button>
        </div>
      )}

      {/* Main 2-Column Booking Form: Left = Patient Selection, Right = Doctor, Date, Slots, Purpose, Notes */}
      <form
        onSubmit={handleBookAppointment}
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(320px, 0.9fr) minmax(0, 1.35fr)',
          gap: 18,
          alignItems: 'start'
        }}
      >
        {/* LEFT COLUMN: 1. Select Patient + Live Booking Summary */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: 16,
            padding: 20,
            boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <label style={{ fontSize: 13, fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 6 }}>
                <User size={15} color="#EA580C" /> 1. Select Patient
              </label>
              <div style={{ display: 'inline-flex', background: '#F1F5F9', borderRadius: 8, padding: 3, gap: 3 }}>
                <button
                  type="button"
                  onClick={() => setPatientMode('existing')}
                  style={{
                    padding: '4px 10px', borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: 11.5, fontWeight: 700,
                    background: patientMode === 'existing' ? '#FFFFFF' : 'transparent',
                    color: patientMode === 'existing' ? '#EA580C' : '#64748B',
                    boxShadow: patientMode === 'existing' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none'
                  }}
                >
                  Existing Patient
                </button>
                <button
                  type="button"
                  onClick={() => setPatientMode('new')}
                  style={{
                    padding: '4px 10px', borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: 11.5, fontWeight: 700,
                    background: patientMode === 'new' ? '#FFFFFF' : 'transparent',
                    color: patientMode === 'new' ? '#EA580C' : '#64748B',
                    boxShadow: patientMode === 'new' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                    display: 'inline-flex', alignItems: 'center', gap: 4
                  }}
                >
                  <UserPlus size={12} /> New Patient
                </button>
              </div>
            </div>

            {patientMode === 'existing' ? (
              <div>
                {selectedPatient ? (
                  <div style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    background: '#FFF7ED', border: '1.5px solid #FDBA74', borderRadius: 10, padding: '12px 14px'
                  }}>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: 14.5, color: '#0F172A' }}>
                        {selectedPatient.firstName} {selectedPatient.lastName}
                      </div>
                      <div style={{ fontSize: 12, color: '#475569', marginTop: 3 }}>
                        <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#C2410C' }}>{selectedPatient.mrdNumber}</span>
                        {' • '}{selectedPatient.mobile} • {selectedPatient.age}Y / {selectedPatient.gender}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedPatient(null)}
                      className="btn btn-outline btn-sm"
                      style={{ fontSize: 11.5, fontWeight: 700 }}
                    >
                      Change
                    </button>
                  </div>
                ) : (
                  <div>
                    <div style={{ position: 'relative' }}>
                      <Search size={15} color="#94A3B8" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
                      <input
                        type="text"
                        value={patientSearch}
                        onChange={e => setPatientSearch(e.target.value)}
                        placeholder="Type patient name, mobile number, or MRD to search..."
                        className="form-input"
                        style={{ paddingLeft: 36, height: 42, fontSize: 13 }}
                      />
                    </div>
                    {patientSearch.trim().length > 0 && (
                      <div style={{
                        marginTop: 8,
                        maxHeight: 220, overflowY: 'auto', border: '1px solid #E2E8F0',
                        borderRadius: 10, background: '#F8FAFC'
                      }}>
                        {filteredPatients.length === 0 ? (
                          <div style={{ padding: 14, textAlign: 'center', fontSize: 12.5, color: '#64748B' }}>
                            No patient found for &ldquo;{patientSearch.trim()}&rdquo;.{' '}
                            <button
                              type="button"
                              onClick={() => setPatientMode('new')}
                              style={{ background: 'none', border: 'none', color: '#EA580C', fontWeight: 800, cursor: 'pointer', textDecoration: 'underline' }}
                            >
                              Register New Patient
                            </button>
                          </div>
                        ) : (
                          filteredPatients.map(p => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setSelectedPatient(p);
                                setPatientSearch('');
                              }}
                              style={{
                                width: '100%', textAlign: 'left', padding: '10px 12px',
                                border: 'none', borderBottom: '1px solid #E2E8F0',
                                background: '#FFFFFF', cursor: 'pointer',
                                display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                              }}
                            >
                              <div>
                                <div style={{ fontWeight: 700, fontSize: 13, color: '#0F172A' }}>
                                  {p.firstName} {p.lastName}
                                </div>
                                <div style={{ fontSize: 11.5, color: '#64748B' }}>
                                  {p.mrdNumber} • {p.mobile}
                                </div>
                              </div>
                              <span style={{ fontSize: 11, fontWeight: 700, color: '#EA580C' }}>Select →</span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div style={{
                background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 10, padding: 14,
                display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10
              }}>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700, color: '#475569' }}>First Name *</label>
                  <input
                    type="text"
                    value={newFirstName}
                    onChange={e => setNewFirstName(e.target.value)}
                    placeholder="e.g. Amit"
                    className="form-input"
                    style={{ height: 38, marginTop: 4, fontSize: 12.5 }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700, color: '#475569' }}>Last Name</label>
                  <input
                    type="text"
                    value={newLastName}
                    onChange={e => setNewLastName(e.target.value)}
                    placeholder="e.g. Shah"
                    className="form-input"
                    style={{ height: 38, marginTop: 4, fontSize: 12.5 }}
                  />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: 11.5, fontWeight: 700, color: '#475569' }}>Mobile Number *</label>
                  <input
                    type="tel"
                    value={newMobile}
                    onChange={e => setNewMobile(e.target.value)}
                    placeholder="10-digit mobile"
                    className="form-input"
                    style={{ height: 38, marginTop: 4, fontSize: 12.5 }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700, color: '#475569' }}>Age</label>
                  <input
                    type="number"
                    value={newAge}
                    onChange={e => setNewAge(e.target.value)}
                    className="form-input"
                    style={{ height: 38, marginTop: 4, fontSize: 12.5 }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700, color: '#475569' }}>Gender</label>
                  <select
                    value={newGender}
                    onChange={e => setNewGender(e.target.value as Gender)}
                    className="form-input"
                    style={{ height: 38, marginTop: 4, fontSize: 12.5 }}
                  >
                    <option value="M">Male</option>
                    <option value="F">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>
            )}

            {/* Visit Purpose & Notes (Left Column) */}
            <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid #F1F5F9', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ fontSize: 12.5, fontWeight: 800, color: '#0F172A', display: 'block', marginBottom: 6 }}>
                  Visit Purpose
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {VISIT_TYPES.map(v => {
                    const active = visitType === v.value;
                    return (
                      <button
                        key={v.value}
                        type="button"
                        onClick={() => setVisitType(v.value)}
                        style={{
                          padding: '6px 11px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer',
                          border: active ? '1.5px solid #EA580C' : '1px solid #CBD5E1',
                          background: active ? '#FFF7ED' : '#FFFFFF',
                          color: active ? '#C2410C' : '#475569'
                        }}
                      >
                        {v.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label style={{ fontSize: 12.5, fontWeight: 800, color: '#0F172A', display: 'block', marginBottom: 6 }}>
                  Notes / Chief Complaint (Optional)
                </label>
                <input
                  type="text"
                  value={remarks}
                  onChange={e => setRemarks(e.target.value)}
                  placeholder="e.g. Follow-up review, skin check, lab report discussion..."
                  className="form-input"
                  style={{ height: 38, fontSize: 12.5 }}
                />
              </div>
            </div>
          </div>

          {/* Compact Booking Summary Card */}
          <div style={{
            background: '#F8FAFC',
            border: '1px solid #E2E8F0',
            borderRadius: 14,
            padding: '14px 16px',
            fontSize: 12.5,
            display: 'flex',
            flexDirection: 'column',
            gap: 8
          }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Appointment Summary
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#64748B' }}>Patient</span>
              <strong style={{ color: '#0F172A' }}>{previewPatientName}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#64748B' }}>Doctor</span>
              <strong style={{ color: '#0F172A' }}>{selectedDoctor?.name || '—'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#64748B' }}>Date &amp; Slot</span>
              <strong style={{ color: '#EA580C' }}>
                {selectedDate} • {selectedSlot ? formatSlot12h(selectedSlot) : 'No slots left today'}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#64748B' }}>Purpose</span>
              <strong style={{ color: '#0F172A' }}>{visitType}</strong>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: 2. Select Doctor, 3. Date, 4. Time Slot, Visit Purpose, Notes & Submit */}
        <div style={{
          background: '#FFFFFF',
          border: '1px solid #E2E8F0',
          borderRadius: 16,
          padding: 20,
          boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)',
          display: 'flex',
          flexDirection: 'column',
          gap: 18
        }}>
          {/* 2. Select Doctor */}
          <div>
            <label style={{ fontSize: 13, fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <Stethoscope size={15} color="#EA580C" /> 2. Select Doctor
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
              {doctorsList.map(doc => {
                const active = doc.id === selectedDoctorId;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setSelectedDoctorId(doc.id)}
                    style={{
                      textAlign: 'left',
                      padding: '11px 13px',
                      borderRadius: 10,
                      cursor: 'pointer',
                      border: active ? '2px solid #EA580C' : '1px solid #E2E8F0',
                      background: active ? '#FFF7ED' : '#FFFFFF',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: 13.5, color: active ? '#C2410C' : '#0F172A' }}>
                      {doc.name}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 2 }}>
                      {doc.specialization || 'OPD Consultant'} {doc.room ? `• ${doc.room}` : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Appointment Date & 4. Time Slot */}
          <div style={{ display: 'grid', gridTemplateColumns: '215px 1fr', gap: 16, alignItems: 'start' }}>
            <div>
              <label style={{ fontSize: 13, fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <Calendar size={15} color="#EA580C" /> 3. Appointment Date
              </label>
              <input
                type="date"
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
                className="form-input"
                style={{ height: 40, fontWeight: 700, fontSize: 13 }}
              />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                {[
                  { label: 'Today', offset: 0 },
                  { label: 'Tomorrow', offset: 1 },
                ].map(opt => {
                  const val = getLocalIsoDate(opt.offset);
                  const active = selectedDate === val;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setSelectedDate(val)}
                      style={{
                        padding: '4px 9px', borderRadius: 999, fontSize: 11, fontWeight: 700, cursor: 'pointer',
                        border: active ? '1px solid #EA580C' : '1px solid #CBD5E1',
                        background: active ? '#FFF7ED' : '#FFFFFF',
                        color: active ? '#C2410C' : '#475569'
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
                <label style={{ fontSize: 13, fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Clock size={15} color="#EA580C" /> 4. Time Slot ({availableSlots.length} available)
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, fontWeight: 700 }}>
                  <span style={{
                    padding: '2px 8px', borderRadius: 999,
                    background: '#ECFDF5', color: '#047857', border: '1px solid #A7F3D0'
                  }}>
                    Live: {liveClockLabel}
                  </span>
                  <span style={{ color: '#94A3B8', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    <Lock size={10} /> Past Locked
                  </span>
                </div>
              </div>
              <div style={{ fontSize: 11.5, color: '#64748B', marginBottom: 8, fontWeight: 600 }}>
                {doctorDayInfo.dayLabel}: <strong style={{ color: '#334155' }}>{doctorDayInfo.shiftSummary}</strong> ({doctorDayInfo.slotDurationMins} min slots)
              </div>

              {doctorDaySlots.length === 0 ? (
                <div style={{
                  padding: '16px 14px', borderRadius: 10,
                  background: '#FFF7ED', border: '1px solid #FED7AA', color: '#9A3412',
                  fontSize: 12.5, fontWeight: 700,
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap'
                }}>
                  <span>{selectedDoctor?.name || 'Doctor'} is off on {doctorDayInfo.dayLabel} ({selectedDate}).</span>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(findNextWorkingIsoDate())}
                    style={{
                      background: '#EA580C', color: '#FFFFFF', border: 'none',
                      borderRadius: 7, padding: '5px 11px', fontSize: 11.5, fontWeight: 800, cursor: 'pointer'
                    }}
                  >
                    Next Working Day →
                  </button>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(88px, 1fr))', gap: 6 }}>
                  {doctorDaySlots.map(slot => {
                    const isPast = isSlotPastLocked(slot);
                    const isBooked = bookedSlotSet.has(slot);
                    const isLocked = isPast || isBooked;
                    const active = selectedSlot === slot && !isLocked;
                    return (
                      <button
                        key={slot}
                        type="button"
                        disabled={isLocked}
                        title={isPast ? 'Past time — locked' : isBooked ? 'Already booked' : `Select ${formatTime12h(slot)}`}
                        onClick={() => setSelectedSlot(slot)}
                        style={{
                          padding: '7px 4px',
                          borderRadius: 8,
                          fontSize: 11.5,
                          fontWeight: 700,
                          cursor: isLocked ? 'not-allowed' : 'pointer',
                          border: active ? '2px solid #EA580C' : isBooked ? '1px solid #FECACA' : '1px solid #E2E8F0',
                          background: isPast ? '#F1F5F9' : isBooked ? '#FEF2F2' : active ? '#EA580C' : '#FFFFFF',
                          color: isPast ? '#94A3B8' : isBooked ? '#DC2626' : active ? '#FFFFFF' : '#334155',
                          opacity: isPast ? 0.65 : 1,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 3,
                          textDecoration: isBooked ? 'line-through' : 'none'
                        }}
                      >
                        {isPast && <Lock size={10} />}
                        <span>{formatTime12h(slot)}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {doctorDaySlots.length > 0 && availableSlots.length === 0 && (
                <div style={{
                  marginTop: 10, padding: '8px 12px', borderRadius: 8,
                  background: '#FFFBEB', border: '1px solid #FDE68A', color: '#92400E',
                  fontSize: 12, fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}>
                  <span>All slots for {selectedDate} have passed or are booked.</span>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(findNextWorkingIsoDate())}
                    style={{
                      background: '#EA580C', color: '#FFFFFF', border: 'none',
                      borderRadius: 6, padding: '4px 10px', fontSize: 11.5, fontWeight: 800, cursor: 'pointer'
                    }}
                  >
                    Next Working Day →
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Submit Footer */}
          <div style={{
            display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 10,
            paddingTop: 12, borderTop: '1px solid #F1F5F9'
          }}>
            <button
              type="submit"
              className="btn btn-primary"
              style={{
                background: '#EA580C', borderColor: '#EA580C',
                padding: '11px 26px', borderRadius: 10, fontWeight: 800, fontSize: 14,
                display: 'inline-flex', alignItems: 'center', gap: 8,
                boxShadow: '0 4px 14px rgba(234, 88, 12, 0.25)'
              }}
            >
              <CalendarPlus size={17} /> Confirm &amp; Book Appointment
            </button>
          </div>
        </div>
      </form>

      {/* SweetAlert-Style Appointment Confirmed Modal */}
      {confirmedBooking && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Appointment Booked Successfully"
          onClick={() => setConfirmedBooking(null)}
          style={{
            position: 'fixed', inset: 0, zIndex: 10000,
            background: 'rgba(15, 23, 42, 0.5)', backdropFilter: 'blur(4px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%', maxWidth: 400, background: '#FFFFFF', borderRadius: 20,
              padding: '28px 24px 22px', textAlign: 'center',
              boxShadow: '0 24px 60px rgba(15, 23, 42, 0.25)', border: '1px solid #E2E8F0',
              position: 'relative'
            }}
          >
            <div style={{
              width: 70, height: 70, borderRadius: '50%', background: '#ECFDF5',
              border: '4px solid #A7F3D0', display: 'flex', alignItems: 'center',
              justifyContent: 'center', margin: '0 auto 14px'
            }}>
              <CheckCircle2 size={36} color="#059669" strokeWidth={2.4} />
            </div>

            <div style={{
              display: 'inline-block', fontSize: 11, fontWeight: 800, letterSpacing: '0.06em',
              textTransform: 'uppercase', color: '#047857', background: '#ECFDF5',
              border: '1px solid #A7F3D0', padding: '3px 10px', borderRadius: 999, marginBottom: 8
            }}>
              Appointment Confirmed
            </div>

            <h2 style={{ margin: '0 0 6px', fontSize: 20, fontWeight: 900, color: '#0F172A' }}>
              Successfully Booked!
            </h2>

            <p style={{ margin: '0 0 16px', fontSize: 13, color: '#475569', lineHeight: 1.5 }}>
              <strong style={{ color: '#0F172A' }}>{confirmedBooking.patientName}</strong> is scheduled with <strong>{confirmedBooking.doctorName}</strong>.
            </p>

            <div style={{
              background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 12,
              padding: '10px 14px', marginBottom: 18, fontSize: 12.5,
              display: 'flex', justifyContent: 'space-between', alignItems: 'center'
            }}>
              <div style={{ textAlign: 'left' }}>
                <div style={{ color: '#64748B', fontSize: 11, fontWeight: 600 }}>Date</div>
                <div style={{ fontWeight: 800, color: '#0F172A' }}>{confirmedBooking.date}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ color: '#64748B', fontSize: 11, fontWeight: 600 }}>Time Slot</div>
                <div style={{ fontWeight: 900, color: '#EA580C' }}>{formatSlot12h(confirmedBooking.time)}</div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                onClick={() => setConfirmedBooking(null)}
                className="btn btn-outline"
                style={{ flex: 1, borderRadius: 10, fontWeight: 700, fontSize: 13 }}
              >
                OK, Done
              </button>
              <button
                type="button"
                onClick={() => {
                  const pid = confirmedBooking.patientId;
                  setConfirmedBooking(null);
                  router.push(`/reception/checkin?patientId=${encodeURIComponent(pid)}`);
                }}
                className="btn btn-primary"
                style={{ flex: 1, borderRadius: 10, background: '#059669', borderColor: '#059669', fontWeight: 800, fontSize: 13 }}
              >
                Check-In Now →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function BookAppointmentPage() {
  return (
    <Suspense fallback={<div style={{ padding: 40, textAlign: 'center', color: '#64748B' }}>Loading Book Appointment...</div>}>
      <BookAppointmentContent />
    </Suspense>
  );
}
