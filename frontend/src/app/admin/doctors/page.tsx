'use client';

import { useState, useMemo, useEffect } from 'react';
import {
  Stethoscope, Plus, Search, CheckCircle2, Clock, Building,
  Edit2, Trash2, X, Phone, Mail, Shield, Copy, Sun, Moon,
  AlertTriangle, Save
} from 'lucide-react';
import { useDoctorStore, useQueueStore, useUIStore, Doctor } from '@/store';
import {
  WEEK_DAYS,
  cloneWeeklySchedule,
  describeDayShifts,
  formatTime12h,
  generateDaySlots,
  generateShiftSlots,
  summarizeWeeklySchedule,
  type DayKey,
  type DaySchedule,
  type WeeklySchedule,
} from '@/lib/doctorSchedule';

export default function AdminDoctorsPage() {
  const {
    doctors,
    addDoctor,
    updateDoctor,
    toggleDoctorStatus,
    deleteDoctor,
  } = useDoctorStore();
  const { addNotification } = useUIStore();

  // Search & Selected Doctor (Master-Detail List)
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDoctorId, setSelectedDoctorId] = useState<string | null>(null);
  const [activeDay, setActiveDay] = useState<DayKey>('mon');
  const [toast, setToast] = useState<string | null>(null);

  // Inline editable schedule draft for the currently selected doctor
  const [draftSlotMins, setDraftSlotMins] = useState<number>(15);
  const [draftSchedule, setDraftSchedule] = useState<WeeklySchedule>(() => cloneWeeklySchedule());
  const [scheduleDirty, setScheduleDirty] = useState(false);
  const [savingTimings, setSavingTimings] = useState(false);

  // Add / Edit Doctor Modal
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingDoctor, setEditingDoctor] = useState<Doctor | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [form, setForm] = useState({
    name: '',
    specialization: '',
    qualification: 'MBBS, MD',
    registrationNumber: '',
    phone: '',
    email: '',
    room: 'Cabin 1 (Room 101)',
    consultationFee: 500,
    followUpFee: 300,
    followUpValidityDays: 7,
    slotDurationMins: 15,
    status: 'ACTIVE' as 'ACTIVE' | 'ON_LEAVE',
  });

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<Doctor | null>(null);
  const [deleting, setDeleting] = useState(false);

  const syncDoctorsToStores = (nextDoctors: Doctor[]) => {
    useDoctorStore.setState({ doctors: nextDoctors });
    useQueueStore.setState(state => ({ ...state, doctors: nextDoctors }));
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(prev => (prev === msg ? null : prev)), 3500);
  };

  // Load persisted doctors from server on mount
  useEffect(() => {
    let active = true;
    fetch('/api/doctors', { cache: 'no-store' })
      .then(r => r.json())
      .then(res => {
        if (!active || !res?.success || !Array.isArray(res.doctors) || res.doctors.length === 0) return;
        syncDoctorsToStores(res.doctors);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  // Filtered list (clean alphabetical)
  const filteredDoctors = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return doctors
      .filter(doc => {
        if (!q) return true;
        return (
          doc.name.toLowerCase().includes(q) ||
          doc.specialization.toLowerCase().includes(q) ||
          (doc.room || '').toLowerCase().includes(q) ||
          (doc.phone || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [doctors, searchTerm]);

  // Auto-select first doctor so details panel is always ready
  useEffect(() => {
    if (filteredDoctors.length === 0) {
      setSelectedDoctorId(null);
      return;
    }
    if (!selectedDoctorId || !filteredDoctors.some(d => d.id === selectedDoctorId)) {
      setSelectedDoctorId(filteredDoctors[0].id);
    }
  }, [filteredDoctors, selectedDoctorId]);

  const selectedDoctor = useMemo(
    () => doctors.find(d => d.id === selectedDoctorId) || filteredDoctors[0] || null,
    [doctors, filteredDoctors, selectedDoctorId]
  );

  // Sync schedule editor whenever selected doctor changes
  useEffect(() => {
    if (!selectedDoctor) return;
    setDraftSlotMins(selectedDoctor.slotDurationMins || 15);
    setDraftSchedule(cloneWeeklySchedule(selectedDoctor.weeklySchedule));
    setScheduleDirty(false);
  }, [selectedDoctor?.id, selectedDoctor?.slotDurationMins, selectedDoctor?.weeklySchedule]);

  // Schedule helpers
  const updateDayField = (day: DayKey, patch: Partial<DaySchedule>) => {
    setDraftSchedule(prev => ({
      ...prev,
      [day]: { ...prev[day], ...patch },
    }));
    setScheduleDirty(true);
  };

  const copyDayTo = (source: DayKey, targets: DayKey[]) => {
    setDraftSchedule(prev => {
      const next = { ...prev };
      for (const t of targets) {
        next[t] = { ...prev[source] };
      }
      return next;
    });
    setScheduleDirty(true);
  };

  const handleSaveTimings = async () => {
    if (!selectedDoctor) return;
    setSavingTimings(true);
    const summary = summarizeWeeklySchedule(draftSchedule);
    try {
      updateDoctor(selectedDoctor.id, {
        slotDurationMins: draftSlotMins,
        weeklySchedule: draftSchedule,
        schedule: summary,
      });

      const [docRes] = await Promise.all([
        fetch('/api/doctors', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: selectedDoctor.id,
            slotDurationMins: draftSlotMins,
            weeklySchedule: draftSchedule,
            schedule: summary,
          }),
        }),
        fetch('/api/doctor-schedules', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            doctorId: selectedDoctor.id,
            slotDurationMins: draftSlotMins,
            weeklySchedule: draftSchedule,
            schedule: summary,
          }),
        }),
      ]);

      const data = await docRes.json().catch(() => null);
      if (data?.success && Array.isArray(data.doctors)) {
        syncDoctorsToStores(data.doctors);
      }
      setScheduleDirty(false);
      const msg = `Saved timings for ${selectedDoctor.name} (${draftSlotMins} min slots).`;
      showToast(msg);
      addNotification({ type: 'success', message: msg });
    } finally {
      setSavingTimings(false);
    }
  };

  // Add / Edit Doctor Handlers
  const openAddModal = () => {
    setEditingDoctor(null);
    setForm({
      name: '',
      specialization: '',
      qualification: 'MBBS, MD',
      registrationNumber: '',
      phone: '',
      email: '',
      room: `Cabin ${doctors.length + 1} (Room ${101 + doctors.length})`,
      consultationFee: 500,
      followUpFee: 300,
      followUpValidityDays: 7,
      slotDurationMins: 15,
      status: 'ACTIVE',
    });
    setIsFormOpen(true);
  };

  const openEditModal = (doc: Doctor) => {
    setEditingDoctor(doc);
    setForm({
      name: doc.name,
      specialization: doc.specialization,
      qualification: doc.qualification || '',
      registrationNumber: doc.registrationNumber || '',
      phone: doc.phone || '',
      email: doc.email || '',
      room: doc.room || 'Cabin 1 (Room 101)',
      consultationFee: doc.consultationFee ?? 500,
      followUpFee: doc.followUpFee ?? 300,
      followUpValidityDays: doc.followUpValidityDays ?? 7,
      slotDurationMins: doc.slotDurationMins || 15,
      status: (doc.status as 'ACTIVE' | 'ON_LEAVE') || 'ACTIVE',
    });
    setIsFormOpen(true);
  };

  const handleSaveDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = form.name.trim();
    if (!cleanName) return;
    setSavingProfile(true);
    try {
      if (editingDoctor) {
        const payload = {
          ...form,
          id: editingDoctor.id,
          name: cleanName,
          weeklySchedule: cloneWeeklySchedule(editingDoctor.weeklySchedule),
        };
        updateDoctor(editingDoctor.id, payload);
        const res = await fetch('/api/doctors', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => null);
        if (data?.success && Array.isArray(data.doctors)) {
          syncDoctorsToStores(data.doctors);
        }
        const msg = `${cleanName} updated.`;
        showToast(msg);
        addNotification({ type: 'success', message: msg });
      } else {
        const defaultWs = cloneWeeklySchedule();
        const payload = {
          ...form,
          name: cleanName,
          weeklySchedule: defaultWs,
          schedule: summarizeWeeklySchedule(defaultWs),
        };
        const res = await fetch('/api/doctors', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => null);
        if (data?.success && Array.isArray(data.doctors)) {
          syncDoctorsToStores(data.doctors);
          if (data.doctor?.id) setSelectedDoctorId(data.doctor.id);
        } else {
          const created = addDoctor(payload);
          setSelectedDoctorId(created.id);
        }
        const msg = `${cleanName} added to roster.`;
        showToast(msg);
        addNotification({ type: 'success', message: msg });
      }
      setIsFormOpen(false);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleStatus = async (doc: Doctor) => {
    const nextStatus: 'ACTIVE' | 'ON_LEAVE' = doc.status === 'ACTIVE' ? 'ON_LEAVE' : 'ACTIVE';
    toggleDoctorStatus(doc.id);
    try {
      const res = await fetch('/api/doctors', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: doc.id, status: nextStatus }),
      });
      const data = await res.json().catch(() => null);
      if (data?.success && Array.isArray(data.doctors)) {
        syncDoctorsToStores(data.doctors);
      }
    } catch {
      // keep local state
    }
    showToast(`${doc.name} marked ${nextStatus === 'ACTIVE' ? 'Active' : 'On Leave'}.`);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const target = deleteTarget;
    try {
      deleteDoctor(target.id);
      const res = await fetch(`/api/doctors?id=${encodeURIComponent(target.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => null);
      if (data?.success && Array.isArray(data.doctors)) {
        syncDoctorsToStores(data.doctors);
      }
      if (selectedDoctorId === target.id) {
        setSelectedDoctorId(null);
      }
      setDeleteTarget(null);
      showToast(`${target.name} removed.`);
      addNotification({ type: 'warning', message: `${target.name} removed from roster.` });
    } finally {
      setDeleting(false);
    }
  };

  // Derived timings for selected day
  const activeMeta = WEEK_DAYS.find(w => w.key === activeDay) || WEEK_DAYS[0];
  const dayData = draftSchedule[activeDay];
  const amSlots = dayData.enabled && dayData.morningEnabled
    ? generateShiftSlots(dayData.morningStart, dayData.morningEnd, draftSlotMins)
    : [];
  const pmSlots = dayData.enabled && dayData.eveningEnabled
    ? generateShiftSlots(dayData.eveningStart, dayData.eveningEnd, draftSlotMins)
    : [];
  const totalDaySlots = generateDaySlots(dayData, draftSlotMins).length;
  const openDaysCount = WEEK_DAYS.filter(w => draftSchedule[w.key]?.enabled).length;
  const weeklyTotalSlots = WEEK_DAYS.reduce(
    (sum, w) => sum + generateDaySlots(draftSchedule[w.key], draftSlotMins).length,
    0
  );

  return (
    <div style={{ width: '100%', maxWidth: 1360, margin: '0 auto', boxSizing: 'border-box' }}>

      {/* ============================================================ */}
      {/* 1. MINIMAL TOP BAR                                           */}
      {/* ============================================================ */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexWrap: 'wrap', gap: 12, marginBottom: 16
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 10, background: '#EEF2FF', color: '#4338CA',
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            <Stethoscope size={20} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h1 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 900, color: '#0F172A' }}>
                Doctors
              </h1>
              <span style={{
                fontSize: '0.74rem', fontWeight: 800, padding: '2px 9px', borderRadius: 999,
                background: '#F1F5F9', color: '#475569'
              }}>
                {doctors.length}
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', width: 250, maxWidth: '100%' }}>
            <Search size={15} color="#94A3B8" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              placeholder="Search doctor or cabin..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              style={{
                width: '100%', padding: '8px 30px 8px 32px', borderRadius: 8,
                border: '1px solid #CBD5E1', fontSize: '0.84rem', background: '#FFFFFF'
              }}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'none', color: '#94A3B8', cursor: 'pointer' }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          <button
            data-testid="add-doctor-btn"
            type="button"
            onClick={openAddModal}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '8px 16px', borderRadius: 8, border: 'none',
              background: '#4338CA', color: '#FFFFFF', fontSize: '0.84rem',
              fontWeight: 800, cursor: 'pointer'
            }}
          >
            <Plus size={16} /> Add Doctor
          </button>
        </div>
      </div>

      {/* Inline Toast */}
      {toast && (
        <div style={{
          marginBottom: 14, padding: '9px 14px', borderRadius: 8,
          background: '#ECFDF5', border: '1px solid #A7F3D0', color: '#065F46',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          fontSize: '0.82rem', fontWeight: 700
        }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <CheckCircle2 size={16} color="#059669" /> {toast}
          </span>
          <button type="button" onClick={() => setToast(null)} style={{ background: 'none', border: 'none', color: '#065F46', cursor: 'pointer' }}>
            <X size={15} />
          </button>
        </div>
      )}

      {/* ============================================================ */}
      {/* 2. CLEAN MASTER-DETAIL LAYOUT (LIST LEFT • DETAILS RIGHT)    */}
      {/* ============================================================ */}
      <style>{`
        .doctors-master-detail {
          display: grid;
          grid-template-columns: minmax(270px, 340px) minmax(0, 1fr);
          gap: 16px;
          align-items: start;
        }
        @media (max-width: 860px) {
          .doctors-master-detail {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
      <div className="doctors-master-detail">

        {/* LEFT: CLEAN DOCTORS LIST */}
        <div style={{
          background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 12,
          overflow: 'hidden'
        }}>
          <div style={{
            padding: '10px 14px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0',
            fontSize: '0.72rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em'
          }}>
            Doctor List ({filteredDoctors.length})
          </div>

          {filteredDoctors.length === 0 ? (
            <div style={{ padding: '28px 16px', textAlign: 'center', color: '#64748B', fontSize: '0.84rem' }}>
              No doctors found.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {filteredDoctors.map(doc => {
                const isSelected = selectedDoctor?.id === doc.id;
                const isActive = doc.status === 'ACTIVE';
                return (
                  <div
                    key={doc.id}
                    data-testid={`doctor-row-${doc.id}`}
                    onClick={() => setSelectedDoctorId(doc.id)}
                    style={{
                      padding: '12px 14px',
                      borderBottom: '1px solid #F1F5F9',
                      borderLeft: `3px solid ${isSelected ? '#4338CA' : 'transparent'}`,
                      background: isSelected ? '#EEF2FF' : '#FFFFFF',
                      cursor: 'pointer',
                      display: 'flex', alignItems: 'center', gap: 11,
                      transition: 'background 0.12s ease'
                    }}
                  >
                    <div style={{
                      width: 38, height: 38, borderRadius: 10, flexShrink: 0,
                      background: doc.avatarColor || 'linear-gradient(135deg,#6366F1,#818CF8)',
                      color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontWeight: 900, fontSize: '0.84rem'
                    }}>
                      {doc.initials}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <span style={{ fontWeight: 800, fontSize: '0.9rem', color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {doc.name}
                        </span>
                        <span style={{ fontWeight: 800, fontSize: '0.82rem', color: '#059669', flexShrink: 0 }}>
                          ₹{doc.consultationFee}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.74rem', color: '#4338CA', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 1 }}>
                        {doc.specialization}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 4 }}>
                        <span style={{ fontSize: '0.7rem', color: '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {doc.room || 'Cabin 1'} • {doc.slotDurationMins || 15}m
                        </span>
                        <span style={{
                          fontSize: '0.62rem', fontWeight: 800, padding: '1px 7px', borderRadius: 999,
                          background: isActive ? '#DCFCE7' : '#FEF3C7',
                          color: isActive ? '#15803D' : '#B45309',
                          flexShrink: 0
                        }}>
                          {isActive ? 'Active' : 'On Leave'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT: SELECTED DOCTOR FULL DETAILS + INLINE DAY-WISE TIMINGS */}
        {selectedDoctor ? (
          <div
            data-testid="doctor-detail-panel"
            style={{
              background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 12,
              overflow: 'hidden', display: 'flex', flexDirection: 'column'
            }}
          >
            {/* A. Selected Doctor Profile Header */}
            <div style={{
              padding: '16px 20px', borderBottom: '1px solid #E2E8F0', background: '#FAFBFD',
              display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 13 }}>
                <div style={{
                  width: 48, height: 48, borderRadius: 12, flexShrink: 0,
                  background: selectedDoctor.avatarColor || 'linear-gradient(135deg,#6366F1,#818CF8)',
                  color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 900, fontSize: '1.05rem'
                }}>
                  {selectedDoctor.initials}
                </div>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 900, color: '#0F172A' }}>
                    {selectedDoctor.name}
                  </h2>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#4338CA', marginTop: 1 }}>
                    {selectedDoctor.specialization}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#64748B', marginTop: 2 }}>
                    {selectedDoctor.qualification || 'MBBS, MD'}
                    {selectedDoctor.registrationNumber ? ` • Reg: ${selectedDoctor.registrationNumber}` : ''}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => handleToggleStatus(selectedDoctor)}
                  style={{
                    padding: '6px 12px', borderRadius: 999, border: 'none', cursor: 'pointer',
                    fontSize: '0.74rem', fontWeight: 800,
                    background: selectedDoctor.status === 'ACTIVE' ? '#DCFCE7' : '#FEF3C7',
                    color: selectedDoctor.status === 'ACTIVE' ? '#15803D' : '#B45309'
                  }}
                >
                  ● {selectedDoctor.status === 'ACTIVE' ? 'Active' : 'On Leave'}
                </button>
                <button
                  type="button"
                  data-testid={`edit-doctor-btn-${selectedDoctor.id}`}
                  onClick={() => openEditModal(selectedDoctor)}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 5,
                    padding: '6px 12px', borderRadius: 7, border: '1px solid #CBD5E1',
                    background: '#FFFFFF', color: '#334155', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer'
                  }}
                >
                  <Edit2 size={13} /> Edit
                </button>
                <button
                  type="button"
                  data-testid={`delete-doctor-btn-${selectedDoctor.id}`}
                  onClick={() => setDeleteTarget(selectedDoctor)}
                  title="Remove Doctor"
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 5,
                    padding: '6px 10px', borderRadius: 7, border: '1px solid #FECACA',
                    background: '#FEF2F2', color: '#DC2626', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer'
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            {/* B. Essential Doctor Info & Fees Strip */}
            <div style={{
              padding: '12px 20px', borderBottom: '1px solid #E2E8F0',
              display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10
            }}>
              <div style={{ padding: '8px 11px', borderRadius: 8, background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#64748B', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Building size={11} /> Cabin / Room
                </div>
                <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#0F172A', marginTop: 2 }}>
                  {selectedDoctor.room || '—'}
                </div>
              </div>

              <div style={{ padding: '8px 11px', borderRadius: 8, background: '#ECFDF5', border: '1px solid #A7F3D0' }}>
                <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#047857' }}>OPD / Follow-Up Fee</div>
                <div style={{ fontSize: '0.86rem', fontWeight: 900, color: '#065F46', marginTop: 2 }}>
                  ₹{selectedDoctor.consultationFee}
                  <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#047857' }}>
                    {' '}/ ₹{selectedDoctor.followUpFee ?? 300} ({selectedDoctor.followUpValidityDays ?? 7}d free)
                  </span>
                </div>
              </div>

              <div style={{ padding: '8px 11px', borderRadius: 8, background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#64748B', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Phone size={11} /> Phone
                </div>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0F172A', marginTop: 2 }}>
                  {selectedDoctor.phone || '—'}
                </div>
              </div>

              <div style={{ padding: '8px 11px', borderRadius: 8, background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#64748B', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Mail size={11} /> Email
                </div>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0F172A', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {selectedDoctor.email || '—'}
                </div>
              </div>
            </div>

            {/* C. Inline Day-Wise OPD Timings & Live Slots (Direct Edit & Save) */}
            <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>

              {/* Timings Header + Save Button */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '0.94rem', fontWeight: 900, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Clock size={16} color="#EA580C" /> Day-Wise OPD Timings
                  </h3>
                  <div style={{ fontSize: '0.73rem', color: '#64748B', marginTop: 2 }}>
                    {openDaysCount} / 7 days open • {weeklyTotalSlots} weekly slots • Syncs live to Book Appointment
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="save-timings-btn"
                  disabled={savingTimings}
                  onClick={handleSaveTimings}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6,
                    padding: '8px 16px', borderRadius: 8, border: 'none',
                    background: scheduleDirty ? '#EA580C' : '#0F172A',
                    color: '#FFFFFF', fontSize: '0.8rem', fontWeight: 800, cursor: 'pointer',
                    boxShadow: scheduleDirty ? '0 2px 8px rgba(234,88,12,0.28)' : 'none'
                  }}
                >
                  <Save size={14} /> {savingTimings ? 'Saving...' : scheduleDirty ? 'Save Timings *' : 'Save Timings'}
                </button>
              </div>

              {/* Slot Duration Quick Pills */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#475569', marginRight: 4 }}>Slot Duration:</span>
                {[10, 15, 20, 30, 45, 60].map(m => {
                  const isSel = draftSlotMins === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      data-testid={`slot-duration-pill-${m}`}
                      onClick={() => { setDraftSlotMins(m); setScheduleDirty(true); }}
                      style={{
                        padding: '4px 11px', borderRadius: 999, fontSize: '0.74rem', fontWeight: 800,
                        cursor: 'pointer',
                        border: `1.5px solid ${isSel ? '#EA580C' : '#CBD5E1'}`,
                        background: isSel ? '#EA580C' : '#FFFFFF',
                        color: isSel ? '#FFFFFF' : '#334155'
                      }}
                    >
                      {m} min
                    </button>
                  );
                })}
              </div>

              {/* Mon–Sun Interactive Day Selector Tabs */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6 }}>
                {WEEK_DAYS.map(wd => {
                  const d = draftSchedule[wd.key];
                  const cnt = generateDaySlots(d, draftSlotMins).length;
                  const isSel = activeDay === wd.key;
                  return (
                    <button
                      key={wd.key}
                      type="button"
                      data-testid={`timing-day-tab-${wd.key}`}
                      onClick={() => setActiveDay(wd.key)}
                      style={{
                        padding: '8px 4px', borderRadius: 10, cursor: 'pointer', textAlign: 'center',
                        border: `2px solid ${isSel ? '#EA580C' : (d.enabled ? '#E2E8F0' : '#F1F5F9')}`,
                        background: isSel ? '#FFF7ED' : (d.enabled ? '#FFFFFF' : '#F8FAFC'),
                        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3
                      }}
                    >
                      <span style={{ fontSize: '0.8rem', fontWeight: 900, color: isSel ? '#C2410C' : (d.enabled ? '#0F172A' : '#94A3B8') }}>
                        {wd.short}
                      </span>
                      <span style={{
                        fontSize: '0.62rem', fontWeight: 800, padding: '1px 6px', borderRadius: 999,
                        background: d.enabled ? '#DCFCE7' : '#E2E8F0',
                        color: d.enabled ? '#15803D' : '#64748B'
                      }}>
                        {d.enabled ? `${cnt}` : 'Off'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active Day Shift Editor + Always-Visible Live Slots */}
              <div
                data-testid="active-day-editor"
                style={{ border: '1px solid #FED7AA', borderRadius: 12, overflow: 'hidden', background: '#FFFFFF' }}
              >
                {/* Day Header */}
                <div style={{
                  padding: '9px 14px', background: '#FFFBF5', borderBottom: '1px solid #FED7AA',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: '0.94rem', fontWeight: 900, color: '#0F172A' }}>
                      {activeMeta.label}
                    </span>
                    <button
                      type="button"
                      data-testid="toggle-active-day-open"
                      onClick={() => updateDayField(activeDay, { enabled: !dayData.enabled })}
                      style={{
                        padding: '3px 10px', borderRadius: 999, border: 'none', cursor: 'pointer',
                        fontSize: '0.7rem', fontWeight: 800,
                        background: dayData.enabled ? '#16A34A' : '#94A3B8',
                        color: '#FFFFFF'
                      }}
                    >
                      {dayData.enabled ? '● OPEN' : '○ DAY OFF'}
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => copyDayTo(activeDay, ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'])}
                      style={{
                        padding: '4px 9px', borderRadius: 6, border: '1px solid #FDBA74',
                        background: '#FFF7ED', color: '#C2410C', fontSize: '0.7rem', fontWeight: 700,
                        cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4
                      }}
                    >
                      <Copy size={11} /> Copy → Mon–Sat
                    </button>
                    <button
                      type="button"
                      onClick={() => copyDayTo(activeDay, ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])}
                      style={{
                        padding: '4px 9px', borderRadius: 6, border: '1px solid #CBD5E1',
                        background: '#FFFFFF', color: '#334155', fontSize: '0.7rem', fontWeight: 700,
                        cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4
                      }}
                    >
                      <Copy size={11} /> Copy → All 7 Days
                    </button>
                  </div>
                </div>

                {!dayData.enabled ? (
                  <div style={{ padding: '20px 14px', textAlign: 'center', color: '#64748B', fontSize: '0.82rem' }}>
                    {activeMeta.label} is marked <strong>Day Off</strong>. Click the toggle above to open slots.
                  </div>
                ) : (
                  <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {/* Morning & Evening Time Pickers */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 10 }}>
                      {/* Morning */}
                      <div style={{
                        padding: '9px 11px', borderRadius: 9,
                        background: dayData.morningEnabled ? '#F0F9FF' : '#F8FAFC',
                        border: `1px solid ${dayData.morningEnabled ? '#BAE6FD' : '#E2E8F0'}`
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.76rem', fontWeight: 800, color: dayData.morningEnabled ? '#0369A1' : '#64748B', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={dayData.morningEnabled}
                              onChange={e => updateDayField(activeDay, { morningEnabled: e.target.checked })}
                              style={{ accentColor: '#0284C7' }}
                            />
                            <Sun size={13} /> Morning (AM)
                          </label>
                          <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#0369A1' }}>{amSlots.length} slots</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <input
                            type="time"
                            disabled={!dayData.morningEnabled}
                            value={dayData.morningStart}
                            onChange={e => updateDayField(activeDay, { morningStart: e.target.value })}
                            style={{ flex: 1, padding: '5px 7px', borderRadius: 6, border: '1px solid #CBD5E1', fontSize: '0.8rem', fontWeight: 700, background: dayData.morningEnabled ? '#FFFFFF' : '#F1F5F9' }}
                          />
                          <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#64748B' }}>to</span>
                          <input
                            type="time"
                            disabled={!dayData.morningEnabled}
                            value={dayData.morningEnd}
                            onChange={e => updateDayField(activeDay, { morningEnd: e.target.value })}
                            style={{ flex: 1, padding: '5px 7px', borderRadius: 6, border: '1px solid #CBD5E1', fontSize: '0.8rem', fontWeight: 700, background: dayData.morningEnabled ? '#FFFFFF' : '#F1F5F9' }}
                          />
                        </div>
                      </div>

                      {/* Evening */}
                      <div style={{
                        padding: '9px 11px', borderRadius: 9,
                        background: dayData.eveningEnabled ? '#FFF7ED' : '#F8FAFC',
                        border: `1px solid ${dayData.eveningEnabled ? '#FED7AA' : '#E2E8F0'}`
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.76rem', fontWeight: 800, color: dayData.eveningEnabled ? '#C2410C' : '#64748B', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={dayData.eveningEnabled}
                              onChange={e => updateDayField(activeDay, { eveningEnabled: e.target.checked })}
                              style={{ accentColor: '#EA580C' }}
                            />
                            <Moon size={13} /> Evening (PM)
                          </label>
                          <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#C2410C' }}>{pmSlots.length} slots</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <input
                            type="time"
                            disabled={!dayData.eveningEnabled}
                            value={dayData.eveningStart}
                            onChange={e => updateDayField(activeDay, { eveningStart: e.target.value })}
                            style={{ flex: 1, padding: '5px 7px', borderRadius: 6, border: '1px solid #CBD5E1', fontSize: '0.8rem', fontWeight: 700, background: dayData.eveningEnabled ? '#FFFFFF' : '#F1F5F9' }}
                          />
                          <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#64748B' }}>to</span>
                          <input
                            type="time"
                            disabled={!dayData.eveningEnabled}
                            value={dayData.eveningEnd}
                            onChange={e => updateDayField(activeDay, { eveningEnd: e.target.value })}
                            style={{ flex: 1, padding: '5px 7px', borderRadius: 6, border: '1px solid #CBD5E1', fontSize: '0.8rem', fontWeight: 700, background: dayData.eveningEnabled ? '#FFFFFF' : '#F1F5F9' }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* All Live Generated Time Slots for Selected Day */}
                    <div style={{ padding: '10px 12px', borderRadius: 9, background: '#FAFBFD', border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                        <span style={{ fontSize: '0.74rem', fontWeight: 900, color: '#0F172A' }}>
                          {activeMeta.label} Time Slots ({totalDaySlots} slots • every {draftSlotMins} min)
                        </span>
                        <span style={{ fontSize: '0.71rem', color: '#64748B', fontWeight: 600 }}>
                          {describeDayShifts(dayData)}
                        </span>
                      </div>

                      {amSlots.length > 0 && (
                        <div>
                          <div style={{ fontSize: '0.67rem', fontWeight: 800, color: '#0369A1', marginBottom: 4 }}>
                            Morning ({amSlots.length}): {formatTime12h(dayData.morningStart)} – {formatTime12h(dayData.morningEnd)}
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                            {amSlots.map(s => (
                              <span key={`am-${activeDay}-${s}`} style={{
                                fontSize: '0.69rem', fontWeight: 700, padding: '2px 7px', borderRadius: 5,
                                background: '#FFFFFF', color: '#0C4A6E', border: '1px solid #BAE6FD'
                              }}>
                                {formatTime12h(s)}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {pmSlots.length > 0 && (
                        <div>
                          <div style={{ fontSize: '0.67rem', fontWeight: 800, color: '#C2410C', marginBottom: 4 }}>
                            Evening ({pmSlots.length}): {formatTime12h(dayData.eveningStart)} – {formatTime12h(dayData.eveningEnd)}
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                            {pmSlots.map(s => (
                              <span key={`pm-${activeDay}-${s}`} style={{
                                fontSize: '0.69rem', fontWeight: 700, padding: '2px 7px', borderRadius: 5,
                                background: '#FFFFFF', color: '#9A3412', border: '1px solid #FED7AA'
                              }}>
                                {formatTime12h(s)}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Compact 7-Day Schedule Summary Table */}
              <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                  <thead>
                    <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', color: '#64748B', fontSize: '0.67rem', textTransform: 'uppercase' }}>
                      <th style={{ padding: '7px 12px', textAlign: 'left' }}>Day</th>
                      <th style={{ padding: '7px 10px', textAlign: 'left' }}>Morning (AM)</th>
                      <th style={{ padding: '7px 10px', textAlign: 'left' }}>Evening (PM)</th>
                      <th style={{ padding: '7px 12px', textAlign: 'right' }}>Slots</th>
                    </tr>
                  </thead>
                  <tbody>
                    {WEEK_DAYS.map(wd => {
                      const d = draftSchedule[wd.key];
                      const cnt = generateDaySlots(d, draftSlotMins).length;
                      const isSel = activeDay === wd.key;
                      return (
                        <tr
                          key={`row-${wd.key}`}
                          onClick={() => setActiveDay(wd.key)}
                          style={{
                            cursor: 'pointer',
                            borderBottom: '1px solid #F1F5F9',
                            background: isSel ? '#FFF7ED' : (d.enabled ? '#FFFFFF' : '#F8FAFC')
                          }}
                        >
                          <td style={{ padding: '7px 12px', fontWeight: 800, color: isSel ? '#C2410C' : (d.enabled ? '#0F172A' : '#94A3B8') }}>
                            {wd.label}
                          </td>
                          <td style={{ padding: '7px 10px', fontWeight: 600, color: d.enabled && d.morningEnabled ? '#0369A1' : '#94A3B8' }}>
                            {d.enabled && d.morningEnabled
                              ? `${formatTime12h(d.morningStart)} – ${formatTime12h(d.morningEnd)}`
                              : 'Off'}
                          </td>
                          <td style={{ padding: '7px 10px', fontWeight: 600, color: d.enabled && d.eveningEnabled ? '#C2410C' : '#94A3B8' }}>
                            {d.enabled && d.eveningEnabled
                              ? `${formatTime12h(d.eveningStart)} – ${formatTime12h(d.eveningEnd)}`
                              : 'Off'}
                          </td>
                          <td style={{ padding: '7px 12px', textAlign: 'right', fontWeight: 800, color: cnt > 0 ? '#047857' : '#94A3B8' }}>
                            {d.enabled ? `${cnt} slots` : 'Day Off'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

            </div>
          </div>
        ) : (
          <div style={{
            background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 12,
            padding: '48px 20px', textAlign: 'center', color: '#64748B'
          }}>
            Select a doctor from the list or click <strong>Add Doctor</strong>.
          </div>
        )}
      </div>

      {/* ============================================================ */}
      {/* ADD / EDIT DOCTOR MODAL (CLEAN ESSENTIAL FIELDS ONLY)        */}
      {/* ============================================================ */}
      {isFormOpen && (
        <div
          data-testid="doctor-add-edit-modal"
          onClick={() => setIsFormOpen(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 1060,
            background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(2px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: '#FFFFFF', borderRadius: 14, width: '100%', maxWidth: 540,
              maxHeight: '92vh', overflowY: 'auto', padding: 20,
              boxShadow: '0 20px 50px rgba(15,23,42,0.22)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 12, marginBottom: 14, borderBottom: '1px solid #E2E8F0' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900, color: '#0F172A' }}>
                {editingDoctor ? `Edit ${editingDoctor.name}` : 'Add New Doctor'}
              </h3>
              <button type="button" onClick={() => setIsFormOpen(false)} style={{ background: 'none', border: 'none', color: '#64748B', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveDoctor} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>Doctor Name *</label>
                  <input
                    data-testid="doctor-input-name"
                    type="text"
                    required
                    value={form.name}
                    onChange={e => setForm({ ...form, name: e.target.value })}
                    placeholder="Dr. Rajesh Patel"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 7, border: '1px solid #CBD5E1', fontSize: '0.85rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>Speciality *</label>
                  <input
                    data-testid="doctor-input-specialty"
                    type="text"
                    required
                    value={form.specialization}
                    onChange={e => setForm({ ...form, specialization: e.target.value })}
                    placeholder="Dermatology"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 7, border: '1px solid #CBD5E1', fontSize: '0.85rem' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>Qualification</label>
                  <input
                    data-testid="doctor-input-qualification"
                    type="text"
                    value={form.qualification}
                    onChange={e => setForm({ ...form, qualification: e.target.value })}
                    placeholder="MBBS, MD"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 7, border: '1px solid #CBD5E1', fontSize: '0.85rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>Reg #</label>
                  <input
                    data-testid="doctor-input-reg"
                    type="text"
                    value={form.registrationNumber}
                    onChange={e => setForm({ ...form, registrationNumber: e.target.value })}
                    placeholder="G-48291"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 7, border: '1px solid #CBD5E1', fontSize: '0.85rem' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>Phone</label>
                  <input
                    data-testid="doctor-input-phone"
                    type="text"
                    value={form.phone}
                    onChange={e => setForm({ ...form, phone: e.target.value })}
                    placeholder="+91 98251 00001"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 7, border: '1px solid #CBD5E1', fontSize: '0.85rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>Email</label>
                  <input
                    data-testid="doctor-input-email"
                    type="email"
                    value={form.email}
                    onChange={e => setForm({ ...form, email: e.target.value })}
                    placeholder="doctor@clinic.com"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 7, border: '1px solid #CBD5E1', fontSize: '0.85rem' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>OPD Cabin / Room</label>
                  <input
                    data-testid="doctor-input-room"
                    type="text"
                    value={form.room}
                    onChange={e => setForm({ ...form, room: e.target.value })}
                    placeholder="Cabin 1 (Room 101)"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 7, border: '1px solid #CBD5E1', fontSize: '0.85rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>Status</label>
                  <select
                    value={form.status}
                    onChange={e => setForm({ ...form, status: e.target.value as 'ACTIVE' | 'ON_LEAVE' })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 7, border: '1px solid #CBD5E1', fontSize: '0.85rem', background: '#FFFFFF' }}
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="ON_LEAVE">On Leave</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>OPD Fee (₹) *</label>
                  <input
                    data-testid="doctor-input-fee"
                    type="number"
                    required
                    min="0"
                    step="50"
                    value={form.consultationFee}
                    onChange={e => setForm({ ...form, consultationFee: Number(e.target.value) || 0 })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 7, border: '1px solid #CBD5E1', fontSize: '0.86rem', fontWeight: 800 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>Follow-Up (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={form.followUpFee}
                    onChange={e => setForm({ ...form, followUpFee: Number(e.target.value) || 0 })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 7, border: '1px solid #CBD5E1', fontSize: '0.86rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>Free Grace (Days)</label>
                  <input
                    type="number"
                    min="0"
                    max="60"
                    value={form.followUpValidityDays}
                    onChange={e => setForm({ ...form, followUpValidityDays: Number(e.target.value) || 0 })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 7, border: '1px solid #CBD5E1', fontSize: '0.86rem' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  style={{ padding: '8px 16px', borderRadius: 8, background: '#F1F5F9', border: 'none', color: '#475569', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  data-testid="doctor-save-submit-btn"
                  type="submit"
                  disabled={savingProfile}
                  style={{ padding: '8px 18px', borderRadius: 8, background: '#4338CA', border: 'none', color: '#FFFFFF', fontWeight: 800, fontSize: '0.82rem', cursor: 'pointer' }}
                >
                  {savingProfile ? 'Saving...' : editingDoctor ? 'Save Changes' : 'Add Doctor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* DELETE CONFIRMATION MODAL                                    */}
      {/* ============================================================ */}
      {deleteTarget && (
        <div
          data-testid="doctor-delete-modal"
          onClick={() => setDeleteTarget(null)}
          style={{
            position: 'fixed', inset: 0, zIndex: 1070,
            background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(2px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: '#FFFFFF', borderRadius: 14, maxWidth: 400, width: '100%',
              padding: 20, textAlign: 'center', boxShadow: '0 20px 50px rgba(15,23,42,0.22)'
            }}
          >
            <div style={{ width: 44, height: 44, borderRadius: '50%', background: '#FEF2F2', color: '#DC2626', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px' }}>
              <AlertTriangle size={22} />
            </div>
            <h3 style={{ margin: '0 0 6px', fontSize: '1rem', fontWeight: 900, color: '#0F172A' }}>
              Remove {deleteTarget.name}?
            </h3>
            <p style={{ margin: '0 0 16px', fontSize: '0.82rem', color: '#64748B' }}>
              This will remove the doctor from Admin and Book Appointment.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                style={{ padding: '8px 16px', borderRadius: 8, background: '#F1F5F9', border: 'none', color: '#475569', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                data-testid="confirm-delete-doctor-btn"
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                style={{ padding: '8px 16px', borderRadius: 8, background: '#DC2626', border: 'none', color: '#FFFFFF', fontWeight: 800, fontSize: '0.82rem', cursor: 'pointer' }}
              >
                {deleting ? 'Removing...' : 'Remove'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
