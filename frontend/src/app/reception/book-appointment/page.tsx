'use client';

import React, { useState, useMemo, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  CalendarPlus, Calendar, Clock, User, UserPlus, Stethoscope,
  Search, CheckCircle2, X, ArrowRight, Phone, Ban, Sparkles,
  FileText, RefreshCw
} from 'lucide-react';
import {
  usePatientStore, useAppointmentStore, useQueueStore, useDoctorStore, useUIStore,
  SLOTS, type Patient, type Appointment, type VisitType, type Gender
} from '@/store';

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
  const { appointments, addAppointment, cancelAppointment, getAvailableSlots } = useAppointmentStore();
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

  // Right-side Schedule Filters
  const [listFilter, setListFilter] = useState<'SELECTED' | 'TODAY' | 'ALL'>('SELECTED');
  const [listSearch, setListSearch] = useState('');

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

  const selectedDoctor = doctorsList.find(d => d.id === selectedDoctorId) || doctorsList[0];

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

  // Available & booked slots for selected doctor + date
  const availableSlots = useMemo(() => {
    try {
      return getAvailableSlots(selectedDoctorId, selectedDate);
    } catch {
      return SLOTS;
    }
  }, [selectedDoctorId, selectedDate, appointments, getAvailableSlots]);

  const bookedSlotSet = useMemo(() => {
    const set = new Set<string>();
    appointments
      .filter(a => a.doctorId === selectedDoctorId && a.date === selectedDate && a.status !== 'CANCELLED')
      .forEach(a => set.add(a.time));
    return set;
  }, [appointments, selectedDoctorId, selectedDate]);

  // Auto-pick first available slot if current slot becomes booked
  useEffect(() => {
    if (bookedSlotSet.has(selectedSlot) && availableSlots.length > 0) {
      setSelectedSlot(availableSlots[0]);
    }
  }, [bookedSlotSet, availableSlots, selectedSlot]);

  // Live filtered appointments list
  const displayedAppointments = useMemo(() => {
    const today = getLocalIsoDate(0);
    const q = listSearch.trim().toLowerCase();
    return [...appointments]
      .filter(a => {
        if (listFilter === 'SELECTED' && a.date !== selectedDate) return false;
        if (listFilter === 'TODAY' && a.date !== today) return false;
        if (q) {
          const hit =
            (a.patientName || '').toLowerCase().includes(q) ||
            (a.doctorName || '').toLowerCase().includes(q) ||
            (a.time || '').toLowerCase().includes(q) ||
            (a.remarks || '').toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return (a.time || '').localeCompare(b.time || '');
      });
  }, [appointments, listFilter, selectedDate, listSearch]);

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
      setFormError('Please select a patient or switch to "New Patient" to register & book.');
      return;
    }

    if (!selectedDoctor) {
      setFormError('Please select a doctor.');
      return;
    }

    if (!selectedDate || !selectedSlot) {
      setFormError('Please choose an appointment date and time slot.');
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
        <div>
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

      {/* Main 2-Column Single-Page Workspace */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1.35fr) minmax(320px, 1fr)',
        gap: 18,
        alignItems: 'start'
      }}>
        {/* LEFT COLUMN: Booking Form */}
        <form
          onSubmit={handleBookAppointment}
          style={{
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: 16,
            padding: 20,
            boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)',
            display: 'flex',
            flexDirection: 'column',
            gap: 18
          }}
        >
          {formError && (
            <div style={{
              background: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B',
              borderRadius: 10, padding: '10px 14px', fontSize: 12.5, fontWeight: 700,
              display: 'flex', justifyContent: 'space-between', alignItems: 'center'
            }}>
              <span>{formError}</span>
              <button type="button" onClick={() => setFormError('')} style={{ background: 'none', border: 'none', color: '#991B1B', cursor: 'pointer' }}>
                <X size={15} />
              </button>
            </div>
          )}

          {/* 1. Patient Selection */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <label style={{ fontSize: 12.5, fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 6 }}>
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
                    background: '#FFF7ED', border: '1.5px solid #FDBA74', borderRadius: 10, padding: '10px 14px'
                  }}>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: 14, color: '#0F172A' }}>
                        {selectedPatient.firstName} {selectedPatient.lastName}
                      </div>
                      <div style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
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
                        style={{ paddingLeft: 36, height: 40, fontSize: 13 }}
                      />
                    </div>
                    {patientSearch.trim().length > 0 && (
                      <div style={{
                        marginTop: 8,
                        maxHeight: 190, overflowY: 'auto', border: '1px solid #E2E8F0',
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
                                width: '100%', textAlign: 'left', padding: '9px 12px',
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
                    style={{ height: 36, marginTop: 4, fontSize: 12.5 }}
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
                    style={{ height: 36, marginTop: 4, fontSize: 12.5 }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700, color: '#475569' }}>Mobile Number *</label>
                  <input
                    type="tel"
                    value={newMobile}
                    onChange={e => setNewMobile(e.target.value)}
                    placeholder="10-digit mobile"
                    className="form-input"
                    style={{ height: 36, marginTop: 4, fontSize: 12.5 }}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 700, color: '#475569' }}>Age</label>
                    <input
                      type="number"
                      value={newAge}
                      onChange={e => setNewAge(e.target.value)}
                      className="form-input"
                      style={{ height: 36, marginTop: 4, fontSize: 12.5 }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 700, color: '#475569' }}>Gender</label>
                    <select
                      value={newGender}
                      onChange={e => setNewGender(e.target.value as Gender)}
                      className="form-input"
                      style={{ height: 36, marginTop: 4, fontSize: 12.5 }}
                    >
                      <option value="M">Male</option>
                      <option value="F">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 2. Select Doctor */}
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <Stethoscope size={15} color="#EA580C" /> 2. Select Doctor
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))', gap: 8 }}>
              {doctorsList.map(doc => {
                const active = doc.id === selectedDoctorId;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setSelectedDoctorId(doc.id)}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: 10,
                      cursor: 'pointer',
                      border: active ? '2px solid #EA580C' : '1px solid #E2E8F0',
                      background: active ? '#FFF7ED' : '#FFFFFF',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: 13, color: active ? '#C2410C' : '#0F172A' }}>
                      {doc.name}
                    </div>
                    <div style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>
                      {doc.specialization || 'OPD Consultant'} {doc.room ? `• ${doc.room}` : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Date & Time Slot */}
          <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 14, alignItems: 'start' }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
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
                  { label: '+3 Days', offset: 3 },
                  { label: '+7 Days', offset: 7 },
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
              <label style={{ fontSize: 12.5, fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <Clock size={15} color="#EA580C" /> 4. Time Slot ({availableSlots.length} available)
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))', gap: 6 }}>
                {SLOTS.map(slot => {
                  const isBooked = bookedSlotSet.has(slot);
                  const active = selectedSlot === slot && !isBooked;
                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={isBooked}
                      onClick={() => setSelectedSlot(slot)}
                      style={{
                        padding: '7px 4px',
                        borderRadius: 8,
                        fontSize: 11.5,
                        fontWeight: 700,
                        cursor: isBooked ? 'not-allowed' : 'pointer',
                        border: active ? '2px solid #EA580C' : '1px solid #E2E8F0',
                        background: isBooked ? '#F1F5F9' : active ? '#EA580C' : '#FFFFFF',
                        color: isBooked ? '#94A3B8' : active ? '#FFFFFF' : '#334155',
                        textDecoration: isBooked ? 'line-through' : 'none'
                      }}
                    >
                      {formatSlot12h(slot)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 4. Visit Type & Notes */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.3fr', gap: 14 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 800, color: '#0F172A', display: 'block', marginBottom: 6 }}>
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
              <label style={{ fontSize: 12, fontWeight: 800, color: '#0F172A', display: 'block', marginBottom: 6 }}>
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
                padding: '11px 24px', borderRadius: 10, fontWeight: 800, fontSize: 14,
                display: 'inline-flex', alignItems: 'center', gap: 8,
                boxShadow: '0 4px 14px rgba(234, 88, 12, 0.25)'
              }}
            >
              <CalendarPlus size={17} /> Confirm &amp; Book Appointment
            </button>
          </div>
        </form>

        {/* RIGHT COLUMN: Live Booked Appointments Schedule */}
        <div style={{
          background: '#FFFFFF',
          border: '1px solid #E2E8F0',
          borderRadius: 16,
          padding: 18,
          boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 900, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 6 }}>
              <FileText size={16} color="#EA580C" /> Scheduled Appointments ({displayedAppointments.length})
            </h2>
          </div>

          <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
            {([
              { key: 'SELECTED', label: `Selected (${selectedDate})` },
              { key: 'TODAY', label: 'Today' },
              { key: 'ALL', label: 'All' },
            ] as const).map(tab => {
              const active = listFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setListFilter(tab.key)}
                  style={{
                    flex: 1, padding: '6px 8px', borderRadius: 8, fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
                    border: active ? '1.5px solid #EA580C' : '1px solid #E2E8F0',
                    background: active ? '#FFF7ED' : '#F8FAFC',
                    color: active ? '#C2410C' : '#475569'
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div style={{ position: 'relative', marginBottom: 12 }}>
            <Search size={14} color="#94A3B8" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              value={listSearch}
              onChange={e => setListSearch(e.target.value)}
              placeholder="Filter booked appointments..."
              className="form-input"
              style={{ paddingLeft: 32, height: 34, fontSize: 12 }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 560, overflowY: 'auto' }}>
            {displayedAppointments.length === 0 ? (
              <div style={{
                padding: '36px 16px', textAlign: 'center', color: '#94A3B8',
                background: '#F8FAFC', borderRadius: 10, border: '1px dashed #CBD5E1'
              }}>
                <Calendar size={28} style={{ margin: '0 auto 8px', opacity: 0.5 }} />
                <div style={{ fontWeight: 700, fontSize: 13, color: '#475569' }}>No appointments found</div>
                <div style={{ fontSize: 11.5, marginTop: 2 }}>Book a slot on the left to see it appear live here.</div>
              </div>
            ) : (
              displayedAppointments.map(apt => {
                const isCancelled = apt.status === 'CANCELLED';
                const isDone = apt.status === 'COMPLETED';
                return (
                  <div
                    key={apt.id}
                    style={{
                      padding: '11px 12px',
                      borderRadius: 10,
                      border: '1px solid #E2E8F0',
                      background: isCancelled ? '#F8FAFC' : '#FFFFFF',
                      opacity: isCancelled ? 0.65 : 1
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div>
                        <div style={{ fontWeight: 800, fontSize: 13.5, color: '#0F172A' }}>
                          {apt.patientName}
                        </div>
                        <div style={{ fontSize: 11.5, color: '#475569', marginTop: 2 }}>
                          {apt.doctorName} • {apt.visitType}
                        </div>
                        <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 2, fontWeight: 700 }}>
                          {apt.date} at <span style={{ color: '#EA580C' }}>{formatSlot12h(apt.time)}</span>
                        </div>
                        {apt.remarks && (
                          <div style={{ fontSize: 11, color: '#64748B', marginTop: 3 }}>
                            Note: {apt.remarks}
                          </div>
                        )}
                      </div>
                      <span style={{
                        fontSize: 10, fontWeight: 800, padding: '2px 8px', borderRadius: 999,
                        background: isCancelled ? '#FEE2E2' : isDone ? '#DCFCE7' : '#EFF6FF',
                        color: isCancelled ? '#B91C1C' : isDone ? '#15803D' : '#1D4ED8'
                      }}>
                        {apt.status}
                      </span>
                    </div>

                    {!isCancelled && !isDone && (
                      <div style={{ display: 'flex', gap: 6, marginTop: 9, justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          onClick={() => cancelAppointment(apt.id, 'Cancelled by Reception')}
                          style={{
                            padding: '4px 9px', borderRadius: 6, border: '1px solid #FECACA',
                            background: '#FEF2F2', color: '#B91C1C', fontSize: 11, fontWeight: 700, cursor: 'pointer',
                            display: 'inline-flex', alignItems: 'center', gap: 4
                          }}
                        >
                          <Ban size={11} /> Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => router.push(`/reception/checkin?patientId=${encodeURIComponent(apt.patientId)}&appointmentId=${encodeURIComponent(apt.id)}`)}
                          style={{
                            padding: '4px 10px', borderRadius: 6, border: 'none',
                            background: '#059669', color: '#FFFFFF', fontSize: 11, fontWeight: 800, cursor: 'pointer',
                            display: 'inline-flex', alignItems: 'center', gap: 4
                          }}
                        >
                          Check-In →
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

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
