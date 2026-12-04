'use client';
import { useState, useMemo, useEffect } from 'react';
import {
  Stethoscope, Plus, Search, CheckCircle2,
  Clock, Building, Edit2, Trash2, X, Shield,
  Phone, Mail, Award, LayoutGrid, List, Download,
  Tag, Copy, ChevronRight, ChevronDown, ChevronUp, Calendar, DollarSign, AlertTriangle, Sun, Moon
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
import Pagination from '@/components/Pagination';

export default function AdminDoctorsPage() {
  const {
    doctors,
    addDoctor,
    updateDoctor,
    updateConsultationFee,
    toggleDoctorStatus,
    deleteDoctor
  } = useDoctorStore();

  const { addNotification } = useUIStore();

  // Search, Filter & View state — Default to clean LIST view
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'NAME' | 'FEE_DESC' | 'FEE_ASC' | 'SPECIALTY'>('NAME');
  const [viewMode, setViewMode] = useState<'LIST' | 'CARDS'>('LIST');
  const [actionToast, setActionToast] = useState<{ message: string; type: 'success' | 'info' } | null>(null);

  // Selected doctor for Click-to-View Details Slide-Over Panel
  const [detailDoctorId, setDetailDoctorId] = useState<string | null>(null);
  const [activeDrawerDay, setActiveDrawerDay] = useState<DayKey>('mon');
  const [activeTimingDay, setActiveTimingDay] = useState<DayKey>('mon');

  // Modals state
  const [isAddEditModalOpen, setIsAddEditModalOpen] = useState(false);
  const [editingDoctor, setEditingDoctor] = useState<Doctor | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [isFeeModalOpen, setIsFeeModalOpen] = useState(false);
  const [feeDoctor, setFeeDoctor] = useState<Doctor | null>(null);
  const [savingFee, setSavingFee] = useState(false);
  const [feeForm, setFeeForm] = useState({
    consultationFee: 500,
    followUpFee: 300,
    emergencyFee: 800,
    teleconsultationFee: 450,
    followUpValidityDays: 7
  });

  // Day-Wise Timings Modal state
  const [isTimingModalOpen, setIsTimingModalOpen] = useState(false);
  const [timingDoctor, setTimingDoctor] = useState<Doctor | null>(null);
  const [timingSlotDuration, setTimingSlotDuration] = useState<number>(15);
  const [timingSchedule, setTimingSchedule] = useState<WeeklySchedule>(() => cloneWeeklySchedule());
  const [savingTimings, setSavingTimings] = useState(false);

  // Clean in-app Delete Confirmation Modal state
  const [deleteTarget, setDeleteTarget] = useState<Doctor | null>(null);
  const [deletingDoctor, setDeletingDoctor] = useState(false);

  // Helper to apply authoritative doctor list to both Doctor & Queue stores
  const syncDoctorsToStores = (nextDoctors: Doctor[]) => {
    useDoctorStore.setState({ doctors: nextDoctors });
    useQueueStore.setState(state => ({ ...state, doctors: nextDoctors }));
  };

  const showToast = (message: string, type: 'success' | 'info' = 'success') => {
    setActionToast({ message, type });
    setTimeout(() => {
      setActionToast(prev => (prev?.message === message ? null : prev));
    }, 4500);
  };

  // Hydrate server-persisted doctors directory & day-wise schedules on load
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

  // Always derive live selected detail doctor from store so edits/fees/timings reflect instantly
  const detailDoctor = useMemo(
    () => (detailDoctorId ? doctors.find(d => d.id === detailDoctorId) || null : null),
    [detailDoctorId, doctors]
  );

  // Full Profile Form state (includes Phone, Email, Free Grace Days & full Slot Durations)
  const [profileForm, setProfileForm] = useState({
    name: '',
    specialization: 'Internal & General Medicine',
    qualification: 'MBBS, MD',
    registrationNumber: 'G-10001',
    email: '',
    phone: '',
    room: 'Cabin 1 (Room 101)',
    schedule: 'Mon–Sat: 09:00 AM – 01:00 PM & 02:00 PM – 08:30 PM',
    slotDurationMins: 15,
    consultationFee: 500,
    followUpFee: 300,
    emergencyFee: 800,
    teleconsultationFee: 450,
    followUpValidityDays: 7,
    status: 'ACTIVE' as 'ACTIVE' | 'ON_LEAVE'
  });

  // Unique specialities for filter
  const specialitiesList = useMemo(() => {
    const set = new Set<string>();
    doctors.forEach(d => { if (d.specialization) set.add(d.specialization); });
    return Array.from(set);
  }, [doctors]);

  // Governance KPIs
  const activeCount = useMemo(() => doctors.filter(d => d.status === 'ACTIVE').length, [doctors]);
  const avgFee = useMemo(() => {
    if (doctors.length === 0) return 0;
    const sum = doctors.reduce((acc, d) => acc + (d.consultationFee || 0), 0);
    return Math.round(sum / doctors.length);
  }, [doctors]);
  const avgFollowUpFee = useMemo(() => {
    if (doctors.length === 0) return 0;
    const sum = doctors.reduce((acc, d) => acc + (d.followUpFee || 0), 0);
    return Math.round(sum / doctors.length);
  }, [doctors]);
  const minFee = useMemo(
    () => (doctors.length > 0 ? Math.min(...doctors.map(d => d.consultationFee || 500)) : 0),
    [doctors]
  );
  const maxFee = useMemo(
    () => (doctors.length > 0 ? Math.max(...doctors.map(d => d.consultationFee || 500)) : 0),
    [doctors]
  );

  // Filtered & Sorted doctors
  const filteredDoctors = useMemo(() => {
    return doctors.filter(doc => {
      const q = searchTerm.toLowerCase().trim();
      const matchSearch = !q ||
        doc.name.toLowerCase().includes(q) ||
        doc.specialization.toLowerCase().includes(q) ||
        (doc.room || '').toLowerCase().includes(q) ||
        (doc.qualification || '').toLowerCase().includes(q) ||
        (doc.registrationNumber || '').toLowerCase().includes(q) ||
        (doc.phone || '').toLowerCase().includes(q) ||
        (doc.email || '').toLowerCase().includes(q);

      const matchSpecialty = selectedSpecialty === 'ALL' || doc.specialization === selectedSpecialty;
      const matchStatus = selectedStatus === 'ALL' || doc.status === selectedStatus;

      return matchSearch && matchSpecialty && matchStatus;
    }).sort((a, b) => {
      if (sortBy === 'NAME') return a.name.localeCompare(b.name);
      if (sortBy === 'FEE_DESC') return (b.consultationFee || 0) - (a.consultationFee || 0);
      if (sortBy === 'FEE_ASC') return (a.consultationFee || 0) - (b.consultationFee || 0);
      if (sortBy === 'SPECIALTY') return a.specialization.localeCompare(b.specialization);
      return 0;
    });
  }, [doctors, searchTerm, selectedSpecialty, selectedStatus, sortBy]);

  const [doctorPage, setDoctorPage] = useState(1);
  const [doctorPageSize, setDoctorPageSize] = useState(10);

  useEffect(() => {
    setDoctorPage(1);
  }, [searchTerm, selectedSpecialty, selectedStatus, sortBy]);

  const paginatedDoctors = useMemo(() => {
    const start = (doctorPage - 1) * doctorPageSize;
    return filteredDoctors.slice(start, start + doctorPageSize);
  }, [filteredDoctors, doctorPage, doctorPageSize]);

  // Open Add Doctor Modal
  const handleOpenAdd = () => {
    setEditingDoctor(null);
    const defaultWs = cloneWeeklySchedule();
    setProfileForm({
      name: '',
      specialization: 'Internal & General Medicine',
      qualification: 'MBBS, MD',
      registrationNumber: '',
      email: '',
      phone: '',
      room: `Cabin ${doctors.length + 1} (Room ${101 + doctors.length})`,
      schedule: summarizeWeeklySchedule(defaultWs),
      slotDurationMins: 15,
      consultationFee: 500,
      followUpFee: 300,
      emergencyFee: 800,
      teleconsultationFee: 450,
      followUpValidityDays: 7,
      status: 'ACTIVE'
    });
    setIsAddEditModalOpen(true);
  };

  // Open Edit Doctor Modal
  const handleOpenEdit = (doc: Doctor) => {
    setEditingDoctor(doc);
    setProfileForm({
      name: doc.name,
      specialization: doc.specialization,
      qualification: doc.qualification || '',
      registrationNumber: doc.registrationNumber || '',
      email: doc.email || '',
      phone: doc.phone || '',
      room: doc.room || 'Cabin 1 (Room 101)',
      schedule: doc.schedule || summarizeWeeklySchedule(cloneWeeklySchedule(doc.weeklySchedule)),
      slotDurationMins: doc.slotDurationMins || 15,
      consultationFee: doc.consultationFee ?? 500,
      followUpFee: doc.followUpFee ?? 300,
      emergencyFee: doc.emergencyFee ?? 800,
      teleconsultationFee: doc.teleconsultationFee ?? 450,
      followUpValidityDays: doc.followUpValidityDays ?? 7,
      status: (doc.status as 'ACTIVE' | 'ON_LEAVE') || 'ACTIVE'
    });
    setIsAddEditModalOpen(true);
  };

  // Save Add / Edit Profile (persists to /api/doctors + both stores)
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = profileForm.name.trim();
    if (!cleanName) return;
    setSavingProfile(true);

    try {
      if (editingDoctor) {
        const payload = {
          ...profileForm,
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
        const msg = `${cleanName} profile and fees updated successfully.`;
        showToast(msg, 'success');
        addNotification({ type: 'success', message: msg });
      } else {
        const defaultWs = cloneWeeklySchedule();
        const payload = {
          ...profileForm,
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
          if (data.doctor?.id) setDetailDoctorId(data.doctor.id);
        } else {
          const localDoc = addDoctor(payload);
          setDetailDoctorId(localDoc.id);
        }
        const msg = `${cleanName} added to roster (OPD Fee ₹${profileForm.consultationFee}).`;
        showToast(msg, 'success');
        addNotification({ type: 'success', message: msg });
      }
      setIsAddEditModalOpen(false);
    } finally {
      setSavingProfile(false);
    }
  };

  // Open Dedicated Quick Fee Decider Modal
  const handleOpenFeeModal = (doc: Doctor) => {
    setFeeDoctor(doc);
    setFeeForm({
      consultationFee: doc.consultationFee ?? 500,
      followUpFee: doc.followUpFee ?? 300,
      emergencyFee: doc.emergencyFee ?? 800,
      teleconsultationFee: doc.teleconsultationFee ?? 450,
      followUpValidityDays: doc.followUpValidityDays ?? 7
    });
    setIsFeeModalOpen(true);
  };

  // Commit Consultation Fee Update (persists to /api/doctors)
  const handleSaveFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feeDoctor) return;
    setSavingFee(true);
    try {
      updateConsultationFee(feeDoctor.id, feeForm);
      const res = await fetch('/api/doctors', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: feeDoctor.id, ...feeForm }),
      });
      const data = await res.json().catch(() => null);
      if (data?.success && Array.isArray(data.doctors)) {
        syncDoctorsToStores(data.doctors);
      }
      const msg = `Consultation fees for ${feeDoctor.name} updated: First Visit ₹${feeForm.consultationFee}, Review ₹${feeForm.followUpFee}.`;
      showToast(msg, 'success');
      addNotification({ type: 'success', message: msg });
      setIsFeeModalOpen(false);
    } finally {
      setSavingFee(false);
    }
  };

  // Toggle Doctor Status Handler (persists to /api/doctors)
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
      // keep optimistic store state
    }
    const msg = `${doc.name} status updated to ${nextStatus === 'ACTIVE' ? 'Active on Duty' : 'On Leave'}.`;
    showToast(msg, 'info');
    addNotification({ type: 'info', message: msg });
  };

  // Day-Wise Timings Modal handlers
  const handleOpenTimingModal = (doc: Doctor) => {
    setTimingDoctor(doc);
    setTimingSlotDuration(doc.slotDurationMins || 15);
    setTimingSchedule(cloneWeeklySchedule(doc.weeklySchedule));
    setActiveTimingDay('mon');
    setIsTimingModalOpen(true);
  };

  const updateDayScheduleField = (day: DayKey, patch: Partial<DaySchedule>) => {
    setTimingSchedule(prev => ({
      ...prev,
      [day]: { ...prev[day], ...patch },
    }));
  };

  const copyDayToTargets = (sourceDay: DayKey, targetDays: DayKey[]) => {
    setTimingSchedule(prev => {
      const next = { ...prev };
      for (const d of targetDays) {
        next[d] = { ...prev[sourceDay] };
      }
      return next;
    });
  };

  const handleSaveTimings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!timingDoctor) return;
    setSavingTimings(true);
    const summary = summarizeWeeklySchedule(timingSchedule);
    try {
      updateDoctor(timingDoctor.id, {
        slotDurationMins: timingSlotDuration,
        weeklySchedule: timingSchedule,
        schedule: summary,
      });
      const [docRes] = await Promise.all([
        fetch('/api/doctors', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: timingDoctor.id,
            slotDurationMins: timingSlotDuration,
            weeklySchedule: timingSchedule,
            schedule: summary,
          }),
        }),
        fetch('/api/doctor-schedules', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            doctorId: timingDoctor.id,
            slotDurationMins: timingSlotDuration,
            weeklySchedule: timingSchedule,
            schedule: summary,
          }),
        }),
      ]);
      const data = await docRes.json().catch(() => null);
      if (data?.success && Array.isArray(data.doctors)) {
        syncDoctorsToStores(data.doctors);
      }
      addNotification({
        type: 'success',
        message: `Day-wise OPD timings saved for ${timingDoctor.name} (${timingSlotDuration} min slots).`,
      });
      showToast(`Saved day-wise timings for ${timingDoctor.name}. Book Appointment slots updated live!`, 'success');
      setIsTimingModalOpen(false);
    } finally {
      setSavingTimings(false);
    }
  };

  // Delete Doctor (in-app confirmation modal + server persistence)
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeletingDoctor(true);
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
      if (detailDoctorId === target.id) {
        setDetailDoctorId(null);
      }
      const msg = `${target.name} removed from the clinical roster.`;
      showToast(msg, 'info');
      addNotification({ type: 'warning', message: msg });
      setDeleteTarget(null);
    } finally {
      setDeletingDoctor(false);
    }
  };

  // Export tariff sheet to CSV
  const handleExportCSV = () => {
    const headers = [
      'Doctor Name', 'Speciality', 'Qualification', 'Reg #', 'Phone', 'Email',
      'Room', 'First Consultation Fee', 'Follow-up Fee', 'Emergency Fee',
      'Teleconsult Fee', 'Follow-up Grace (Days)', 'Slot Mins', 'Status'
    ];
    const rows = doctors.map(d => [
      `"${d.name}"`,
      `"${d.specialization}"`,
      `"${d.qualification || ''}"`,
      `"${d.registrationNumber || ''}"`,
      `"${d.phone || ''}"`,
      `"${d.email || ''}"`,
      `"${d.room || ''}"`,
      d.consultationFee,
      d.followUpFee || 0,
      d.emergencyFee || 0,
      d.teleconsultationFee || 0,
      d.followUpValidityDays || 7,
      d.slotDurationMins || 15,
      `"${d.status}"`
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `MedFlow_Doctor_Roster_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    addNotification({ type: 'info', message: 'Doctor roster exported to CSV.' });
  };

  return (
    <div style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>

      {/* ============================================================ */}
      {/* 1. HEADER & ACTIONS                                          */}
      {/* ============================================================ */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14, marginBottom: 18 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#4338ca', background: '#EEF2FF', padding: '3px 9px', borderRadius: 4, border: '1px solid #C7D2FE' }}>
              Physician Workforce &amp; OPD Roster
            </span>
            <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
              • Click any doctor row to inspect full details, fees &amp; timings
            </span>
          </div>
          <h1 style={{ fontSize: 'clamp(1.25rem, 2.2vw, 1.6rem)', fontWeight: 900, color: '#0f172a', margin: 0, letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: 10 }}>
            <Stethoscope size={24} color="#6366f1" /> Doctor Management &amp; OPD Timings
          </h1>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            onClick={handleExportCSV}
            title="Export Doctor Roster CSV"
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px',
              borderRadius: 8, background: '#f8fafc', color: '#334155', border: '1px solid #cbd5e1',
              fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer'
            }}
          >
            <Download size={15} /> Export CSV
          </button>

          <button
            data-testid="add-doctor-btn"
            onClick={handleOpenAdd}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 16px',
              borderRadius: 8, background: '#4338ca', color: '#ffffff', border: 'none',
              fontWeight: 800, fontSize: '0.84rem', cursor: 'pointer',
              boxShadow: '0 2px 6px rgba(67, 56, 202, 0.25)'
            }}
          >
            <Plus size={16} /> Add Doctor
          </button>
        </div>
      </div>

      {/* Action Toast Alert Banner */}
      {actionToast && (
        <div style={{
          background: actionToast.type === 'success' ? '#ecfdf5' : '#eff6ff',
          color: actionToast.type === 'success' ? '#065f46' : '#1e40af',
          border: `1px solid ${actionToast.type === 'success' ? '#a7f3d0' : '#bfdbfe'}`,
          padding: '10px 14px',
          borderRadius: 8,
          marginBottom: 14,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '0.84rem',
          fontWeight: 700,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={18} color={actionToast.type === 'success' ? '#059669' : '#3b82f6'} />
            <span>{actionToast.message}</span>
          </div>
          <button
            onClick={() => setActionToast(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* ============================================================ */}
      {/* 2. COMPACT KPI SUMMARY STRIP                                 */}
      {/* ============================================================ */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12, marginBottom: 16 }}>
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 800, textTransform: 'uppercase' }}>Active Roster</span>
            <Stethoscope size={15} color="#16a34a" />
          </div>
          <div style={{ fontSize: '1.3rem', fontWeight: 900, color: '#0f172a', marginTop: 4 }}>
            {activeCount} <span style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>/ {doctors.length}</span>
          </div>
          <div style={{ fontSize: '0.7rem', color: '#15803d', fontWeight: 600 }}>
            {doctors.length - activeCount} On Leave
          </div>
        </div>

        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.7rem', color: '#059669', fontWeight: 800, textTransform: 'uppercase' }}>Avg OPD Fee</span>
            <DollarSign size={15} color="#059669" />
          </div>
          <div style={{ fontSize: '1.3rem', fontWeight: 900, color: '#0f172a', marginTop: 4 }}>₹{avgFee}</div>
          <div style={{ fontSize: '0.7rem', color: '#64748b' }}>Range: ₹{minFee} – ₹{maxFee}</div>
        </div>

        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.7rem', color: '#0284c7', fontWeight: 800, textTransform: 'uppercase' }}>Avg Follow-Up</span>
            <Tag size={15} color="#0284c7" />
          </div>
          <div style={{ fontSize: '1.3rem', fontWeight: 900, color: '#0f172a', marginTop: 4 }}>₹{avgFollowUpFee}</div>
          <div style={{ fontSize: '0.7rem', color: '#0369a1', fontWeight: 600 }}>Review Consultation</div>
        </div>

        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.7rem', color: '#6366f1', fontWeight: 800, textTransform: 'uppercase' }}>Specialities</span>
            <Award size={15} color="#6366f1" />
          </div>
          <div style={{ fontSize: '1.3rem', fontWeight: 900, color: '#0f172a', marginTop: 4 }}>{specialitiesList.length}</div>
          <div style={{ fontSize: '0.7rem', color: '#64748b' }}>Clinical Departments</div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 3. FILTER, SEARCH & VIEW MODE BAR                            */}
      {/* ============================================================ */}
      <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 14px', marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          {/* Search Box */}
          <div style={{ flex: '1 1 240px', minWidth: 'min(100%, 240px)', position: 'relative' }}>
            <Search size={15} color="#94a3b8" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              placeholder="Search Doctor Name, Speciality, Cabin, Phone, Email or Reg #..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: '100%', padding: '8px 12px 8px 34px', borderRadius: 6,
                border: '1px solid #cbd5e1', fontSize: '0.84rem', background: '#fafbfc'
              }}
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              value={selectedSpecialty}
              onChange={(e) => setSelectedSpecialty(e.target.value)}
              style={{ padding: '7px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.82rem', fontWeight: 600, background: '#ffffff' }}
            >
              <option value="ALL">All Specialities ({doctors.length})</option>
              {specialitiesList.map(sp => (
                <option key={sp} value={sp}>{sp}</option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              style={{ padding: '7px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.82rem', fontWeight: 600, background: '#ffffff' }}
            >
              <option value="NAME">Sort: Name (A–Z)</option>
              <option value="FEE_DESC">Sort: Fee (High → Low)</option>
              <option value="FEE_ASC">Sort: Fee (Low → High)</option>
              <option value="SPECIALTY">Sort: Speciality</option>
            </select>
          </div>
        </div>

        {/* Row 2: Status Filter Chips & List/Cards View Switcher */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginTop: 10, paddingTop: 10, borderTop: '1px solid #f1f5f9' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {[
              { id: 'ALL', label: 'All Doctors', count: doctors.length },
              { id: 'ACTIVE', label: 'Active', count: activeCount, color: '#15803d', bg: '#dcfce7' },
              { id: 'ON_LEAVE', label: 'On Leave', count: doctors.length - activeCount, color: '#b45309', bg: '#fef3c7' }
            ].map(st => {
              const isSelected = selectedStatus === st.id;
              return (
                <button
                  key={st.id}
                  onClick={() => setSelectedStatus(st.id)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 5, padding: '3px 10px',
                    borderRadius: 14, fontSize: '0.72rem', fontWeight: 800,
                    border: `1px solid ${isSelected ? (st.color || '#4338ca') : '#cbd5e1'}`,
                    background: isSelected ? (st.bg || '#EEF2FF') : '#ffffff',
                    color: isSelected ? (st.color || '#4338ca') : '#64748b',
                    cursor: 'pointer'
                  }}
                >
                  <span>{st.label}</span>
                  <span style={{ fontSize: '0.66rem', padding: '1px 5px', borderRadius: 8, background: isSelected ? '#ffffff' : '#f1f5f9' }}>
                    {st.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
              Showing <strong>{filteredDoctors.length}</strong> of {doctors.length}
            </span>

            <div style={{ display: 'flex', background: '#f1f5f9', borderRadius: 6, padding: 2 }}>
              <button
                data-testid="view-mode-list"
                onClick={() => setViewMode('LIST')}
                title="List View"
                style={{
                  display: 'flex', alignItems: 'center', gap: 4, padding: '4px 10px', borderRadius: 4,
                  border: 'none', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer',
                  background: viewMode === 'LIST' ? '#ffffff' : 'transparent',
                  color: viewMode === 'LIST' ? '#0f172a' : '#64748b',
                  boxShadow: viewMode === 'LIST' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none'
                }}
              >
                <List size={13} /> List View
              </button>
              <button
                data-testid="view-mode-cards"
                onClick={() => setViewMode('CARDS')}
                title="Cards View"
                style={{
                  display: 'flex', alignItems: 'center', gap: 4, padding: '4px 10px', borderRadius: 4,
                  border: 'none', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer',
                  background: viewMode === 'CARDS' ? '#ffffff' : 'transparent',
                  color: viewMode === 'CARDS' ? '#0f172a' : '#64748b',
                  boxShadow: viewMode === 'CARDS' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none'
                }}
              >
                <LayoutGrid size={13} /> Cards
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 4. DOCTORS ROSTER — LIST VIEW (DEFAULT) OR CARDS VIEW        */}
      {/* ============================================================ */}
      {filteredDoctors.length === 0 ? (
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '48px 20px', textAlign: 'center' }}>
          <Stethoscope size={36} color="#cbd5e1" style={{ marginBottom: 10 }} />
          <h3 style={{ margin: '0 0 6px', color: '#0f172a', fontWeight: 800 }}>No matching doctors found</h3>
          <p style={{ margin: '0 0 14px', color: '#64748b', fontSize: '0.84rem' }}>
            Try adjusting your search or filter, or add a new physician to the roster.
          </p>
          <button
            onClick={handleOpenAdd}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 16px',
              borderRadius: 8, background: '#4338ca', color: '#ffffff', border: 'none',
              fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer'
            }}
          >
            <Plus size={15} /> Add Doctor
          </button>
        </div>
      ) : viewMode === 'LIST' ? (

        /* CLEAN LIST-WISE VIEW — Click any row to open full Doctor Details Panel */
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12, overflow: 'hidden', boxShadow: '0 1px 3px rgba(15,23,42,0.04)' }}>
          <div style={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
            <table style={{ minWidth: 920, width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#475569', fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <th style={{ padding: '12px 16px', width: '27%' }}>Doctor</th>
                  <th style={{ padding: '12px 14px', width: '21%' }}>Speciality &amp; Cabin</th>
                  <th style={{ padding: '12px 14px', width: '12%' }}>OPD Fee</th>
                  <th style={{ padding: '12px 14px', width: '18%' }}>Active Days &amp; Slot</th>
                  <th style={{ padding: '12px 14px', width: '9%' }}>Status</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right', width: '13%' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedDoctors.map(doc => {
                  const isActive = doc.status === 'ACTIVE';
                  const isSelected = detailDoctorId === doc.id;
                  const ws = cloneWeeklySchedule(doc.weeklySchedule);

                  return (
                    <tr
                      key={doc.id}
                      data-testid={`doctor-row-${doc.id}`}
                      onClick={() => setDetailDoctorId(doc.id)}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        cursor: 'pointer',
                        background: isSelected ? '#EEF2FF' : '#ffffff',
                        transition: 'background 0.15s ease'
                      }}
                      onMouseEnter={e => {
                        if (!isSelected) e.currentTarget.style.background = '#f8fafc';
                      }}
                      onMouseLeave={e => {
                        if (!isSelected) e.currentTarget.style.background = '#ffffff';
                      }}
                    >
                      {/* Doctor Identity */}
                      <td style={{ padding: '13px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                          <div style={{
                            width: 38, height: 38, borderRadius: 10, flexShrink: 0,
                            background: doc.avatarColor || 'linear-gradient(135deg,#6366F1,#818CF8)',
                            color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontWeight: 900, fontSize: '0.84rem'
                          }}>
                            {doc.initials}
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span>{doc.name}</span>
                              <ChevronRight size={14} color={isSelected ? '#4338ca' : '#94a3b8'} />
                            </div>
                            <div style={{ fontSize: '0.73rem', color: '#64748b', marginTop: 1 }}>
                              {doc.qualification || 'MBBS, MD'}
                              {doc.registrationNumber ? ` • Reg: ${doc.registrationNumber}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Speciality & Cabin */}
                      <td style={{ padding: '13px 14px' }}>
                        <div style={{ fontWeight: 700, color: '#4338ca', fontSize: '0.8rem' }}>{doc.specialization}</div>
                        <div style={{ fontSize: '0.74rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
                          <Building size={12} color="#94a3b8" /> {doc.room || 'Cabin 1'}
                        </div>
                      </td>

                      {/* Consultation Fee */}
                      <td style={{ padding: '13px 14px', whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: 900, color: '#059669', fontSize: '0.95rem' }}>₹{doc.consultationFee}</div>
                        <div style={{ fontSize: '0.7rem', color: '#64748b' }}>Review: ₹{doc.followUpFee ?? 300}</div>
                      </td>

                      {/* Active Days & Slot Duration */}
                      <td style={{ padding: '13px 14px' }}>
                        <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap', marginBottom: 4 }}>
                          {WEEK_DAYS.map(wd => {
                            const open = ws[wd.key]?.enabled;
                            return (
                              <span
                                key={wd.key}
                                style={{
                                  fontSize: '0.62rem', fontWeight: 800, padding: '1px 5px', borderRadius: 4,
                                  background: open ? '#FFF7ED' : '#F1F5F9',
                                  color: open ? '#C2410C' : '#94A3B8',
                                  border: `1px solid ${open ? '#FDBA74' : '#E2E8F0'}`
                                }}
                              >
                                {wd.short}
                              </span>
                            );
                          })}
                        </div>
                        <div style={{ fontSize: '0.71rem', color: '#475569', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
                          <Clock size={11} color="#EA580C" /> {doc.slotDurationMins || 15} min / slot
                        </div>
                      </td>

                      {/* Clickable Status Toggle */}
                      <td style={{ padding: '13px 14px', whiteSpace: 'nowrap' }} onClick={e => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(doc)}
                          title="Click to toggle Active / On Leave"
                          style={{
                            padding: '4px 9px', borderRadius: 999, fontSize: '0.7rem', fontWeight: 800,
                            border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5,
                            background: isActive ? '#DCFCE7' : '#FEF3C7',
                            color: isActive ? '#15803D' : '#B45309'
                          }}
                        >
                          <span style={{ width: 6, height: 6, borderRadius: '50%', background: isActive ? '#16a34a' : '#d97706' }} />
                          {isActive ? 'ACTIVE' : 'ON LEAVE'}
                        </button>
                      </td>

                      {/* Quick Row Actions */}
                      <td style={{ padding: '13px 16px', textAlign: 'right', whiteSpace: 'nowrap' }} onClick={e => e.stopPropagation()}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <button
                            type="button"
                            data-testid={`manage-timings-btn-${doc.id}`}
                            onClick={() => handleOpenTimingModal(doc)}
                            title="Manage Day-Wise Timings"
                            style={{
                              padding: '5px 8px', borderRadius: 6, background: '#FFF7ED', color: '#C2410C',
                              border: '1px solid #FDBA74', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer',
                              display: 'inline-flex', alignItems: 'center', gap: 3
                            }}
                          >
                            <Clock size={12} /> Timings
                          </button>
                          <button
                            type="button"
                            data-testid={`edit-doctor-btn-${doc.id}`}
                            onClick={() => handleOpenEdit(doc)}
                            title="Edit Doctor Profile & Fees"
                            style={{
                              padding: '5px 8px', borderRadius: 6, background: '#f1f5f9', color: '#334155',
                              border: '1px solid #cbd5e1', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer',
                              display: 'inline-flex', alignItems: 'center', gap: 3
                            }}
                          >
                            <Edit2 size={12} /> Edit
                          </button>
                          <button
                            type="button"
                            data-testid={`delete-doctor-btn-${doc.id}`}
                            onClick={() => setDeleteTarget(doc)}
                            title="Remove Doctor"
                            style={{
                              padding: '5px 7px', borderRadius: 6, background: '#FEF2F2', color: '#DC2626',
                              border: '1px solid #FECACA', cursor: 'pointer',
                              display: 'inline-flex', alignItems: 'center'
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div style={{ padding: '9px 16px', background: '#f8fafc', borderTop: '1px solid #e2e8f0', fontSize: '0.74rem', color: '#64748b', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <span>Tip: Click on any doctor row to view full profile, contact info, all 4 fee tiers, and Mon–Sun OPD timings.</span>
            <span style={{ fontWeight: 700, color: '#475569' }}>{filteredDoctors.length} physician{filteredDoctors.length === 1 ? '' : 's'}</span>
          </div>
        </div>

      ) : (

        /* OPTIONAL CARDS VIEW — Also click-to-open details */
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 14 }}>
          {paginatedDoctors.map(doc => {
            const isActive = doc.status === 'ACTIVE';
            const ws = cloneWeeklySchedule(doc.weeklySchedule);
            return (
              <div
                key={doc.id}
                data-testid={`doctor-card-${doc.id}`}
                onClick={() => setDetailDoctorId(doc.id)}
                style={{
                  background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16,
                  cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 12,
                  boxShadow: '0 2px 6px rgba(15,23,42,0.03)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <div style={{
                      width: 42, height: 42, borderRadius: 10, flexShrink: 0,
                      background: doc.avatarColor || 'linear-gradient(135deg,#6366F1,#818CF8)',
                      color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontWeight: 900, fontSize: '0.92rem'
                    }}>
                      {doc.initials}
                    </div>
                    <div>
                      <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.96rem' }}>{doc.name}</div>
                      <div style={{ fontSize: '0.76rem', color: '#4338ca', fontWeight: 700 }}>{doc.specialization}</div>
                      <div style={{ fontSize: '0.7rem', color: '#64748b' }}>{doc.room || 'Cabin 1'} • {doc.slotDurationMins || 15}m</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={e => { e.stopPropagation(); handleToggleStatus(doc); }}
                    style={{
                      padding: '3px 8px', borderRadius: 6, fontSize: '0.68rem', fontWeight: 800,
                      border: 'none', cursor: 'pointer',
                      background: isActive ? '#DCFCE7' : '#FEF3C7',
                      color: isActive ? '#15803D' : '#B45309'
                    }}
                  >
                    {isActive ? 'ACTIVE' : 'ON LEAVE'}
                  </button>
                </div>

                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {WEEK_DAYS.map(wd => {
                    const open = ws[wd.key]?.enabled;
                    return (
                      <span key={wd.key} style={{
                        fontSize: '0.64rem', fontWeight: 800, padding: '2px 6px', borderRadius: 4,
                        background: open ? '#FFF7ED' : '#F1F5F9',
                        color: open ? '#C2410C' : '#94A3B8',
                        border: `1px solid ${open ? '#FDBA74' : '#E2E8F0'}`
                      }}>
                        {wd.short}
                      </span>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTop: '1px solid #f1f5f9' }} onClick={e => e.stopPropagation()}>
                  <div>
                    <span style={{ fontSize: '0.68rem', color: '#64748b', display: 'block' }}>OPD Fee</span>
                    <strong style={{ color: '#059669', fontSize: '1rem' }}>₹{doc.consultationFee}</strong>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      onClick={() => handleOpenTimingModal(doc)}
                      style={{ padding: '5px 9px', borderRadius: 6, background: '#FFF7ED', color: '#C2410C', border: '1px solid #FDBA74', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      Timings
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenFeeModal(doc)}
                      style={{ padding: '5px 9px', borderRadius: 6, background: '#059669', color: '#ffffff', border: 'none', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      Fees
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(doc)}
                      style={{ padding: '5px 9px', borderRadius: 6, background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      Edit
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {filteredDoctors.length > 0 && (
        <Pagination
          currentPage={doctorPage}
          totalItems={filteredDoctors.length}
          pageSize={doctorPageSize}
          onPageChange={setDoctorPage}
          onPageSizeChange={setDoctorPageSize}
          pageSizeOptions={[5, 10, 20]}
          className="mt-4"
        />
      )}

      {/* ============================================================ */}
      {/* DOCTOR DETAILS SLIDE-OVER DRAWER (OPENED ON ROW CLICK)       */}
      {/* ============================================================ */}
      {detailDoctor && (
        <div
          data-testid="doctor-details-drawer"
          role="dialog"
          aria-modal="true"
          aria-label={`Doctor Details — ${detailDoctor.name}`}
          onClick={() => setDetailDoctorId(null)}
          style={{
            position: 'fixed', inset: 0, zIndex: 1040,
            background: 'rgba(15, 23, 42, 0.45)', backdropFilter: 'blur(2px)',
            display: 'flex', justifyContent: 'flex-end'
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: 'min(96vw, 540px)', height: '100vh', background: '#ffffff',
              boxShadow: '-12px 0 36px rgba(15, 23, 42, 0.18)',
              display: 'flex', flexDirection: 'column', overflow: 'hidden'
            }}
          >
            {/* Drawer Header */}
            <div style={{
              padding: '18px 20px', borderBottom: '1px solid #e2e8f0',
              background: 'linear-gradient(135deg, #F8FAFC 0%, #EEF2FF 100%)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{
                  width: 50, height: 50, borderRadius: 12, flexShrink: 0,
                  background: detailDoctor.avatarColor || 'linear-gradient(135deg,#6366F1,#818CF8)',
                  color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 900, fontSize: '1.1rem', boxShadow: '0 4px 10px rgba(67,56,202,0.2)'
                }}>
                  {detailDoctor.initials}
                </div>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 900, color: '#0f172a' }}>
                    {detailDoctor.name}
                  </h2>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#4338ca', marginTop: 2 }}>
                    {detailDoctor.specialization}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: 2 }}>
                    {detailDoctor.qualification || 'MBBS, MD'}
                    {detailDoctor.registrationNumber ? ` • Reg # ${detailDoctor.registrationNumber}` : ''}
                  </div>
                </div>
              </div>

              <button
                type="button"
                aria-label="Close Details"
                onClick={() => setDetailDoctorId(null)}
                style={{
                  background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: 8,
                  padding: 6, color: '#475569', cursor: 'pointer'
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 18 }}>

              {/* Status & Quick Info Bar */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, padding: '10px 14px', borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748b' }}>Duty Status:</span>
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(detailDoctor)}
                    style={{
                      padding: '4px 10px', borderRadius: 999, fontSize: '0.72rem', fontWeight: 800,
                      border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5,
                      background: detailDoctor.status === 'ACTIVE' ? '#DCFCE7' : '#FEF3C7',
                      color: detailDoctor.status === 'ACTIVE' ? '#15803D' : '#B45309'
                    }}
                  >
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: detailDoctor.status === 'ACTIVE' ? '#16a34a' : '#d97706' }} />
                    {detailDoctor.status === 'ACTIVE' ? 'ACTIVE ON DUTY' : 'ON LEAVE'}
                  </button>
                </div>
                <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#334155', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={13} color="#EA580C" /> {detailDoctor.slotDurationMins || 15} min / slot
                </span>
              </div>

              {/* Section A: Cabin & Contact Details */}
              <div>
                <h3 style={{ margin: '0 0 8px', fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#475569' }}>
                  Cabin &amp; Contact Information
                </h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
                  <div style={{ padding: '10px 12px', borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                    <div style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Building size={12} /> OPD Room / Cabin
                    </div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#0f172a', marginTop: 3 }}>
                      {detailDoctor.room || 'Not Assigned'}
                    </div>
                  </div>
                  <div style={{ padding: '10px 12px', borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                    <div style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Shield size={12} /> Medical Council Reg #
                    </div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#0f172a', marginTop: 3 }}>
                      {detailDoctor.registrationNumber || '—'}
                    </div>
                  </div>
                  <div style={{ padding: '10px 12px', borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                    <div style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Phone size={12} /> Phone Number
                    </div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a', marginTop: 3 }}>
                      {detailDoctor.phone || 'Not Provided'}
                    </div>
                  </div>
                  <div style={{ padding: '10px 12px', borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                    <div style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Mail size={12} /> Email Address
                    </div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0f172a', marginTop: 3, wordBreak: 'break-all' }}>
                      {detailDoctor.email || 'Not Provided'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Section B: Consultation Fee Matrix */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <h3 style={{ margin: 0, fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#065f46' }}>
                    Consultation Fees &amp; Tariffs
                  </h3>
                  <button
                    type="button"
                    onClick={() => handleOpenFeeModal(detailDoctor)}
                    style={{
                      padding: '4px 10px', borderRadius: 6, background: '#059669', color: '#ffffff',
                      border: 'none', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer'
                    }}
                  >
                    Decide / Edit Fees
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                  <div style={{ background: '#ecfdf5', padding: '10px 12px', borderRadius: 8, border: '1px solid #a7f3d0' }}>
                    <span style={{ fontSize: '0.66rem', color: '#047857', display: 'block', fontWeight: 800 }}>FIRST VISIT OPD</span>
                    <strong style={{ fontSize: '1.15rem', color: '#065f46' }}>₹{detailDoctor.consultationFee}</strong>
                  </div>
                  <div style={{ background: '#ecfdf5', padding: '10px 12px', borderRadius: 8, border: '1px solid #a7f3d0' }}>
                    <span style={{ fontSize: '0.66rem', color: '#047857', display: 'block', fontWeight: 800 }}>FOLLOW-UP REVIEW</span>
                    <strong style={{ fontSize: '1.15rem', color: '#065f46' }}>₹{detailDoctor.followUpFee ?? 300}</strong>
                    <span style={{ fontSize: '0.66rem', color: '#059669', display: 'block' }}>
                      Free within {detailDoctor.followUpValidityDays ?? 7} days
                    </span>
                  </div>
                  <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                    <span style={{ fontSize: '0.66rem', color: '#475569', display: 'block', fontWeight: 800 }}>EMERGENCY / WALK-IN</span>
                    <strong style={{ fontSize: '1rem', color: '#0f172a' }}>₹{detailDoctor.emergencyFee ?? 800}</strong>
                  </div>
                  <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                    <span style={{ fontSize: '0.66rem', color: '#475569', display: 'block', fontWeight: 800 }}>TELECONSULTATION</span>
                    <strong style={{ fontSize: '1rem', color: '#0f172a' }}>₹{detailDoctor.teleconsultationFee ?? 450}</strong>
                  </div>
                </div>
              </div>

              {/* Section C: Day-Wise OPD Timings (Mon–Sun) — Compact Table + Always-Visible Slots */}
              <div>
                {(() => {
                  const detailWs = cloneWeeklySchedule(detailDoctor.weeklySchedule);
                  const detailSlotMins = detailDoctor.slotDurationMins || 15;
                  const workingDaysCount = WEEK_DAYS.filter(w => detailWs[w.key]?.enabled).length;
                  const weeklyTotalSlots = WEEK_DAYS.reduce(
                    (acc, w) => acc + generateDaySlots(detailWs[w.key], detailSlotMins).length,
                    0
                  );
                  const activeMeta = WEEK_DAYS.find(w => w.key === activeDrawerDay) || WEEK_DAYS[0];
                  const activeDay = detailWs[activeDrawerDay];
                  const activeAmSlots = activeDay.enabled && activeDay.morningEnabled
                    ? generateShiftSlots(activeDay.morningStart, activeDay.morningEnd, detailSlotMins)
                    : [];
                  const activePmSlots = activeDay.enabled && activeDay.eveningEnabled
                    ? generateShiftSlots(activeDay.eveningStart, activeDay.eveningEnd, detailSlotMins)
                    : [];

                  return (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                        <div>
                          <h3 style={{ margin: 0, fontSize: '0.78rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#C2410C', display: 'flex', alignItems: 'center', gap: 5 }}>
                            <Calendar size={13} /> Day-Wise OPD Timings (Mon–Sun)
                          </h3>
                          <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 600, marginTop: 2 }}>
                            {workingDaysCount} Working Days • {weeklyTotalSlots} Slots/Week • {detailSlotMins}m / slot
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenTimingModal(detailDoctor)}
                          style={{
                            padding: '5px 11px', borderRadius: 6, background: '#EA580C', color: '#ffffff',
                            border: 'none', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer',
                            display: 'inline-flex', alignItems: 'center', gap: 4
                          }}
                        >
                          <Clock size={12} /> Edit Timings
                        </button>
                      </div>

                      {/* Compact Clickable 7-Day Table */}
                      <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden', marginBottom: 10 }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.73rem' }}>
                          <thead>
                            <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', color: '#64748B', fontSize: '0.66rem', textTransform: 'uppercase' }}>
                              <th style={{ padding: '6px 10px', textAlign: 'left' }}>Day</th>
                              <th style={{ padding: '6px 8px', textAlign: 'left' }}>Morning (AM)</th>
                              <th style={{ padding: '6px 8px', textAlign: 'left' }}>Evening (PM)</th>
                              <th style={{ padding: '6px 10px', textAlign: 'right' }}>Slots</th>
                            </tr>
                          </thead>
                          <tbody>
                            {WEEK_DAYS.map(wd => {
                              const day = detailWs[wd.key];
                              const slotsCount = generateDaySlots(day, detailSlotMins).length;
                              const isSel = activeDrawerDay === wd.key;
                              return (
                                <tr
                                  key={wd.key}
                                  data-testid={`drawer-day-${wd.key}`}
                                  onClick={() => setActiveDrawerDay(wd.key)}
                                  style={{
                                    cursor: 'pointer',
                                    borderBottom: '1px solid #F1F5F9',
                                    background: isSel ? '#FFF7ED' : (day.enabled ? '#FFFFFF' : '#F8FAFC'),
                                  }}
                                >
                                  <td style={{ padding: '7px 10px', fontWeight: 800, color: isSel ? '#C2410C' : (day.enabled ? '#0F172A' : '#94A3B8'), whiteSpace: 'nowrap' }}>
                                    {wd.short}
                                  </td>
                                  <td style={{ padding: '7px 8px', color: day.enabled && day.morningEnabled ? '#0369A1' : '#94A3B8', fontWeight: 600, whiteSpace: 'nowrap' }}>
                                    {day.enabled && day.morningEnabled
                                      ? `${formatTime12h(day.morningStart)}–${formatTime12h(day.morningEnd)}`
                                      : 'Off'}
                                  </td>
                                  <td style={{ padding: '7px 8px', color: day.enabled && day.eveningEnabled ? '#C2410C' : '#94A3B8', fontWeight: 600, whiteSpace: 'nowrap' }}>
                                    {day.enabled && day.eveningEnabled
                                      ? `${formatTime12h(day.eveningStart)}–${formatTime12h(day.eveningEnd)}`
                                      : 'Off'}
                                  </td>
                                  <td style={{ padding: '7px 10px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                    <span style={{
                                      fontSize: '0.66rem', fontWeight: 800, padding: '2px 7px', borderRadius: 999,
                                      background: slotsCount > 0 ? '#ECFDF5' : '#E2E8F0',
                                      color: slotsCount > 0 ? '#047857' : '#64748B'
                                    }}>
                                      {day.enabled ? `${slotsCount}` : 'Off'}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* All Slots for Selected Day (Always Visible) */}
                      <div style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid #FED7AA', background: '#FFFDFB' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                          <span style={{ fontSize: '0.76rem', fontWeight: 900, color: '#0F172A' }}>
                            {activeMeta.label} — All Available Time Slots
                          </span>
                          <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#C2410C' }}>
                            {activeDay.enabled ? `${activeAmSlots.length + activePmSlots.length} slots` : 'Day Off'}
                          </span>
                        </div>
                        {!activeDay.enabled ? (
                          <div style={{ fontSize: '0.75rem', color: '#94A3B8', fontWeight: 600 }}>
                            Doctor is Off / Closed on {activeMeta.label}.
                          </div>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {activeAmSlots.length > 0 && (
                              <div>
                                <div style={{ fontSize: '0.67rem', fontWeight: 800, color: '#0369A1', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <Sun size={11} /> Morning Slots ({activeAmSlots.length}) • {formatTime12h(activeDay.morningStart)} – {formatTime12h(activeDay.morningEnd)}
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                  {activeAmSlots.map(s => (
                                    <span key={`dr-am-${activeDrawerDay}-${s}`} style={{
                                      fontSize: '0.66rem', fontWeight: 700, padding: '2px 6px', borderRadius: 4,
                                      background: '#F0F9FF', color: '#0C4A6E', border: '1px solid #BAE6FD'
                                    }}>
                                      {formatTime12h(s)}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                            {activePmSlots.length > 0 && (
                              <div>
                                <div style={{ fontSize: '0.67rem', fontWeight: 800, color: '#C2410C', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <Moon size={11} /> Evening Slots ({activePmSlots.length}) • {formatTime12h(activeDay.eveningStart)} – {formatTime12h(activeDay.eveningEnd)}
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                  {activePmSlots.map(s => (
                                    <span key={`dr-pm-${activeDrawerDay}-${s}`} style={{
                                      fontSize: '0.66rem', fontWeight: 700, padding: '2px 6px', borderRadius: 4,
                                      background: '#FFF7ED', color: '#9A3412', border: '1px solid #FED7AA'
                                    }}>
                                      {formatTime12h(s)}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>

            </div>

            {/* Drawer Footer Actions */}
            <div style={{
              padding: '14px 20px', borderTop: '1px solid #e2e8f0', background: '#f8fafc',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap'
            }}>
              <button
                type="button"
                onClick={() => setDeleteTarget(detailDoctor)}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 5, padding: '8px 12px',
                  borderRadius: 8, background: '#FEF2F2', color: '#DC2626', border: '1px solid #FECACA',
                  fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer'
                }}
              >
                <Trash2 size={14} /> Remove
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => handleOpenTimingModal(detailDoctor)}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 5, padding: '8px 12px',
                    borderRadius: 8, background: '#FFF7ED', color: '#C2410C', border: '1px solid #FDBA74',
                    fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer'
                  }}
                >
                  <Clock size={14} /> Timings
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenEdit(detailDoctor)}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 5, padding: '8px 14px',
                    borderRadius: 8, background: '#4338ca', color: '#ffffff', border: 'none',
                    fontSize: '0.78rem', fontWeight: 800, cursor: 'pointer'
                  }}
                >
                  <Edit2 size={14} /> Edit Profile
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL 1: QUICK CONSULTATION FEE DECIDER                      */}
      {/* ============================================================ */}
      {isFeeModalOpen && feeDoctor && (
        <div
          onClick={() => setIsFeeModalOpen(false)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(3px)', zIndex: 1060, display: 'flex',
            alignItems: 'center', justifyContent: 'center', padding: 16
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: '#ffffff', borderRadius: 12, maxWidth: 'min(94vw, 480px)',
              width: '100%', padding: 22, boxShadow: '0 20px 40px rgba(0,0,0,0.2)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #e2e8f0', paddingBottom: 12, marginBottom: 16 }}>
              <div>
                <span style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', color: '#059669', background: '#ecfdf5', padding: '2px 6px', borderRadius: 4 }}>
                  Consultation Fee Decider
                </span>
                <h3 style={{ margin: '4px 0 0', fontSize: '1.08rem', fontWeight: 800, color: '#0f172a' }}>
                  Decide Fees for {feeDoctor.name}
                </h3>
                <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                  {feeDoctor.specialization} • {feeDoctor.room}
                </div>
              </div>
              <button onClick={() => setIsFeeModalOpen(false)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveFee} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                  <span>Regular First OPD Consultation Fee (₹) *</span>
                  <span style={{ color: '#059669' }}>Primary Tariff</span>
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="number"
                    required
                    min="0"
                    step="50"
                    value={feeForm.consultationFee}
                    onChange={(e) => setFeeForm({ ...feeForm, consultationFee: Number(e.target.value) || 0 })}
                    style={{ flex: 1, padding: '9px 12px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '1rem', fontWeight: 800, color: '#0f172a' }}
                  />
                  <button
                    type="button"
                    onClick={() => setFeeForm({ ...feeForm, consultationFee: feeForm.consultationFee + 50 })}
                    style={{ padding: '0 12px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: 700, cursor: 'pointer' }}
                  >
                    +₹50
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                    Follow-Up Review Fee (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={feeForm.followUpFee}
                    onChange={(e) => setFeeForm({ ...feeForm, followUpFee: Number(e.target.value) || 0 })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.92rem', fontWeight: 700 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                    Free Grace Days
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="60"
                    value={feeForm.followUpValidityDays}
                    onChange={(e) => setFeeForm({ ...feeForm, followUpValidityDays: Number(e.target.value) || 0 })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.92rem' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                    Emergency Walk-In Fee (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={feeForm.emergencyFee}
                    onChange={(e) => setFeeForm({ ...feeForm, emergencyFee: Number(e.target.value) || 0 })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.92rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                    Teleconsultation Fee (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={feeForm.teleconsultationFee}
                    onChange={(e) => setFeeForm({ ...feeForm, teleconsultationFee: Number(e.target.value) || 0 })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.92rem' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 8 }}>
                <button
                  type="button"
                  onClick={() => setIsFeeModalOpen(false)}
                  style={{ padding: '8px 14px', borderRadius: 6, background: '#f1f5f9', border: 'none', color: '#475569', fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingFee}
                  style={{ padding: '8px 16px', borderRadius: 6, background: '#059669', border: 'none', color: '#ffffff', fontWeight: 800, fontSize: '0.82rem', cursor: 'pointer' }}
                >
                  {savingFee ? 'Saving...' : 'Save Consultation Fees'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL 2: ADD / EDIT DOCTOR PROFILE & TARIFF MASTER           */}
      {/* ============================================================ */}
      {isAddEditModalOpen && (
        <div
          data-testid="doctor-add-edit-modal"
          onClick={() => setIsAddEditModalOpen(false)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(3px)', zIndex: 1060, display: 'flex',
            alignItems: 'center', justifyContent: 'center', padding: 16
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: '#ffffff', borderRadius: 12, maxWidth: 'min(94vw, 600px)',
              width: '100%', maxHeight: '92vh', overflowY: 'auto', padding: 22,
              boxShadow: '0 20px 40px rgba(0,0,0,0.22)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: 12, marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                {editingDoctor ? `Edit Doctor: ${editingDoctor.name}` : 'Add New Physician to Roster'}
              </h3>
              <button onClick={() => setIsAddEditModalOpen(false)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {/* Name & Specialization */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                    Doctor Full Name *
                  </label>
                  <input
                    data-testid="doctor-input-name"
                    type="text"
                    required
                    value={profileForm.name}
                    onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                    placeholder="e.g. Dr. Rajesh Patel"
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.86rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                    Speciality *
                  </label>
                  <input
                    data-testid="doctor-input-specialty"
                    type="text"
                    required
                    value={profileForm.specialization}
                    onChange={(e) => setProfileForm({ ...profileForm, specialization: e.target.value })}
                    placeholder="e.g. Dermatology"
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.86rem' }}
                  />
                </div>
              </div>

              {/* Qualification & Registration */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                    Qualifications
                  </label>
                  <input
                    data-testid="doctor-input-qualification"
                    type="text"
                    value={profileForm.qualification}
                    onChange={(e) => setProfileForm({ ...profileForm, qualification: e.target.value })}
                    placeholder="e.g. MBBS, MD, DNB"
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.86rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                    Medical Council Reg #
                  </label>
                  <input
                    data-testid="doctor-input-reg"
                    type="text"
                    value={profileForm.registrationNumber}
                    onChange={(e) => setProfileForm({ ...profileForm, registrationNumber: e.target.value })}
                    placeholder="e.g. G-48291"
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.86rem' }}
                  />
                </div>
              </div>

              {/* Phone & Email */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                    Phone Number
                  </label>
                  <input
                    data-testid="doctor-input-phone"
                    type="text"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    placeholder="e.g. +91 98251 00001"
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.86rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                    Email Address
                  </label>
                  <input
                    data-testid="doctor-input-email"
                    type="email"
                    value={profileForm.email}
                    onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                    placeholder="e.g. doctor@clinic.com"
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.86rem' }}
                  />
                </div>
              </div>

              {/* Room & Slot Duration */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                    Assigned OPD Cabin / Room
                  </label>
                  <input
                    data-testid="doctor-input-room"
                    type="text"
                    value={profileForm.room}
                    onChange={(e) => setProfileForm({ ...profileForm, room: e.target.value })}
                    placeholder="e.g. Cabin 1 (Room 101)"
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.86rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                    Slot Duration
                  </label>
                  <select
                    data-testid="doctor-input-slot"
                    value={profileForm.slotDurationMins}
                    onChange={(e) => setProfileForm({ ...profileForm, slotDurationMins: Number(e.target.value) || 15 })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.86rem', background: '#ffffff' }}
                  >
                    {[10, 15, 20, 30, 45, 60].map(m => (
                      <option key={m} value={m}>{m} Minutes</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Consultation Fees Box */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: 12, marginTop: 2 }}>
                <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#047857', display: 'block', marginBottom: 8, textTransform: 'uppercase' }}>
                  Consultation Fees &amp; Tariffs
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: '#334155', marginBottom: 2 }}>
                      First OPD Visit (₹) *
                    </label>
                    <input
                      data-testid="doctor-input-fee"
                      type="number"
                      required
                      min="0"
                      step="50"
                      value={profileForm.consultationFee}
                      onChange={(e) => setProfileForm({ ...profileForm, consultationFee: Number(e.target.value) || 0 })}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.9rem', fontWeight: 800 }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: '#334155', marginBottom: 2 }}>
                      Follow-up Review (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="50"
                      value={profileForm.followUpFee}
                      onChange={(e) => setProfileForm({ ...profileForm, followUpFee: Number(e.target.value) || 0 })}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: '#334155', marginBottom: 2 }}>
                      Emergency Walk-In (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="50"
                      value={profileForm.emergencyFee}
                      onChange={(e) => setProfileForm({ ...profileForm, emergencyFee: Number(e.target.value) || 0 })}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.86rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: '#334155', marginBottom: 2 }}>
                      Teleconsultation (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="50"
                      value={profileForm.teleconsultationFee}
                      onChange={(e) => setProfileForm({ ...profileForm, teleconsultationFee: Number(e.target.value) || 0 })}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.86rem' }}
                    />
                  </div>
                </div>
              </div>

              {/* Grace Days & Status */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                    Free Follow-Up Grace (Days)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="60"
                    value={profileForm.followUpValidityDays}
                    onChange={(e) => setProfileForm({ ...profileForm, followUpValidityDays: Number(e.target.value) || 0 })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.86rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                    Duty Status
                  </label>
                  <select
                    value={profileForm.status}
                    onChange={(e) => setProfileForm({ ...profileForm, status: e.target.value as 'ACTIVE' | 'ON_LEAVE' })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.86rem', background: '#ffffff' }}
                  >
                    <option value="ACTIVE">ACTIVE (On Clinical Duty)</option>
                    <option value="ON_LEAVE">ON LEAVE (Off Duty)</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 10 }}>
                <button
                  type="button"
                  onClick={() => setIsAddEditModalOpen(false)}
                  style={{ padding: '8px 14px', borderRadius: 6, background: '#f1f5f9', border: 'none', color: '#475569', fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  data-testid="doctor-save-submit-btn"
                  type="submit"
                  disabled={savingProfile}
                  style={{ padding: '8px 18px', borderRadius: 6, background: '#4338ca', border: 'none', color: '#ffffff', fontWeight: 800, fontSize: '0.82rem', cursor: 'pointer' }}
                >
                  {savingProfile ? 'Saving...' : editingDoctor ? 'Update Doctor' : 'Save & Add Doctor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL 3: EASY TABBED DAY-WISE OPD TIMINGS & LIVE SLOTS       */}
      {/* ============================================================ */}
      {isTimingModalOpen && timingDoctor && (
        <div
          data-testid="doctor-timings-modal"
          role="dialog"
          aria-modal="true"
          aria-label={`Manage Day-Wise Timings — ${timingDoctor.name}`}
          onClick={() => setIsTimingModalOpen(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 1070,
            background: 'rgba(15, 23, 42, 0.58)', backdropFilter: 'blur(3px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: '#FFFFFF', borderRadius: 16, width: '100%', maxWidth: 920,
              maxHeight: '92vh', display: 'flex', flexDirection: 'column',
              boxShadow: '0 24px 60px rgba(15, 23, 42, 0.28)', overflow: 'hidden'
            }}
          >
            {/* Compact Header */}
            <div style={{
              padding: '14px 20px', borderBottom: '1px solid #FED7AA',
              background: 'linear-gradient(135deg, #FFF7ED 0%, #FFEDD5 100%)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12
            }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 900, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Clock size={18} color="#EA580C" /> OPD Timings — {timingDoctor.name}
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: '0.74rem', color: '#7C2D12', fontWeight: 600 }}>
                  {timingDoctor.specialization} • {timingDoctor.room || 'OPD Cabin'} • Syncs live to Book Appointment
                </p>
              </div>
              <button
                type="button"
                aria-label="Close Timings Modal"
                onClick={() => setIsTimingModalOpen(false)}
                style={{ background: '#FFFFFF', border: '1px solid #FDBA74', borderRadius: 8, color: '#9A3412', cursor: 'pointer', padding: 6 }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveTimings} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
              {(() => {
                const openDaysCount = WEEK_DAYS.filter(d => timingSchedule[d.key]?.enabled).length;
                const totalWeeklySlots = WEEK_DAYS.reduce(
                  (sum, d) => sum + generateDaySlots(timingSchedule[d.key], timingSlotDuration).length,
                  0
                );
                const selectedMeta = WEEK_DAYS.find(d => d.key === activeTimingDay) || WEEK_DAYS[0];
                const activeDay = timingSchedule[activeTimingDay];
                const amSlots = activeDay.enabled && activeDay.morningEnabled
                  ? generateShiftSlots(activeDay.morningStart, activeDay.morningEnd, timingSlotDuration)
                  : [];
                const pmSlots = activeDay.enabled && activeDay.eveningEnabled
                  ? generateShiftSlots(activeDay.eveningStart, activeDay.eveningEnd, timingSlotDuration)
                  : [];
                const activeTotalSlots = generateDaySlots(activeDay, timingSlotDuration).length;

                return (
                  <div style={{ flex: 1, overflowY: 'auto', padding: '14px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>

                    {/* 1. Slot Duration Quick Pills + Weekly Summary */}
                    <div style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10,
                      padding: '10px 14px', borderRadius: 10, background: '#F8FAFC', border: '1px solid #E2E8F0'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#334155', marginRight: 4 }}>Slot Duration:</span>
                        {[10, 15, 20, 30, 45, 60].map(m => {
                          const isSel = timingSlotDuration === m;
                          return (
                            <button
                              key={m}
                              type="button"
                              data-testid={`slot-duration-pill-${m}`}
                              onClick={() => setTimingSlotDuration(m)}
                              style={{
                                padding: '5px 11px', borderRadius: 999, fontSize: '0.74rem', fontWeight: 800,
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

                      <div style={{
                        display: 'inline-flex', alignItems: 'center', gap: 8,
                        padding: '5px 12px', borderRadius: 999, background: '#ECFDF5',
                        border: '1px solid #A7F3D0', fontSize: '0.74rem', fontWeight: 800, color: '#065F46'
                      }}>
                        <span>{openDaysCount} / 7 Days Open</span>
                        <span style={{ color: '#6EE7B7' }}>•</span>
                        <span>{totalWeeklySlots} Weekly Slots</span>
                      </div>
                    </div>

                    {/* 2. Easy 7-Day Selector Strip (Click Any Day to Edit) */}
                    <div>
                      <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>
                        Select Day to Configure
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6 }}>
                        {WEEK_DAYS.map(wd => {
                          const d = timingSchedule[wd.key];
                          const cnt = generateDaySlots(d, timingSlotDuration).length;
                          const isSel = activeTimingDay === wd.key;
                          return (
                            <button
                              key={wd.key}
                              type="button"
                              data-testid={`timing-day-tab-${wd.key}`}
                              onClick={() => setActiveTimingDay(wd.key)}
                              style={{
                                padding: '8px 6px', borderRadius: 10, cursor: 'pointer', textAlign: 'center',
                                border: `2px solid ${isSel ? '#EA580C' : (d.enabled ? '#E2E8F0' : '#F1F5F9')}`,
                                background: isSel ? '#FFF7ED' : (d.enabled ? '#FFFFFF' : '#F8FAFC'),
                                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
                                boxShadow: isSel ? '0 2px 8px rgba(234,88,12,0.16)' : 'none'
                              }}
                            >
                              <span style={{ fontSize: '0.82rem', fontWeight: 900, color: isSel ? '#C2410C' : (d.enabled ? '#0F172A' : '#94A3B8') }}>
                                {wd.short}
                              </span>
                              <span style={{
                                fontSize: '0.64rem', fontWeight: 800, padding: '1px 6px', borderRadius: 999,
                                background: d.enabled ? '#DCFCE7' : '#E2E8F0',
                                color: d.enabled ? '#15803D' : '#64748B'
                              }}>
                                {d.enabled ? `${cnt} slots` : 'Off'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 3. Active Day Editor + ALL Generated Slots Live Below */}
                    <div
                      data-testid="active-day-editor"
                      style={{
                        borderRadius: 12, border: '1.5px solid #FDBA74', background: '#FFFFFF',
                        overflow: 'hidden', boxShadow: '0 2px 10px rgba(15,23,42,0.04)'
                      }}
                    >
                      {/* Active Day Header + Copy Actions */}
                      <div style={{
                        padding: '10px 16px', background: '#FFFBF5', borderBottom: '1px solid #FED7AA',
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span style={{ fontSize: '1rem', fontWeight: 900, color: '#0F172A' }}>
                            {selectedMeta.label}
                          </span>
                          <button
                            type="button"
                            data-testid="toggle-active-day-open"
                            onClick={() => updateDayScheduleField(activeTimingDay, { enabled: !activeDay.enabled })}
                            style={{
                              padding: '4px 12px', borderRadius: 999, border: 'none', cursor: 'pointer',
                              fontSize: '0.73rem', fontWeight: 800,
                              background: activeDay.enabled ? '#16A34A' : '#94A3B8',
                              color: '#FFFFFF'
                            }}
                          >
                            {activeDay.enabled ? '● OPEN — Click to Mark Off' : '○ DAY OFF — Click to Open'}
                          </button>
                        </div>

                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={() => copyDayToTargets(activeTimingDay, ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'])}
                            style={{
                              padding: '5px 10px', borderRadius: 6, border: '1px solid #FDBA74',
                              background: '#FFF7ED', color: '#C2410C', fontSize: '0.72rem', fontWeight: 700,
                              cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4
                            }}
                          >
                            <Copy size={12} /> Apply {selectedMeta.short} → Mon–Sat
                          </button>
                          <button
                            type="button"
                            onClick={() => copyDayToTargets(activeTimingDay, ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])}
                            style={{
                              padding: '5px 10px', borderRadius: 6, border: '1px solid #CBD5E1',
                              background: '#FFFFFF', color: '#334155', fontSize: '0.72rem', fontWeight: 700,
                              cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4
                            }}
                          >
                            <Copy size={12} /> Apply {selectedMeta.short} → All 7 Days
                          </button>
                        </div>
                      </div>

                      {!activeDay.enabled ? (
                        <div style={{ padding: '24px 16px', textAlign: 'center', color: '#64748B', fontSize: '0.84rem', fontWeight: 600 }}>
                          {selectedMeta.label} is marked as <strong>Day Off</strong>. Click the toggle above to enable Morning or Evening OPD timings.
                        </div>
                      ) : (
                        <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                          {/* Side-by-Side Morning & Evening Shift Controls */}
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 12 }}>
                            {/* Morning Shift */}
                            <div style={{
                              padding: '10px 12px', borderRadius: 10,
                              background: activeDay.morningEnabled ? '#F0F9FF' : '#F8FAFC',
                              border: `1px solid ${activeDay.morningEnabled ? '#BAE6FD' : '#E2E8F0'}`
                            }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.8rem', fontWeight: 800, color: activeDay.morningEnabled ? '#0369A1' : '#64748B', cursor: 'pointer' }}>
                                  <input
                                    type="checkbox"
                                    checked={activeDay.morningEnabled}
                                    onChange={e => updateDayScheduleField(activeTimingDay, { morningEnabled: e.target.checked })}
                                    style={{ accentColor: '#0284C7', width: 15, height: 15 }}
                                  />
                                  <Sun size={14} /> Morning Shift (AM)
                                </label>
                                <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#0369A1' }}>
                                  {amSlots.length} slots
                                </span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <input
                                  type="time"
                                  disabled={!activeDay.morningEnabled}
                                  value={activeDay.morningStart}
                                  onChange={e => updateDayScheduleField(activeTimingDay, { morningStart: e.target.value })}
                                  style={{ flex: 1, padding: '6px 8px', borderRadius: 6, border: '1px solid #CBD5E1', fontSize: '0.82rem', fontWeight: 700, background: activeDay.morningEnabled ? '#FFFFFF' : '#F1F5F9' }}
                                />
                                <span style={{ fontWeight: 800, color: '#64748B', fontSize: '0.8rem' }}>to</span>
                                <input
                                  type="time"
                                  disabled={!activeDay.morningEnabled}
                                  value={activeDay.morningEnd}
                                  onChange={e => updateDayScheduleField(activeTimingDay, { morningEnd: e.target.value })}
                                  style={{ flex: 1, padding: '6px 8px', borderRadius: 6, border: '1px solid #CBD5E1', fontSize: '0.82rem', fontWeight: 700, background: activeDay.morningEnabled ? '#FFFFFF' : '#F1F5F9' }}
                                />
                              </div>
                            </div>

                            {/* Evening Shift */}
                            <div style={{
                              padding: '10px 12px', borderRadius: 10,
                              background: activeDay.eveningEnabled ? '#FFF7ED' : '#F8FAFC',
                              border: `1px solid ${activeDay.eveningEnabled ? '#FED7AA' : '#E2E8F0'}`
                            }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.8rem', fontWeight: 800, color: activeDay.eveningEnabled ? '#C2410C' : '#64748B', cursor: 'pointer' }}>
                                  <input
                                    type="checkbox"
                                    checked={activeDay.eveningEnabled}
                                    onChange={e => updateDayScheduleField(activeTimingDay, { eveningEnabled: e.target.checked })}
                                    style={{ accentColor: '#EA580C', width: 15, height: 15 }}
                                  />
                                  <Moon size={14} /> Evening Shift (PM)
                                </label>
                                <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#C2410C' }}>
                                  {pmSlots.length} slots
                                </span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <input
                                  type="time"
                                  disabled={!activeDay.eveningEnabled}
                                  value={activeDay.eveningStart}
                                  onChange={e => updateDayScheduleField(activeTimingDay, { eveningStart: e.target.value })}
                                  style={{ flex: 1, padding: '6px 8px', borderRadius: 6, border: '1px solid #CBD5E1', fontSize: '0.82rem', fontWeight: 700, background: activeDay.eveningEnabled ? '#FFFFFF' : '#F1F5F9' }}
                                />
                                <span style={{ fontWeight: 800, color: '#64748B', fontSize: '0.8rem' }}>to</span>
                                <input
                                  type="time"
                                  disabled={!activeDay.eveningEnabled}
                                  value={activeDay.eveningEnd}
                                  onChange={e => updateDayScheduleField(activeTimingDay, { eveningEnd: e.target.value })}
                                  style={{ flex: 1, padding: '6px 8px', borderRadius: 6, border: '1px solid #CBD5E1', fontSize: '0.82rem', fontWeight: 700, background: activeDay.eveningEnabled ? '#FFFFFF' : '#F1F5F9' }}
                                />
                              </div>
                            </div>
                          </div>

                          {/* ALL Live Generated Time Slots — Always Shown Directly */}
                          <div style={{
                            padding: '12px 14px', borderRadius: 10, background: '#FAFBFD', border: '1px solid #E2E8F0',
                            display: 'flex', flexDirection: 'column', gap: 10
                          }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                              <span style={{ fontSize: '0.76rem', fontWeight: 900, color: '#0F172A' }}>
                                All Time Slots for {selectedMeta.label} ({activeTotalSlots} slots • every {timingSlotDuration} min)
                              </span>
                              <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748B' }}>
                                {describeDayShifts(activeDay)}
                              </span>
                            </div>

                            {amSlots.length > 0 && (
                              <div>
                                <div style={{ fontSize: '0.69rem', fontWeight: 800, color: '#0369A1', marginBottom: 5, display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <Sun size={12} /> Morning Slots ({amSlots.length}) — {formatTime12h(activeDay.morningStart)} to {formatTime12h(activeDay.morningEnd)}
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                                  {amSlots.map(s => (
                                    <span key={`live-am-${activeTimingDay}-${s}`} style={{
                                      fontSize: '0.71rem', fontWeight: 700, padding: '3px 8px', borderRadius: 5,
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
                                <div style={{ fontSize: '0.69rem', fontWeight: 800, color: '#C2410C', marginBottom: 5, display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <Moon size={12} /> Evening Slots ({pmSlots.length}) — {formatTime12h(activeDay.eveningStart)} to {formatTime12h(activeDay.eveningEnd)}
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                                  {pmSlots.map(s => (
                                    <span key={`live-pm-${activeTimingDay}-${s}`} style={{
                                      fontSize: '0.71rem', fontWeight: 700, padding: '3px 8px', borderRadius: 5,
                                      background: '#FFFFFF', color: '#9A3412', border: '1px solid #FED7AA'
                                    }}>
                                      {formatTime12h(s)}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}

                            {activeTotalSlots === 0 && (
                              <div style={{ fontSize: '0.78rem', color: '#94A3B8', fontWeight: 600 }}>
                                Enable Morning or Evening shift above with a valid start &amp; end time to generate slots.
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 4. Compact All-7-Days Overview Table (At a Glance) */}
                    <div>
                      <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>
                        Weekly Schedule Summary (Click any day to edit)
                      </div>
                      <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.76rem' }}>
                          <thead>
                            <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', color: '#475569', fontSize: '0.68rem', textTransform: 'uppercase' }}>
                              <th style={{ padding: '7px 12px', textAlign: 'left' }}>Day</th>
                              <th style={{ padding: '7px 12px', textAlign: 'left' }}>Morning (AM)</th>
                              <th style={{ padding: '7px 12px', textAlign: 'left' }}>Evening (PM)</th>
                              <th style={{ padding: '7px 12px', textAlign: 'right' }}>Total Slots</th>
                              <th style={{ padding: '7px 12px', textAlign: 'right' }}>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {WEEK_DAYS.map(wd => {
                              const d = timingSchedule[wd.key];
                              const cnt = generateDaySlots(d, timingSlotDuration).length;
                              const isSel = activeTimingDay === wd.key;
                              return (
                                <tr
                                  key={`sum-${wd.key}`}
                                  onClick={() => setActiveTimingDay(wd.key)}
                                  style={{
                                    cursor: 'pointer',
                                    borderBottom: '1px solid #F1F5F9',
                                    background: isSel ? '#FFF7ED' : (d.enabled ? '#FFFFFF' : '#F8FAFC')
                                  }}
                                >
                                  <td style={{ padding: '7px 12px', fontWeight: 800, color: isSel ? '#C2410C' : '#0F172A' }}>
                                    {wd.label}
                                  </td>
                                  <td style={{ padding: '7px 12px', fontWeight: 600, color: d.enabled && d.morningEnabled ? '#0369A1' : '#94A3B8' }}>
                                    {d.enabled && d.morningEnabled
                                      ? `${formatTime12h(d.morningStart)} – ${formatTime12h(d.morningEnd)}`
                                      : 'Off'}
                                  </td>
                                  <td style={{ padding: '7px 12px', fontWeight: 600, color: d.enabled && d.eveningEnabled ? '#C2410C' : '#94A3B8' }}>
                                    {d.enabled && d.eveningEnabled
                                      ? `${formatTime12h(d.eveningStart)} – ${formatTime12h(d.eveningEnd)}`
                                      : 'Off'}
                                  </td>
                                  <td style={{ padding: '7px 12px', textAlign: 'right', fontWeight: 800, color: cnt > 0 ? '#047857' : '#94A3B8' }}>
                                    {d.enabled ? `${cnt} slots` : '—'}
                                  </td>
                                  <td style={{ padding: '7px 12px', textAlign: 'right' }}>
                                    <span style={{
                                      fontSize: '0.66rem', fontWeight: 800, padding: '2px 8px', borderRadius: 999,
                                      background: d.enabled ? '#DCFCE7' : '#E2E8F0',
                                      color: d.enabled ? '#15803D' : '#64748B'
                                    }}>
                                      {d.enabled ? 'OPEN' : 'DAY OFF'}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                  </div>
                );
              })()}

              {/* Footer */}
              <div style={{
                padding: '12px 20px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC',
                display: 'flex', justifyContent: 'flex-end', gap: 10
              }}>
                <button
                  type="button"
                  onClick={() => setIsTimingModalOpen(false)}
                  style={{ padding: '8px 16px', borderRadius: 8, background: '#FFFFFF', border: '1px solid #CBD5E1', color: '#475569', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTimings}
                  style={{
                    padding: '8px 20px', borderRadius: 8, background: '#EA580C', border: 'none',
                    color: '#FFFFFF', fontWeight: 800, fontSize: '0.82rem', cursor: 'pointer',
                    display: 'inline-flex', alignItems: 'center', gap: 6
                  }}
                >
                  <CheckCircle2 size={15} /> {savingTimings ? 'Saving...' : 'Save Day-Wise Timings'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL 4: CLEAN DELETE CONFIRMATION MODAL                     */}
      {/* ============================================================ */}
      {deleteTarget && (
        <div
          data-testid="doctor-delete-modal"
          onClick={() => setDeleteTarget(null)}
          style={{
            position: 'fixed', inset: 0, zIndex: 1080,
            background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: '#ffffff', borderRadius: 14, maxWidth: 420, width: '100%',
              padding: 22, boxShadow: '0 24px 50px rgba(15,23,42,0.25)', textAlign: 'center'
            }}
          >
            <div style={{ width: 48, height: 48, borderRadius: '50%', background: '#FEF2F2', color: '#DC2626', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
              <AlertTriangle size={24} />
            </div>
            <h3 style={{ margin: '0 0 6px', fontSize: '1.05rem', fontWeight: 900, color: '#0f172a' }}>
              Remove {deleteTarget.name}?
            </h3>
            <p style={{ margin: '0 0 18px', fontSize: '0.82rem', color: '#64748b' }}>
              This physician will be removed from the active Admin &amp; Reception appointment roster.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                style={{ padding: '8px 18px', borderRadius: 8, background: '#f1f5f9', border: 'none', color: '#475569', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                data-testid="confirm-delete-doctor-btn"
                type="button"
                disabled={deletingDoctor}
                onClick={handleConfirmDelete}
                style={{ padding: '8px 18px', borderRadius: 8, background: '#DC2626', border: 'none', color: '#ffffff', fontWeight: 800, fontSize: '0.82rem', cursor: 'pointer' }}
              >
                {deletingDoctor ? 'Removing...' : 'Yes, Remove Doctor'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
