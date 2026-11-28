'use client';
import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Users, Stethoscope, PhoneCall, Play, CheckCircle2,
  AlertCircle, XCircle, RotateCcw, Tv, Search, Filter,
  Clock, ShieldAlert, CreditCard, Heart, ArrowUpRight,
  Sparkles, BellRing, Volume2, UserCheck, X, Wallet, Lock,
  Activity, Calendar, ChevronDown, Check
} from 'lucide-react';
import {
  useQueueStore, usePatientStore, useUIStore,
  QueueEntry, QueueStatus, BillingStatus, Patient
} from '@/store';
import QueueStatusBadge from '@/components/QueueStatusBadge';
import PaymentModal from '@/components/PaymentModal';
import Pagination from '@/components/Pagination';

type SortField = 'caseNumber' | 'appointmentTime' | 'checkInTime' | 'patientName' | 'visitType' | 'doctorName' | 'age' | 'gender' | 'status';
type SortOrder = 'asc' | 'desc';

export default function OPDQueuePage() {
  const router = useRouter();
  const { queue, doctors, updateStatus, updateQueueEntry, updateVitals, updateComplaints, cancelEntry } = useQueueStore();
  const { patients } = usePatientStore();
  const { addNotification } = useUIStore();

  // Top Bar Search & Dropdown Filters (matching screenshot)
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDate, setSelectedDate] = useState('2026-09-27');
  const [purposeFilter, setPurposeFilter] = useState('All');
  const [statusDropdown, setStatusDropdown] = useState('All');
  const [ageFilter, setAgeFilter] = useState('All');

  // Checkbox Pills Filter Row (matching screenshot)
  const [filterWaiting, setFilterWaiting] = useState(false);
  const [filterInProgress, setFilterInProgress] = useState(false);
  const [filterCompleted, setFilterCompleted] = useState(false);
  const [filterCancelled, setFilterCancelled] = useState(false);
  const [filterNewPatient, setFilterNewPatient] = useState(false);
  const [filterFoc, setFilterFoc] = useState(false);

  // Sorting
  const [sortField, setSortField] = useState<SortField>('appointmentTime');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modals
  const [payingEntry, setPayingEntry] = useState<QueueEntry | null>(null);
  const [cancellingEntry, setCancellingEntry] = useState<QueueEntry | null>(null);
  const [cancelReason, setCancelReason] = useState('Patient Left Without Consultation');

  // Active audio call entry
  const callingEntry = queue.find(q => q.status === 'CALLING');

  // Reset page when any filter or sort changes
  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchQuery, selectedDate, purposeFilter, statusDropdown, ageFilter,
    filterWaiting, filterInProgress, filterCompleted, filterCancelled, filterNewPatient, filterFoc,
    sortField, sortOrder
  ]);

  // Reset all filters
  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedDate('2026-09-27');
    setPurposeFilter('All');
    setStatusDropdown('All');
    setAgeFilter('All');
    setFilterWaiting(false);
    setFilterInProgress(false);
    setFilterCompleted(false);
    setFilterCancelled(false);
    setFilterNewPatient(false);
    setFilterFoc(false);
    setSortField('appointmentTime');
    setSortOrder('asc');
    setCurrentPage(1);
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  // Filtered & Sorted Queue
  const filteredQueue = useMemo(() => {
    let result = queue.filter(item => {
      // 1. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          item.patientName.toLowerCase().includes(q) ||
          item.caseNumber.toLowerCase().includes(q) ||
          item.tokenDisplay.toLowerCase().includes(q) ||
          item.doctorName.toLowerCase().includes(q) ||
          (item.city && item.city.toLowerCase().includes(q));
        if (!match) return false;
      }

      // 2. Purpose Dropdown
      if (purposeFilter !== 'All') {
        if (item.visitType?.toLowerCase() !== purposeFilter.toLowerCase()) return false;
      }

      // 3. Status Dropdown
      if (statusDropdown !== 'All') {
        if (statusDropdown === 'WAITING' && item.status !== 'WAITING') return false;
        if (statusDropdown === 'IN PROGRESS' && item.status !== 'IN_SESSION' && item.status !== 'CALLING') return false;
        if (statusDropdown === 'COMPLETED' && item.status !== 'COMPLETED') return false;
        if (statusDropdown === 'CANCELLED' && item.status !== 'CANCELLED') return false;
      }

      // 4. Age Dropdown
      if (ageFilter !== 'All') {
        const age = item.age || 0;
        if (ageFilter === '0-18' && (age < 0 || age > 18)) return false;
        if (ageFilter === '19-35' && (age < 19 || age > 35)) return false;
        if (ageFilter === '36-50' && (age < 36 || age > 50)) return false;
        if (ageFilter === '51+' && age < 51) return false;
      }

      // 5. Checkbox Filter Pills (if any is active, entry must match at least one)
      const anyCheckboxActive =
        filterWaiting || filterInProgress || filterCompleted ||
        filterCancelled || filterNewPatient || filterFoc;

      if (anyCheckboxActive) {
        let matchAny = false;
        if (filterWaiting && item.status === 'WAITING') matchAny = true;
        if (filterInProgress && (item.status === 'IN_SESSION' || item.status === 'CALLING')) matchAny = true;
        if (filterCompleted && item.status === 'COMPLETED') matchAny = true;
        if (filterCancelled && item.status === 'CANCELLED') matchAny = true;
        if (filterNewPatient && item.isNew) matchAny = true;
        if (filterFoc && (item.billingStatus === 'FOC' || item.isFoc)) matchAny = true;
        if (!matchAny) return false;
      }

      return true;
    });

    // Sorting
    result.sort((a, b) => {
      let valA: any = a[sortField as keyof QueueEntry] || '';
      let valB: any = b[sortField as keyof QueueEntry] || '';

      if (typeof valA === 'string') valA = valA.toLowerCase();
      if (typeof valB === 'string') valB = valB.toLowerCase();

      if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [
    queue, searchQuery, purposeFilter, statusDropdown, ageFilter,
    filterWaiting, filterInProgress, filterCompleted, filterCancelled, filterNewPatient, filterFoc,
    sortField, sortOrder
  ]);

  // Paginated slice
  const paginatedQueue = useMemo(() => {
    const totalPages = Math.max(1, Math.ceil(filteredQueue.length / pageSize));
    const safePage = Math.min(Math.max(1, currentPage), totalPages);
    const start = (safePage - 1) * pageSize;
    return filteredQueue.slice(start, start + pageSize);
  }, [filteredQueue, currentPage, pageSize]);

  const handleCallPatient = (entry: QueueEntry) => {
    updateStatus(entry.id, 'CALLING');
    addNotification({
      type: 'danger',
      message: `NOW CALLING: ${entry.patientName} (Token ${entry.tokenDisplay}) — ${entry.doctorName}`
    });
  };

  const handleStartConsultation = (entry: QueueEntry) => {
    updateStatus(entry.id, 'IN_SESSION');
    addNotification({
      type: 'success',
      message: `${entry.patientName} entered Consultation Room with ${entry.doctorName}`
    });
  };

  const handleCompleteConsultation = (entry: QueueEntry) => {
    updateStatus(entry.id, 'COMPLETED');
    addNotification({
      type: 'info',
      message: `Completed visit for ${entry.patientName} (${entry.tokenDisplay})`
    });
  };

  const handleConfirmCancel = () => {
    if (!cancellingEntry) return;
    cancelEntry(cancellingEntry.id, cancelReason);
    addNotification({
      type: 'warning',
      message: `Cancelled visit for ${cancellingEntry.patientName}`
    });
    setCancellingEntry(null);
  };

  return (
    <div style={{ maxWidth: 1440, margin: '0 auto', padding: '16px 20px', fontFamily: 'inherit' }}>
      {/* Top Floating Notification or Calling Banner */}
      {callingEntry && (
        <div style={{
          marginBottom: 16,
          background: 'linear-gradient(135deg, #FFF1F2 0%, #FFE4E6 100%)',
          border: '1px solid #FECDD3',
          borderRadius: 12,
          padding: '12px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          boxShadow: '0 4px 12px rgba(225, 29, 72, 0.08)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 36, height: 36, borderRadius: '50%',
              background: '#E11D48', color: '#FFFFFF',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <Volume2 size={20} style={{ animation: 'bounce 1s infinite' }} />
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 900, color: '#BE123C', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                Active Audio Broadcast • Consultation Room Call
              </div>
              <div style={{ fontSize: 15, fontWeight: 800, color: '#881337', marginTop: 2 }}>
                Token {callingEntry.tokenDisplay}: {callingEntry.patientName} → {callingEntry.doctorName}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={() => handleStartConsultation(callingEntry)}
              style={{
                background: '#16A34A', color: '#FFFFFF', border: 'none',
                borderRadius: 8, padding: '7px 14px', fontSize: 12, fontWeight: 800,
                cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6
              }}
            >
              <Play size={14} /> Entered Room
            </button>
            <button
              onClick={() => updateStatus(callingEntry.id, 'WAITING')}
              style={{
                background: '#FFFFFF', color: '#475569', border: '1px solid #CBD5E1',
                borderRadius: 8, padding: '7px 12px', fontSize: 12, fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              Recall / Hold
            </button>
          </div>
        </div>
      )}

      {/* Main OPD Queue Control Header Card (Exact Replica of Screenshot) */}
      <div style={{
        background: '#FFFFFF',
        borderRadius: 16,
        border: '1px solid #E2E8F0',
        padding: '16px 20px',
        boxShadow: '0 1px 4px rgba(0,0,0,0.03)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 16
      }}>
        {/* Left: Orange Pulse Icon + Title */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{
            width: 48,
            height: 48,
            borderRadius: 12,
            background: 'linear-gradient(135deg, #F97316 0%, #EA580C 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 14px rgba(234, 88, 12, 0.35)',
            flexShrink: 0
          }}>
            <Activity size={26} color="#FFFFFF" strokeWidth={2.8} />
          </div>
          <div>
            <h1 style={{
              margin: 0,
              fontSize: 20,
              fontWeight: 900,
              color: '#0F172A',
              letterSpacing: '0.04em',
              lineHeight: 1.15
            }}>
              OPD QUEUE CONTROL
            </h1>
            <p style={{
              margin: 0,
              marginTop: 3,
              fontSize: 10.5,
              fontWeight: 800,
              color: '#94A3B8',
              letterSpacing: '0.22em',
              textTransform: 'uppercase'
            }}>
              DAILY VISIT MANAGEMENT
            </p>
          </div>
        </div>

        {/* Right: Enclosed Filter Bar */}
        <div style={{
          background: '#F8FAFC',
          borderRadius: 12,
          padding: '8px 12px',
          border: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap'
        }}>
          {/* Search Patient */}
          <div style={{
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: 8,
            padding: '5px 10px',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            minWidth: 160
          }}>
            <Search size={14} color="#94A3B8" />
            <input
              type="text"
              placeholder="Search patient..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{
                border: 'none',
                outline: 'none',
                fontSize: 12,
                color: '#334155',
                width: '100%',
                background: 'transparent'
              }}
            />
          </div>

          {/* Date Indicator / Picker */}
          <div style={{
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: 8,
            padding: '5px 10px',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12,
            fontWeight: 800,
            color: '#334155'
          }}>
            <span style={{ color: '#64748B', fontWeight: 800, fontSize: 11 }}>DATE:</span>
            <span>27-09-2026</span>
            <Calendar size={14} color="#64748B" style={{ marginLeft: 2 }} />
          </div>

          {/* Purpose Dropdown */}
          <div style={{
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: 8,
            padding: '5px 10px',
            display: 'flex',
            alignItems: 'center',
            gap: 4
          }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: '#64748B' }}>PURPOSE:</span>
            <select
              value={purposeFilter}
              onChange={e => setPurposeFilter(e.target.value)}
              style={{
                border: 'none',
                outline: 'none',
                fontSize: 12,
                fontWeight: 700,
                color: '#334155',
                background: 'transparent',
                cursor: 'pointer'
              }}
            >
              <option value="All">All</option>
              <option value="Consultation">Consultation</option>
              <option value="Follow-Up">Follow-Up</option>
              <option value="Procedure">Procedure</option>
              <option value="Emergency">Emergency</option>
              <option value="MR Visit">MR Visit</option>
            </select>
          </div>

          {/* Status Dropdown */}
          <div style={{
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: 8,
            padding: '5px 10px',
            display: 'flex',
            alignItems: 'center',
            gap: 4
          }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: '#64748B' }}>STATUS:</span>
            <select
              value={statusDropdown}
              onChange={e => setStatusDropdown(e.target.value)}
              style={{
                border: 'none',
                outline: 'none',
                fontSize: 12,
                fontWeight: 700,
                color: '#334155',
                background: 'transparent',
                cursor: 'pointer'
              }}
            >
              <option value="All">All</option>
              <option value="WAITING">WAITING</option>
              <option value="IN PROGRESS">IN PROGRESS</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="CANCELLED">CANCELLED</option>
            </select>
          </div>

          {/* Age Dropdown */}
          <div style={{
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: 8,
            padding: '5px 10px',
            display: 'flex',
            alignItems: 'center',
            gap: 4
          }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: '#64748B' }}>AGE:</span>
            <select
              value={ageFilter}
              onChange={e => setAgeFilter(e.target.value)}
              style={{
                border: 'none',
                outline: 'none',
                fontSize: 12,
                fontWeight: 700,
                color: '#334155',
                background: 'transparent',
                cursor: 'pointer'
              }}
            >
              <option value="All">All</option>
              <option value="0-18">0-18</option>
              <option value="19-35">19-35</option>
              <option value="36-50">36-50</option>
              <option value="51+">51+</option>
            </select>
          </div>

          {/* Reset Button */}
          <button
            onClick={handleResetFilters}
            style={{
              background: '#FFFFFF',
              border: '1px solid #E2E8F0',
              borderRadius: 8,
              padding: '5px 12px',
              fontSize: 11,
              fontWeight: 800,
              color: '#475569',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              transition: 'all 0.15s ease'
            }}
          >
            <RotateCcw size={12} /> RESET
          </button>
        </div>
      </div>

      {/* Checkbox Filter Pills Row (Exact Replica of Screenshot) */}
      <div style={{
        marginTop: 14,
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        flexWrap: 'wrap'
      }}>
        {/* WAITING */}
        <label style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '6px 14px',
          borderRadius: 10,
          background: filterWaiting ? '#FEF3C7' : '#FFFFFF',
          border: filterWaiting ? '1.5px solid #F59E0B' : '1px solid #E2E8F0',
          color: filterWaiting ? '#92400E' : '#475569',
          fontSize: 11.5,
          fontWeight: 800,
          letterSpacing: '0.04em',
          cursor: 'pointer',
          userSelect: 'none',
          boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
          transition: 'all 0.15s ease'
        }}>
          <input
            type="checkbox"
            checked={filterWaiting}
            onChange={e => setFilterWaiting(e.target.checked)}
            style={{ cursor: 'pointer', width: 14, height: 14, accentColor: '#D97706' }}
          />
          <span>WAITING</span>
        </label>

        {/* IN PROGRESS (BLINKING) */}
        <label style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '6px 14px',
          borderRadius: 10,
          background: filterInProgress ? '#DCFCE7' : '#FFFFFF',
          border: filterInProgress ? '1.5px solid #16A34A' : '1px solid #E2E8F0',
          color: filterInProgress ? '#166534' : '#475569',
          fontSize: 11.5,
          fontWeight: 800,
          letterSpacing: '0.04em',
          cursor: 'pointer',
          userSelect: 'none',
          boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
          transition: 'all 0.15s ease'
        }}>
          <input
            type="checkbox"
            checked={filterInProgress}
            onChange={e => setFilterInProgress(e.target.checked)}
            style={{ cursor: 'pointer', width: 14, height: 14, accentColor: '#16A34A' }}
          />
          <span>IN PROGRESS (BLINKING)</span>
        </label>

        {/* COMPLETED */}
        <label style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '6px 14px',
          borderRadius: 10,
          background: filterCompleted ? '#F1F5F9' : '#FFFFFF',
          border: filterCompleted ? '1.5px solid #64748B' : '1px solid #E2E8F0',
          color: filterCompleted ? '#1E293B' : '#475569',
          fontSize: 11.5,
          fontWeight: 800,
          letterSpacing: '0.04em',
          cursor: 'pointer',
          userSelect: 'none',
          boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
          transition: 'all 0.15s ease'
        }}>
          <input
            type="checkbox"
            checked={filterCompleted}
            onChange={e => setFilterCompleted(e.target.checked)}
            style={{ cursor: 'pointer', width: 14, height: 14, accentColor: '#475569' }}
          />
          <span>COMPLETED</span>
        </label>

        {/* CANCELLED */}
        <label style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '6px 14px',
          borderRadius: 10,
          background: filterCancelled ? '#FFE4E6' : '#FFFFFF',
          border: filterCancelled ? '1.5px solid #E11D48' : '1px solid #E2E8F0',
          color: filterCancelled ? '#9F1239' : '#475569',
          fontSize: 11.5,
          fontWeight: 800,
          letterSpacing: '0.04em',
          cursor: 'pointer',
          userSelect: 'none',
          boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
          transition: 'all 0.15s ease'
        }}>
          <input
            type="checkbox"
            checked={filterCancelled}
            onChange={e => setFilterCancelled(e.target.checked)}
            style={{ cursor: 'pointer', width: 14, height: 14, accentColor: '#E11D48' }}
          />
          <span>CANCELLED</span>
        </label>

        {/* NEW PATIENT */}
        <label style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '6px 14px',
          borderRadius: 10,
          background: filterNewPatient ? '#EDE9FE' : '#FFFFFF',
          border: filterNewPatient ? '1.5px solid #7C3AED' : '1px solid #E2E8F0',
          color: filterNewPatient ? '#5B21B6' : '#475569',
          fontSize: 11.5,
          fontWeight: 800,
          letterSpacing: '0.04em',
          cursor: 'pointer',
          userSelect: 'none',
          boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
          transition: 'all 0.15s ease'
        }}>
          <input
            type="checkbox"
            checked={filterNewPatient}
            onChange={e => setFilterNewPatient(e.target.checked)}
            style={{ cursor: 'pointer', width: 14, height: 14, accentColor: '#7C3AED' }}
          />
          <span>NEW PATIENT</span>
        </label>

        {/* FOC */}
        <label style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '6px 14px',
          borderRadius: 10,
          background: filterFoc ? '#E0F2FE' : '#FFFFFF',
          border: filterFoc ? '1.5px solid #0284C7' : '1px solid #E2E8F0',
          color: filterFoc ? '#0369A1' : '#475569',
          fontSize: 11.5,
          fontWeight: 800,
          letterSpacing: '0.04em',
          cursor: 'pointer',
          userSelect: 'none',
          boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
          transition: 'all 0.15s ease'
        }}>
          <input
            type="checkbox"
            checked={filterFoc}
            onChange={e => setFilterFoc(e.target.checked)}
            style={{ cursor: 'pointer', width: 14, height: 14, accentColor: '#0284C7' }}
          />
          <span>FOC</span>
        </label>

        {/* Quick Utility Links at Right of Pill Bar */}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
          <Link href="/waiting-screen" target="_blank" style={{ textDecoration: 'none' }}>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 5,
              fontSize: 11.5, fontWeight: 700, color: '#0284C7',
              background: '#F0F9FF', border: '1px solid #BAE6FD',
              borderRadius: 8, padding: '5px 10px', cursor: 'pointer'
            }}>
              <Tv size={13} /> Waiting TV <ArrowUpRight size={11} />
            </span>
          </Link>
          <Link href="/reception/appointments" style={{ textDecoration: 'none' }}>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 5,
              fontSize: 11.5, fontWeight: 800, color: '#FFFFFF',
              background: '#0284C7', border: 'none',
              borderRadius: 8, padding: '5px 12px', cursor: 'pointer'
            }}>
              + Book Visit
            </span>
          </Link>
        </div>
      </div>

      {/* OPD Queue Table */}
      <div style={{
        marginTop: 14,
        background: '#FFFFFF',
        borderRadius: 16,
        border: '1px solid #E2E8F0',
        overflow: 'hidden',
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
      }}>
        <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: 1060 }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                <th
                  onClick={() => handleSort('caseNumber')}
                  style={{
                    position: 'sticky',
                    left: 0,
                    zIndex: 10,
                    background: '#F8FAFC',
                    boxShadow: '2px 0 5px -2px rgba(0,0,0,0.12)',
                    padding: '11px 12px', fontSize: 11, fontWeight: 900,
                    color: '#475569', letterSpacing: '0.05em', textTransform: 'uppercase',
                    cursor: 'pointer', whiteSpace: 'nowrap'
                  }}
                >
                  TOKEN / CASE NO <span style={{ opacity: 0.45, fontSize: 10 }}>{sortField === 'caseNumber' ? (sortOrder === 'asc' ? '↑' : '↓') : '↕'}</span>
                </th>

                <th
                  onClick={() => handleSort('appointmentTime')}
                  style={{
                    padding: '11px 10px', fontSize: 11, fontWeight: 900,
                    color: '#475569', letterSpacing: '0.05em', textTransform: 'uppercase',
                    cursor: 'pointer', whiteSpace: 'nowrap'
                  }}
                >
                  APPT TIME <span style={{ color: sortField === 'appointmentTime' ? '#0284C7' : '#94A3B8', fontWeight: 900, fontSize: 11 }}>
                    {sortField === 'appointmentTime' ? (sortOrder === 'asc' ? '↑' : '↓') : '↕'}
                  </span>
                </th>

                <th
                  onClick={() => handleSort('checkInTime')}
                  style={{
                    padding: '11px 10px', fontSize: 11, fontWeight: 900,
                    color: '#475569', letterSpacing: '0.05em', textTransform: 'uppercase',
                    cursor: 'pointer', whiteSpace: 'nowrap'
                  }}
                >
                  CHECK IN <span style={{ color: sortField === 'checkInTime' ? '#0284C7' : '#94A3B8', fontWeight: 900, fontSize: 11 }}>
                    {sortField === 'checkInTime' ? (sortOrder === 'asc' ? '↑' : '↓') : '↕'}
                  </span>
                </th>

                <th
                  onClick={() => handleSort('patientName')}
                  style={{
                    padding: '11px 12px', fontSize: 11, fontWeight: 900,
                    color: '#475569', letterSpacing: '0.05em', textTransform: 'uppercase',
                    cursor: 'pointer', whiteSpace: 'nowrap'
                  }}
                >
                  PATIENT NAME <span style={{ opacity: 0.45, fontSize: 10 }}>{sortField === 'patientName' ? (sortOrder === 'asc' ? '↑' : '↓') : '↕'}</span>
                </th>

                <th
                  onClick={() => handleSort('visitType')}
                  style={{
                    padding: '11px 10px', fontSize: 11, fontWeight: 900,
                    color: '#475569', letterSpacing: '0.05em', textTransform: 'uppercase',
                    cursor: 'pointer', whiteSpace: 'nowrap'
                  }}
                >
                  VISIT FOR <span style={{ opacity: 0.45, fontSize: 10 }}>{sortField === 'visitType' ? (sortOrder === 'asc' ? '↑' : '↓') : '↕'}</span>
                </th>

                <th
                  onClick={() => handleSort('doctorName')}
                  style={{
                    padding: '11px 10px', fontSize: 11, fontWeight: 900,
                    color: '#475569', letterSpacing: '0.05em', textTransform: 'uppercase',
                    cursor: 'pointer', whiteSpace: 'nowrap'
                  }}
                >
                  DOCTOR <span style={{ opacity: 0.45, fontSize: 10 }}>{sortField === 'doctorName' ? (sortOrder === 'asc' ? '↑' : '↓') : '↕'}</span>
                </th>

                <th
                  onClick={() => handleSort('age')}
                  style={{
                    padding: '11px 8px', fontSize: 11, fontWeight: 900,
                    color: '#475569', letterSpacing: '0.05em', textTransform: 'uppercase',
                    textAlign: 'center', cursor: 'pointer', whiteSpace: 'nowrap'
                  }}
                >
                  AGE <span style={{ opacity: 0.45, fontSize: 10 }}>{sortField === 'age' ? (sortOrder === 'asc' ? '↑' : '↓') : '↕'}</span>
                </th>

                <th
                  onClick={() => handleSort('gender')}
                  style={{
                    padding: '11px 8px', fontSize: 11, fontWeight: 900,
                    color: '#475569', letterSpacing: '0.05em', textTransform: 'uppercase',
                    textAlign: 'center', cursor: 'pointer', whiteSpace: 'nowrap'
                  }}
                >
                  SEX <span style={{ opacity: 0.45, fontSize: 10 }}>{sortField === 'gender' ? (sortOrder === 'asc' ? '↑' : '↓') : '↕'}</span>
                </th>

                <th
                  style={{
                    padding: '11px 10px', fontSize: 11, fontWeight: 900,
                    color: '#475569', letterSpacing: '0.05em', textTransform: 'uppercase',
                    textAlign: 'center', whiteSpace: 'nowrap'
                  }}
                >
                  ADDRESS
                </th>

                <th
                  style={{
                    padding: '11px 10px', fontSize: 11, fontWeight: 900,
                    color: '#475569', letterSpacing: '0.05em', textTransform: 'uppercase',
                    textAlign: 'center', whiteSpace: 'nowrap'
                  }}
                >
                  BILLING
                </th>

                <th
                  onClick={() => handleSort('status')}
                  style={{
                    padding: '11px 10px', fontSize: 11, fontWeight: 900,
                    color: '#475569', letterSpacing: '0.05em', textTransform: 'uppercase',
                    textAlign: 'center', cursor: 'pointer', whiteSpace: 'nowrap'
                  }}
                >
                  STATUS <span style={{ opacity: 0.45, fontSize: 10 }}>{sortField === 'status' ? (sortOrder === 'asc' ? '↑' : '↓') : '↕'}</span>
                </th>

                <th
                  style={{
                    padding: '11px 12px', fontSize: 11, fontWeight: 900,
                    color: '#475569', letterSpacing: '0.05em', textTransform: 'uppercase',
                    textAlign: 'center', whiteSpace: 'nowrap'
                  }}
                >
                  ACTION
                </th>
              </tr>
            </thead>

            <tbody>
              {filteredQueue.length === 0 ? (
                <tr>
                  <td colSpan={12} style={{ textAlign: 'center', padding: '50px 20px', color: '#94A3B8' }}>
                    <Users size={36} style={{ margin: '0 auto 10px', opacity: 0.4 }} />
                    <p style={{ fontWeight: 700, fontSize: 14, margin: 0 }}>No queue entries match the current filter.</p>
                    <button
                      onClick={handleResetFilters}
                      style={{
                        marginTop: 10,
                        background: '#0284C7', color: '#FFFFFF', border: 'none',
                        borderRadius: 8, padding: '6px 14px', fontSize: 12, fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Reset Filters
                    </button>
                  </td>
                </tr>
              ) : (
                paginatedQueue.map(item => {
                  const isWaiting = item.status === 'WAITING';
                  const isInSession = item.status === 'IN_SESSION' || item.status === 'CALLING';
                  const isCompleted = item.status === 'COMPLETED';
                  const isCancelled = item.status === 'CANCELLED';

                  return (
                    <tr
                      key={item.id}
                      style={{
                        borderBottom: '1px solid #F1F5F9',
                        background: isInSession && filterInProgress ? '#F0FDF4' : '#FFFFFF',
                        transition: 'background 0.15s ease'
                      }}
                    >
                      {/* TOKEN & CASE NO */}
                      <td style={{
                        position: 'sticky',
                        left: 0,
                        zIndex: 9,
                        background: isInSession && filterInProgress ? '#F0FDF4' : '#FFFFFF',
                        boxShadow: '2px 0 5px -2px rgba(0,0,0,0.08)',
                        padding: '11px 12px',
                        whiteSpace: 'nowrap'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background: '#EFF6FF',
                            color: '#2563EB',
                            fontWeight: 900,
                            fontSize: 11,
                            padding: '2px 7px',
                            borderRadius: 6,
                            border: '1px solid #BFDBFE'
                          }}>
                            {item.tokenDisplay || item.caseNumber.split('-')[0]}
                          </span>
                          <span style={{
                            fontWeight: 700,
                            fontSize: 11.5,
                            color: '#334155',
                            letterSpacing: '-0.01em'
                          }}>
                            {item.caseNumber}
                          </span>
                        </div>
                      </td>

                      {/* APPT TIME */}
                      <td style={{
                        padding: '11px 10px',
                        fontWeight: 600,
                        fontSize: 12,
                        color: '#475569',
                        whiteSpace: 'nowrap'
                      }}>
                        {item.appointmentTime || '--'}
                      </td>

                      {/* CHECK IN */}
                      <td style={{
                        padding: '11px 10px',
                        fontWeight: 600,
                        fontSize: 12,
                        color: '#475569',
                        whiteSpace: 'nowrap'
                      }}>
                        {item.checkInTime || '--'}
                      </td>

                      {/* PATIENT NAME */}
                      <td style={{ padding: '11px 12px', whiteSpace: 'nowrap' }}>
                        <Link
                          href={`/reception/patients/${item.patientId}`}
                          style={{
                            fontWeight: 800,
                            fontSize: 12.5,
                            color: '#0F172A',
                            letterSpacing: '0.01em',
                            textTransform: 'uppercase',
                            textDecoration: 'none'
                          }}
                        >
                          {item.patientName}
                        </Link>
                      </td>

                      {/* VISIT FOR */}
                      <td style={{
                        padding: '11px 10px',
                        fontWeight: 800,
                        fontSize: 11,
                        color: '#334155',
                        letterSpacing: '0.03em',
                        textTransform: 'uppercase',
                        whiteSpace: 'nowrap'
                      }}>
                        {item.visitType || 'CONSULTATION'}
                      </td>

                      {/* DOCTOR */}
                      <td style={{
                        padding: '11px 10px',
                        fontWeight: 600,
                        fontSize: 12,
                        color: '#334155',
                        whiteSpace: 'nowrap'
                      }}>
                        {item.doctorName}
                      </td>

                      {/* AGE */}
                      <td style={{
                        padding: '11px 8px',
                        fontWeight: 800,
                        fontSize: 12,
                        color: '#0F172A',
                        textAlign: 'center',
                        whiteSpace: 'nowrap'
                      }}>
                        {item.age !== undefined && item.age !== null ? item.age : '--'}
                      </td>

                      {/* SEX */}
                      <td style={{
                        padding: '11px 8px',
                        fontWeight: 800,
                        fontSize: 12,
                        color: '#0F172A',
                        textAlign: 'center',
                        whiteSpace: 'nowrap'
                      }}>
                        {item.gender || '--'}
                      </td>

                      {/* ADDRESS */}
                      <td style={{
                        padding: '11px 10px',
                        fontSize: 12,
                        color: '#94A3B8',
                        textAlign: 'center',
                        whiteSpace: 'nowrap'
                      }}>
                        {item.city && item.city.trim() ? item.city : '--'}
                      </td>

                      {/* BILLING */}
                      <td style={{ padding: '11px 10px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center' }}>
                          <div style={{
                            height: 4,
                            width: 36,
                            borderRadius: 9999,
                            marginBottom: 3,
                            background: item.billingStatus === 'PAID' ? '#22C55E' :
                                        item.billingStatus === 'FOC' ? '#3B82F6' :
                                        item.billingStatus === 'PARTIAL' ? '#F59E0B' : '#EF4444'
                          }} />
                          <span style={{
                            fontWeight: 900,
                            fontSize: 10.5,
                            letterSpacing: '0.04em',
                            textTransform: 'uppercase',
                            color: item.billingStatus === 'PAID' ? '#16A34A' :
                                   item.billingStatus === 'FOC' ? '#2563EB' :
                                   item.billingStatus === 'PARTIAL' ? '#D97706' : '#DC2626'
                          }}>
                            {item.billingStatus || 'PAID'}
                          </span>
                        </div>
                      </td>

                      {/* STATUS */}
                      <td style={{ padding: '11px 10px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        {isWaiting ? (
                          <span style={{
                            display: 'inline-block',
                            background: '#FEF3C7',
                            color: '#B45309',
                            border: '1px solid #FDE68A',
                            padding: '3px 10px',
                            borderRadius: 6,
                            fontWeight: 800,
                            fontSize: 10.5,
                            letterSpacing: '0.05em',
                            textTransform: 'uppercase'
                          }}>
                            WAITING
                          </span>
                        ) : isInSession ? (
                          <span style={{
                            display: 'inline-block',
                            background: '#DCFCE7',
                            color: '#15803D',
                            border: '1px solid #86EFAC',
                            padding: '3px 10px',
                            borderRadius: 6,
                            fontWeight: 800,
                            fontSize: 10.5,
                            letterSpacing: '0.05em',
                            textTransform: 'uppercase',
                            animation: filterInProgress ? 'pulse 1.2s infinite' : 'none'
                          }}>
                            {item.status === 'CALLING' ? 'CALLING' : 'IN PROGRESS'}
                          </span>
                        ) : isCompleted ? (
                          <span style={{
                            display: 'inline-block',
                            background: '#F1F5F9',
                            color: '#475569',
                            border: '1px solid #CBD5E1',
                            padding: '3px 10px',
                            borderRadius: 6,
                            fontWeight: 800,
                            fontSize: 10.5,
                            letterSpacing: '0.05em',
                            textTransform: 'uppercase'
                          }}>
                            COMPLETED
                          </span>
                        ) : isCancelled ? (
                          <span style={{
                            display: 'inline-block',
                            background: '#FFE4E6',
                            color: '#BE123C',
                            border: '1px solid #FECDD3',
                            padding: '3px 10px',
                            borderRadius: 6,
                            fontWeight: 800,
                            fontSize: 10.5,
                            letterSpacing: '0.05em',
                            textTransform: 'uppercase'
                          }}>
                            CANCELLED
                          </span>
                        ) : (
                          <QueueStatusBadge status={item.status} />
                        )}
                      </td>

                      {/* ACTION - Grid Aligned Slots */}
                      <td style={{ padding: '10px 12px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <div style={{
                          display: 'grid',
                          gridTemplateColumns: '46px 46px 42px 38px',
                          gap: 5,
                          alignItems: 'center',
                          justifyContent: 'center',
                          margin: '0 auto',
                          width: 'fit-content'
                        }}>
                          {/* Slot 1: VIT Button */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateVitals(item.id, !item.vitalsRecorded);
                              addNotification({
                                type: item.vitalsRecorded ? 'info' : 'success',
                                message: `Vitals ${item.vitalsRecorded ? 'marked pending' : 'recorded'} for ${item.patientName}`
                              });
                            }}
                            title="Toggle Vitals"
                            style={{
                              cursor: 'pointer',
                              height: 24,
                              width: 46,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              borderRadius: 6,
                              fontWeight: 800,
                              fontSize: 10.5,
                              letterSpacing: '0.01em',
                              border: item.vitalsRecorded ? '1px solid #BBF7D0' : '1px solid #FECDD3',
                              background: item.vitalsRecorded ? '#F0FDF4' : '#FFF1F2',
                              color: item.vitalsRecorded ? '#16A34A' : '#E11D48',
                              transition: 'all 0.15s ease',
                              boxSizing: 'border-box'
                            }}
                          >
                            {item.vitalsRecorded ? 'VIT ✓' : 'VIT ✗'}
                          </button>

                          {/* Slot 2: CMP Button */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateComplaints(item.id, !item.complaintsRecorded);
                              addNotification({
                                type: item.complaintsRecorded ? 'info' : 'success',
                                message: `Complaints ${item.complaintsRecorded ? 'marked pending' : 'recorded'} for ${item.patientName}`
                              });
                            }}
                            title="Toggle Complaints"
                            style={{
                              cursor: 'pointer',
                              height: 24,
                              width: 46,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              borderRadius: 6,
                              fontWeight: 800,
                              fontSize: 10.5,
                              letterSpacing: '0.01em',
                              border: item.complaintsRecorded ? '1px solid #BBF7D0' : '1px solid #FECDD3',
                              background: item.complaintsRecorded ? '#F0FDF4' : '#FFF1F2',
                              color: item.complaintsRecorded ? '#16A34A' : '#E11D48',
                              transition: 'all 0.15s ease',
                              boxSizing: 'border-box'
                            }}
                          >
                            {item.complaintsRecorded ? 'CMP ✓' : 'CMP ✗'}
                          </button>

                          {/* Slot 3: Room Action (Call / Start / Done or empty placeholder) */}
                          {item.status === 'WAITING' ? (
                            <button
                              onClick={() => handleCallPatient(item)}
                              title="Call to Doctor Room"
                              style={{
                                cursor: 'pointer',
                                height: 24,
                                width: 42,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderRadius: 6,
                                fontWeight: 800,
                                fontSize: 10.5,
                                border: '1px solid #0284C7',
                                background: '#F0F9FF',
                                color: '#0284C7',
                                boxSizing: 'border-box'
                              }}
                            >
                              Call
                            </button>
                          ) : item.status === 'CALLING' ? (
                            <button
                              onClick={() => handleStartConsultation(item)}
                              title="Patient Entered Room"
                              style={{
                                cursor: 'pointer',
                                height: 24,
                                width: 42,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderRadius: 6,
                                fontWeight: 800,
                                fontSize: 10.5,
                                border: '1px solid #16A34A',
                                background: '#F0FDF4',
                                color: '#16A34A',
                                boxSizing: 'border-box'
                              }}
                            >
                              Start
                            </button>
                          ) : item.status === 'IN_SESSION' ? (
                            <button
                              onClick={() => handleCompleteConsultation(item)}
                              title="Complete Visit"
                              style={{
                                cursor: 'pointer',
                                height: 24,
                                width: 42,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderRadius: 6,
                                fontWeight: 800,
                                fontSize: 10.5,
                                border: '1px solid #475569',
                                background: '#F8FAFC',
                                color: '#334155',
                                boxSizing: 'border-box'
                              }}
                            >
                              Done
                            </button>
                          ) : (
                            <span style={{ width: 42, height: 24, display: 'inline-block' }} />
                          )}

                          {/* Slot 4: Billing Pay Action (Pay or empty placeholder) */}
                          {item.billingStatus === 'PENDING' ? (
                            <button
                              onClick={() => setPayingEntry(item)}
                              title="Collect Consultation Fee"
                              style={{
                                cursor: 'pointer',
                                height: 24,
                                width: 38,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderRadius: 6,
                                fontWeight: 800,
                                fontSize: 10.5,
                                border: '1px solid #EA580C',
                                background: '#FFF7ED',
                                color: '#EA580C',
                                boxSizing: 'border-box'
                              }}
                            >
                              Pay
                            </button>
                          ) : (
                            <span style={{ width: 38, height: 24, display: 'inline-block' }} />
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
          pageSizeOptions={[10, 20, 50]}
          onPageSizeChange={setPageSize}
          className="px-5"
        />
      </div>

      {/* Collect Payment Modal */}
      {payingEntry && (
        <PaymentModal
          patient={patients.find(p => p.id === payingEntry.patientId) || {
            id: payingEntry.patientId,
            mrdNumber: 'MRD-UNKNOWN',
            firstName: payingEntry.patientName.split(' ')[0],
            lastName: payingEntry.patientName.split(' ')[1] || '',
            mobile: '9825100000',
            age: payingEntry.age,
            ageMonths: 0,
            ageDays: 0,
            gender: payingEntry.gender,
            language: 'Gujarati',
            createdAt: '2026-09-19'
          }}
          doctorName={payingEntry.doctorName}
          fee={500}
          onSuccess={() => {
            useQueueStore.setState(s => ({
              queue: s.queue.map(q => q.id === payingEntry.id ? { ...q, billingStatus: 'PAID' } : q)
            }));
            setPayingEntry(null);
          }}
          onClose={() => setPayingEntry(null)}
        />
      )}

      {/* Cancel Queue Entry Dialog */}
      {cancellingEntry && (
        <div className="modal-overlay" onClick={() => setCancellingEntry(null)}>
          <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title" style={{ color: 'var(--danger)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <AlertCircle size={18} /> Cancel Token {cancellingEntry.tokenDisplay}
              </span>
              <button className="btn btn-ghost btn-icon" onClick={() => setCancellingEntry(null)}>
                <X size={16} />
              </button>
            </div>

            <div className="modal-body">
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 14 }}>
                Are you sure you want to cancel the queue token for <strong>{cancellingEntry.patientName}</strong>?
              </p>

              <div className="form-group">
                <label className="form-label required">Cancellation Reason</label>
                <select
                  className="form-select"
                  value={cancelReason}
                  onChange={e => setCancelReason(e.target.value)}
                >
                  <option value="Patient Left Without Consultation">Patient Left Without Consultation</option>
                  <option value="Duplicate Token Issued">Duplicate Token Issued</option>
                  <option value="Doctor Emergency Unavailable">Doctor Emergency Unavailable</option>
                  <option value="Transferred to Hospital Casualty">Transferred to Hospital Casualty</option>
                  <option value="Fee Payment Refused">Fee Payment Refused</option>
                </select>
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setCancellingEntry(null)}>
                Keep In Queue
              </button>
              <button className="btn btn-danger" onClick={handleConfirmCancel}>
                Confirm Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
