'use client';
import { atomic } from '@/store/persistence';
import { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Activity, User, HeartPulse, Thermometer, Scale,
  Ruler, Droplets, AlertTriangle, CheckCircle2,
  Clock, ArrowLeft, Save, AlertCircle, FileText,
  ShieldAlert, ChevronRight, Lock, Search, ChevronDown, Check, X
} from 'lucide-react';
import { useQueueStore, usePatientStore, useConsultationStore, useUIStore, Patient, QueueEntry } from '@/store';
import { vitalsApi } from '@/services/apiClient';

function VitalsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const paramPatientId = searchParams.get('patientId');
  const paramCaseId = searchParams.get('caseId');

  const { queue, updateQueueEntry } = useQueueStore();
  const { patients, updatePatient } = usePatientStore();
  const { addNotification } = useUIStore();

  // Find targeted patient and queue entry
  const queueEntryFromCase = paramCaseId ? queue.find(q => q.caseNumber.toLowerCase() === paramCaseId.toLowerCase()) : null;

  const [selectedPatientId, setSelectedPatientId] = useState<string>(() => {
    if (paramCaseId) {
      const match = queue.find(q => q.caseNumber.toLowerCase() === paramCaseId.toLowerCase());
      if (match) return match.patientId;
    }
    if (paramPatientId) return paramPatientId;
    return queue.find(q => q.stage === 'NURSING' || !q.vitalsRecorded)?.patientId || patients[0]?.id || '';
  });

  useEffect(() => {
    if (paramCaseId) {
      const match = queue.find(q => q.caseNumber.toLowerCase() === paramCaseId.toLowerCase());
      if (match) {
        setSelectedPatientId(match.patientId);
        return;
      }
    }
    if (paramPatientId) {
      setSelectedPatientId(paramPatientId);
    }
  }, [paramPatientId, paramCaseId, queue]);

  const activeQueueEntry = queueEntryFromCase
    || queue.find(q => q.patientId === selectedPatientId && q.status !== 'COMPLETED');
  const selectedPatient = patients.find(p => p.id === (activeQueueEntry?.patientId || selectedPatientId));

  // Smart Search Combobox State
  const [smartSearchOpen, setSmartSearchOpen] = useState(false);
  const [smartSearchQuery, setSmartSearchQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Filter & prioritize patients for smart search
  const filteredPatients = useMemo(() => {
    const q = smartSearchQuery.trim().toLowerCase();

    // Prioritize patients: active in queue needing vitals first, then in queue, then alphabetical
    const sorted = [...patients].sort((a, b) => {
      const qA = queue.find(item => item.patientId === a.id && item.status !== 'COMPLETED');
      const qB = queue.find(item => item.patientId === b.id && item.status !== 'COMPLETED');
      const needVitalsA = qA && !qA.vitalsRecorded ? 1 : 0;
      const needVitalsB = qB && !qB.vitalsRecorded ? 1 : 0;
      if (needVitalsA !== needVitalsB) return needVitalsB - needVitalsA;
      if ((qA ? 1 : 0) !== (qB ? 1 : 0)) return (qB ? 1 : 0) - (qA ? 1 : 0);
      return a.firstName.localeCompare(b.firstName);
    });

    if (!q) return sorted;

    return sorted.filter(p => {
      const fullName = `${p.firstName} ${p.middleName || ''} ${p.lastName}`.toLowerCase();
      const mrd = (p.mrdNumber || '').toLowerCase();
      const mobile = (p.mobile || '').toLowerCase();
      const qItem = queue.find(item => item.patientId === p.id && item.status !== 'COMPLETED');
      const token = (qItem?.tokenDisplay || '').toLowerCase();
      const doctor = (qItem?.doctorName || '').toLowerCase();

      return fullName.includes(q)
        || mrd.includes(q)
        || mobile.includes(q)
        || token.includes(q)
        || doctor.includes(q);
    });
  }, [patients, queue, smartSearchQuery]);

  // Click outside to close smart search dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setSmartSearchOpen(false);
      }
    }
    if (smartSearchOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [smartSearchOpen]);

  // Handle patient selection from smart search
  const handleSelectPatient = (patientId: string) => {
    setSelectedPatientId(patientId);
    setSmartSearchOpen(false);
    setSmartSearchQuery('');
    setHighlightedIndex(0);
    router.replace(`/nursing/vitals?patientId=${patientId}`);
  };

  // Keyboard navigation for smart search
  const handleSearchKeyDown = (e: React.KeyboardEvent) => {
    if (!smartSearchOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        e.preventDefault();
        setSmartSearchOpen(true);
        setTimeout(() => searchInputRef.current?.focus(), 50);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev < filteredPatients.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev > 0 ? prev - 1 : filteredPatients.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredPatients[highlightedIndex]) {
        handleSelectPatient(filteredPatients[highlightedIndex].id);
      }
    } else if (e.key === 'Escape') {
      setSmartSearchOpen(false);
    }
  };

  // Vitals State
  const [height, setHeight] = useState<string>('');
  const [weight, setWeight] = useState<string>('');
  const [temperature, setTemperature] = useState<string>('');
  const [pulse, setPulse] = useState<string>('');
  const [bpSystolic, setBpSystolic] = useState<string>('');
  const [bpDiastolic, setBpDiastolic] = useState<string>('');
  const [spo2, setSpo2] = useState<string>('');

  // Complaints & Clinical History State
  const [presentComplaint, setPresentComplaint] = useState('');
  const [durationValue, setDurationValue] = useState('3');
  const [durationUnit, setDurationUnit] = useState<'Days' | 'Months' | 'Years'>('Days');
  const [severity, setSeverity] = useState<'Mild' | 'Moderate' | 'Severe'>('Moderate');
  const [onset, setOnset] = useState<'Sudden' | 'Gradual' | 'Insidious'>('Gradual');
  const [aggravatingFactors, setAggravatingFactors] = useState('');
  const [relievingFactors, setRelievingFactors] = useState('');
  const [pastMedical, setPastMedical] = useState('');
  const [pastSurgical, setPastSurgical] = useState('');
  const [currentMedications, setCurrentMedications] = useState('');
  const [allergies, setAllergies] = useState('');
  const [nursingNotes, setNursingNotes] = useState('');

  const [historicalVitals, setHistoricalVitals] = useState<Array<{id: string; date: string; height: number; weight: number; bmi: number; temp: number; pulse: number; bp: string; spo2: number; by: string}>>([]);

  // Prefill vitals and complaints if already recorded at check-in
  useEffect(() => {
    if (activeQueueEntry) {
      if (activeQueueEntry.vitals) {
        if (activeQueueEntry.vitals.temperature) setTemperature(String(activeQueueEntry.vitals.temperature));
        if (activeQueueEntry.vitals.pulse) setPulse(String(activeQueueEntry.vitals.pulse));
        if (activeQueueEntry.vitals.spo2) setSpo2(String(activeQueueEntry.vitals.spo2));
        if (activeQueueEntry.vitals.weight) setWeight(String(activeQueueEntry.vitals.weight));
        if (activeQueueEntry.vitals.height) setHeight(String(activeQueueEntry.vitals.height));
        if (activeQueueEntry.vitals.bloodPressure) {
          const parts = activeQueueEntry.vitals.bloodPressure.split('/');
          if (parts[0]) setBpSystolic(parts[0]);
          if (parts[1]) setBpDiastolic(parts[1]);
        }
      }
      if (activeQueueEntry.complaints && activeQueueEntry.complaints.length > 0) {
        setPresentComplaint(activeQueueEntry.complaints.join(', '));
      } else if (activeQueueEntry.complaintNotes) {
        setPresentComplaint(activeQueueEntry.complaintNotes);
      }
    }
  }, [activeQueueEntry]);

  // Reactive BMI Calculation
  const bmiCalculation = useMemo(() => {
    const h = parseFloat(height);
    const w = parseFloat(weight);
    if (!h || !w || h <= 0 || w <= 0) return { bmi: null, category: 'N/A', color: '#64748B' };
    const hMeters = h / 100;
    const score = parseFloat((w / (hMeters * hMeters)).toFixed(1));
    let category = 'Normal';
    let color = '#059669';

    if (score < 18.5) {
      category = 'Underweight';
      color = '#3B82F6';
    } else if (score >= 25 && score < 30) {
      category = 'Overweight';
      color = '#D97706';
    } else if (score >= 30) {
      category = 'Obese';
      color = '#DC2626';
    }

    return { bmi: score, category, color };
  }, [height, weight]);

  // Critical Value Alerts
  const tempVal = parseFloat(temperature);
  const pulseVal = parseInt(pulse);
  const sysVal = parseInt(bpSystolic);
  const diaVal = parseInt(bpDiastolic);
  const spo2Val = parseInt(spo2);

  const isFever = tempVal >= 100.4;
  const isHighFever = tempVal >= 102.0;
  const isPulseAbnormal = pulseVal > 100 || pulseVal < 60;
  const isHypertension = sysVal >= 140 || diaVal >= 90;
  const isHypertensiveCrisis = sysVal >= 160 || diaVal >= 100;
  const isHypotension = sysVal < 90 || diaVal < 60;
  const isHypoxia = spo2Val < 95;
  const isCriticalHypoxia = spo2Val < 92;

  // Lock check: if doctor has chart open
  const isChartLocked = activeQueueEntry?.status === 'IN_SESSION';

  const handleSaveVitals = () => {
    if (!activeQueueEntry || !selectedPatient || isChartLocked) { alert('Select an unlocked encounter.'); return; }
    if ([temperature, pulse, bpSystolic, bpDiastolic, spo2].some(v => !Number.isFinite(Number(v)) || Number(v) <= 0) || Number(spo2) > 100) { alert('Enter valid positive vital values; SpO2 cannot exceed 100.'); return; }
    try { atomic(() => {

    if (!temperature || !pulse || !bpSystolic || !bpDiastolic || !spo2) {
      alert('Please fill all mandatory physiological vitals (Temperature, Pulse, Blood Pressure, SpO2).');
      return;
    }

    // Save to historical audit
    const newRecord = {
      id: `v-${Date.now()}`,
      date: `${new Date().toLocaleDateString('en-GB')} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      height: parseFloat(height) || 0,
      weight: parseFloat(weight) || 0,
      bmi: bmiCalculation.bmi || 0,
      temp: tempVal,
      pulse: pulseVal,
      bp: `${bpSystolic}/${bpDiastolic}`,
      spo2: spo2Val,
      by: 'Nurse Bhavna'
    };

    setHistoricalVitals([newRecord, ...historicalVitals]);

    // Update active queue entry
    if (activeQueueEntry) {
      updateQueueEntry(activeQueueEntry.id, {
        vitalsRecorded: true,
        complaintsRecorded: true,
        stage: 'DOCTOR',
        complaints: [presentComplaint],
        complaintNotes: `${presentComplaint} (${severity}, ${onset}). Aggravating: ${aggravatingFactors}. Relieving: ${relievingFactors}. Notes: ${nursingNotes}`,
        vitals: {
          height: parseFloat(height),
          weight: parseFloat(weight),
          bmi: bmiCalculation.bmi || undefined,
          temperature: tempVal,
          pulse: pulseVal,
          bloodPressure: `${bpSystolic}/${bpDiastolic}`,
          spo2: spo2Val,
          recordedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          recordedBy: 'Nurse Bhavna'
        }
      });

      const existingSession = useConsultationStore.getState().sessions[activeQueueEntry.caseNumber];
      if (existingSession) useConsultationStore.getState().saveSession({ ...existingSession,
        vitals: { temperature, pulse, bpSystolic, bpDiastolic, spo2, weight, height },
        complaints: { ...existingSession.complaints, presentComplaint, durationDays: durationUnit === 'Days' ? Number(durationValue) : 0, durationMonths: durationUnit === 'Months' ? Number(durationValue) : 0, durationYears: durationUnit === 'Years' ? Number(durationValue) : 0, severity: severity.toUpperCase() as 'MILD' | 'MODERATE' | 'SEVERE', onset, aggravatingFactors, relievingFactors },
        history: { ...existingSession.history, pastMedical, pastSurgical, currentMedications, allergies }, notes: { ...existingSession.notes, nursingNotes }
      });
      // Synchronize consultation store session
      useConsultationStore.getState().initSession(
        activeQueueEntry.caseNumber,
        selectedPatient,
        {
          id: activeQueueEntry.doctorId || 'doc-1',
          name: activeQueueEntry.doctorName || 'Dr. Raj Valaki',
          specialization: 'General',
          initials: 'DR',
          avatarColor: '#036d92',
          room: 'Room 1'
        },
        {
          vitals: {
            temperature: String(tempVal),
            pulse: String(pulseVal),
            bpSystolic: String(bpSystolic),
            bpDiastolic: String(bpDiastolic),
            spo2: String(spo2Val),
            weight: String(weight),
            height: String(height)
          },
          complaints: {
            presentComplaint,
            durationYears: durationUnit === 'Years' ? (parseInt(durationValue) || 0) : 0,
            durationMonths: durationUnit === 'Months' ? (parseInt(durationValue) || 0) : 0,
            durationDays: durationUnit === 'Days' ? (parseInt(durationValue) || 1) : 1,
            severity: severity.toUpperCase() as any,
            onset,
            aggravatingFactors,
            relievingFactors
          },
          history: {
            pastMedical,
            pastSurgical,
            allergies,
            currentMedications
          }
        }
      );
      // Persist vitals to PostgreSQL backend so Doctor & Billing on other devices see them immediately
      vitalsApi.record({
        patient_id: selectedPatient.id,
        queue_id: activeQueueEntry.id,
        case_id: activeQueueEntry.caseNumber,
        bp_systolic: parseInt(bpSystolic, 10) || undefined,
        bp_diastolic: parseInt(bpDiastolic, 10) || undefined,
        pulse: pulseVal || undefined,
        temperature: tempVal || undefined,
        spo2: spo2Val || undefined,
        weight: parseFloat(weight) || undefined,
        height: parseFloat(height) || undefined,
        bmi: bmiCalculation.bmi || undefined,
        recorded_by: 'Nurse Bhavna',
        notes: nursingNotes || presentComplaint || '',
      }).catch(() => {});
    }

    addNotification({
      type: 'success',
      message: `Vitals & Complaints recorded for ${selectedPatient.firstName} ${selectedPatient.lastName}. Case transferred to DOCTOR queue!`
    });

    }); router.push('/nursing/dashboard');
    } catch (error) { alert(error instanceof Error ? error.message : 'Unable to save triage.'); }
  };

  if (!selectedPatient) {
    return (
      <div className="page-container" style={{ width: '100%', padding: '40px 20px', textAlign: 'center' }}>
        <h1 className="page-title" style={{ fontSize: 24, fontWeight: 900, color: '#0F172A', marginBottom: 16 }}>
          Pre-Consultation Vitals & Clinical Intake
        </h1>
        <div className="card" style={{ padding: '50px 20px', borderRadius: 20 }}>
          <Activity size={44} color="#059669" style={{ margin: '0 auto 14px', opacity: 0.6 }} />
          <h2 style={{ fontSize: 20, fontWeight: 800, color: '#0F172A' }}>No Patient Selected for Triage</h2>
          <p style={{ color: '#64748B', marginTop: 8, fontSize: 13.5 }}>
            There are currently no patients checked in or registered in the hospital database.
          </p>
          <div style={{ marginTop: 24, display: 'flex', gap: 12, justifyContent: 'center' }}>
            <Link href="/reception/checkin">
              <button className="btn btn-primary" style={{ background: '#059669', borderColor: '#059669' }}>
                Go to Reception Check-In
              </button>
            </Link>
            <Link href="/nursing/dashboard">
              <button className="btn btn-outline" style={{ borderColor: '#059669', color: '#059669' }}>
                Nursing Dashboard
              </button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container" style={{ width: '100%', padding: '24px 20px' }}>
      {/* Top Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 14 }}>
        <div>
          <Link href="/nursing/dashboard" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: '#059669', marginBottom: 6 }}>
            <ArrowLeft size={14} /> Back to Nursing Dashboard
          </Link>
          <h1 className="page-title" style={{ fontSize: 22, fontWeight: 900, color: '#0F172A', margin: 0 }}>
            Pre-Consultation Vitals & Clinical Intake
          </h1>
        </div>

        {/* Smart Search Patient Switcher */}
        <div
          ref={searchContainerRef}
          className="nursing-patient-select-wrapper"
          style={{ position: 'relative', minWidth: 320, maxWidth: '100%' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
            <label style={{ fontSize: 12, fontWeight: 700, color: '#475569', display: 'flex', alignItems: 'center', gap: 5 }}>
              <User size={13} color="#059669" /> Patient Smart Search:
            </label>
            {activeQueueEntry?.tokenDisplay && (
              <span style={{ fontSize: 11, background: '#DCFCE7', color: '#15803D', fontWeight: 800, padding: '1px 8px', borderRadius: 10 }}>
                Token {activeQueueEntry.tokenDisplay}
              </span>
            )}
          </div>

          {/* Combobox Trigger Button / Input Bar */}
          <div
            onClick={() => {
              setSmartSearchOpen(true);
              setTimeout(() => searchInputRef.current?.focus(), 50);
            }}
            onKeyDown={handleSearchKeyDown}
            tabIndex={0}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              padding: '7px 12px',
              background: '#FFFFFF',
              border: smartSearchOpen ? '2px solid #059669' : '1.5px solid #CBD5E1',
              borderRadius: 10,
              cursor: 'pointer',
              boxShadow: smartSearchOpen ? '0 0 0 3px rgba(5, 150, 105, 0.15)' : '0 1px 3px rgba(0,0,0,0.04)',
              transition: 'all 0.15s ease',
              minHeight: 40
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
              <Search size={15} color="#059669" className="shrink-0" />
              {smartSearchOpen ? (
                <input
                  ref={searchInputRef}
                  type="text"
                  value={smartSearchQuery}
                  onChange={e => {
                    setSmartSearchQuery(e.target.value);
                    setHighlightedIndex(0);
                  }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Type name, MRD, mobile, or token..."
                  style={{
                    border: 'none',
                    outline: 'none',
                    background: 'transparent',
                    fontSize: 13,
                    fontWeight: 700,
                    color: '#0F172A',
                    width: '100%',
                    padding: 0
                  }}
                  onClick={e => e.stopPropagation()}
                />
              ) : selectedPatient ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  <span style={{ fontSize: 13, fontWeight: 800, color: '#0F172A' }}>
                    {selectedPatient.firstName} {selectedPatient.lastName}
                  </span>
                  <span style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>
                    ({selectedPatient.mrdNumber})
                  </span>
                  {activeQueueEntry && (
                    <span style={{ fontSize: 11, color: '#059669', fontWeight: 700 }}>
                      • Token {activeQueueEntry.tokenDisplay}
                    </span>
                  )}
                </div>
              ) : (
                <span style={{ fontSize: 13, color: '#94A3B8', fontWeight: 500 }}>
                  Select or search patient...
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              {smartSearchQuery && smartSearchOpen && (
                <button
                  type="button"
                  onClick={e => {
                    e.stopPropagation();
                    setSmartSearchQuery('');
                    searchInputRef.current?.focus();
                  }}
                  style={{ background: 'none', border: 'none', color: '#94A3B8', cursor: 'pointer', padding: 2, display: 'flex', alignItems: 'center' }}
                  title="Clear search"
                >
                  <X size={14} />
                </button>
              )}
              <ChevronDown
                size={16}
                color="#64748B"
                style={{
                  transform: smartSearchOpen ? 'rotate(180deg)' : 'none',
                  transition: 'transform 0.2s ease'
                }}
              />
            </div>
          </div>

          {/* Floating Results Popover Dropdown */}
          {smartSearchOpen && (
            <div
              style={{
                position: 'absolute',
                top: 'calc(100% + 6px)',
                left: 0,
                right: 0,
                background: '#FFFFFF',
                borderRadius: 12,
                border: '1.5px solid #E2E8F0',
                boxShadow: '0 12px 30px rgba(15, 23, 42, 0.16)',
                zIndex: 100,
                maxHeight: 340,
                overflowY: 'auto',
                padding: '6px 0',
                animation: 'fadeIn 0.15s ease'
              }}
            >
              {/* Header hint */}
              <div style={{ padding: '6px 14px', fontSize: 11, fontWeight: 700, color: '#64748B', borderBottom: '1px solid #F1F5F9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>{filteredPatients.length} Patients Available</span>
                {smartSearchQuery && (
                  <span style={{ color: '#059669' }}>Filtered by "{smartSearchQuery}"</span>
                )}
              </div>

              {filteredPatients.length === 0 ? (
                <div style={{ padding: '24px 16px', textAlign: 'center', color: '#64748B' }}>
                  <Search size={24} style={{ margin: '0 auto 6px', color: '#CBD5E1' }} />
                  <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: '#1E293B' }}>
                    No patient found matching "{smartSearchQuery}"
                  </p>
                  <p style={{ margin: '4px 0 0', fontSize: 11, color: '#94A3B8' }}>
                    Try searching by first name, last name, MRD, or mobile
                  </p>
                </div>
              ) : (
                filteredPatients.map((p, idx) => {
                  const q = queue.find(item => item.patientId === p.id && item.status !== 'COMPLETED');
                  const isSelected = p.id === selectedPatient?.id;
                  const isHighlighted = idx === highlightedIndex;
                  const needsVitals = q && !q.vitalsRecorded;

                  return (
                    <div
                      key={p.id}
                      onClick={() => handleSelectPatient(p.id)}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      style={{
                        padding: '9px 14px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        cursor: 'pointer',
                        background: isSelected
                          ? '#ECFDF5'
                          : isHighlighted
                          ? '#F8FAFC'
                          : 'transparent',
                        borderLeft: isSelected
                          ? '3px solid #059669'
                          : '3px solid transparent',
                        transition: 'background 0.1s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                        {/* Initials Avatar */}
                        <div
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: '50%',
                            background: needsVitals ? '#FEF3C7' : isSelected ? '#D1FAE5' : '#F1F5F9',
                            color: needsVitals ? '#D97706' : isSelected ? '#059669' : '#475569',
                            fontWeight: 800,
                            fontSize: 12,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0
                          }}
                        >
                          {p.firstName[0]}{p.lastName[0]}
                        </div>

                        {/* Name and Demographics */}
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 13, fontWeight: isSelected ? 800 : 700, color: '#0F172A' }}>
                              {p.firstName} {p.lastName}
                            </span>
                            <span style={{ fontSize: 11, color: '#64748B', fontWeight: 500 }}>
                              {p.age}Y/{p.gender}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: '#64748B', marginTop: 1 }}>
                            <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{p.mrdNumber}</span>
                            {p.mobile && <span>• 📱 {p.mobile}</span>}
                          </div>
                        </div>
                      </div>

                      {/* Right Badges */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                        {q ? (
                          <div style={{ textAlign: 'right' }}>
                            <span style={{
                              display: 'inline-block',
                              fontSize: 10.5,
                              fontWeight: 800,
                              background: '#F0F9FF',
                              color: '#0284C7',
                              border: '1px solid #BAE6FD',
                              padding: '1px 6px',
                              borderRadius: 6
                            }}>
                              Token {q.tokenDisplay}
                            </span>
                            {needsVitals ? (
                              <span style={{
                                display: 'block',
                                fontSize: 9.5,
                                fontWeight: 800,
                                color: '#D97706',
                                marginTop: 2
                              }}>
                                ⏳ Needs Vitals
                              </span>
                            ) : (
                              <span style={{
                                display: 'block',
                                fontSize: 9.5,
                                fontWeight: 700,
                                color: '#16A34A',
                                marginTop: 2
                              }}>
                                ✓ Vitals Done
                              </span>
                            )}
                          </div>
                        ) : (
                          <span style={{ fontSize: 11, color: '#94A3B8' }}>OPD File</span>
                        )}

                        {isSelected && (
                          <Check size={16} color="#059669" style={{ marginLeft: 4 }} />
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {/* Doctor Case Lock Warning Wall */}
      {isChartLocked && (
        <div style={{
          padding: '16px 20px', borderRadius: 16, marginBottom: 20,
          background: '#FFF1F2', border: '1.5px solid #FCA5A5', color: '#991B1B',
          display: 'flex', alignItems: 'center', gap: 14
        }}>
          <Lock size={24} color="#DC2626" className="shrink-0" />
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 900, fontSize: 14 }}>
              Clinical Chart Locked 🔒 (Doctor Active Consultation in Progress)
            </div>
            <div style={{ fontSize: 12, marginTop: 2, color: '#B91C1C' }}>
              Dr. Raj Valaki has opened this patient's consultation file in Cabin 1. Front-desk and nursing modifications are locked out to prevent concurrency write collisions.
            </div>
          </div>
          <Link href="/nursing/dashboard">
            <button className="btn btn-outline btn-sm" style={{ borderColor: '#F87171', color: '#991B1B' }}>
              Return to Dashboard
            </button>
          </Link>
        </div>
      )}

      {/* 4.1 Patient Demographics Banner */}
      <div className="card nursing-patient-card" style={{
        padding: '16px 20px', borderRadius: 16, border: '1px solid #E2E8F0',
        background: '#FFFFFF', marginBottom: 24, boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <div style={{
              width: 50, height: 50, borderRadius: 14, background: '#059669', color: '#FFFFFF',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: 18,
              flexShrink: 0
            }}>
              {selectedPatient.firstName[0]}{selectedPatient.lastName[0]}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 900, fontSize: 16, color: '#0F172A' }}>
                  {selectedPatient.firstName} {selectedPatient.middleName || ''} {selectedPatient.lastName}
                </span>
                <span style={{
                  background: '#ecfdf5', color: '#059669', fontSize: 11, fontWeight: 800,
                  padding: '2px 8px', borderRadius: 999, border: '1px solid #a7f3d0',
                  whiteSpace: 'nowrap'
                }}>
                  Pre-Consultation Workflow
                </span>
              </div>
              <div style={{
                fontSize: 12, color: '#64748B', marginTop: 6,
                display: 'flex', flexWrap: 'wrap', gap: '6px 14px', alignItems: 'center'
              }}>
                <span style={{ whiteSpace: 'nowrap' }}>MRD: <strong style={{ color: '#0F172A' }}>{selectedPatient.mrdNumber}</strong></span>
                <span style={{ whiteSpace: 'nowrap' }}>Age/Gender: <strong>{selectedPatient.age}Y / {selectedPatient.gender}</strong></span>
                <span style={{ whiteSpace: 'nowrap' }}>Blood: <strong>{selectedPatient.bloodGroup || 'O+'}</strong></span>
                <span style={{ whiteSpace: 'nowrap' }}>Mobile: <strong>{selectedPatient.mobile}</strong></span>
                {activeQueueEntry && <span style={{ whiteSpace: 'nowrap' }}>Token: <strong style={{ color: '#059669' }}>{activeQueueEntry.tokenDisplay}</strong></span>}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span style={{
              padding: '6px 12px', borderRadius: 8, fontSize: 11.5, fontWeight: 700,
              background: '#F1F5F9', color: '#334155', whiteSpace: 'nowrap'
            }}>
              Assigned: {activeQueueEntry?.doctorName || 'Dr. Raj Valaki'}
            </span>
          </div>
        </div>
      </div>

      {/* Two Column Workspace: Left Vitals Suite & BMI + Right Complaints & History */}
      <div className="nursing-vitals-workspace" style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 24, alignItems: 'start' }}>
        {/* Left Column: Vitals Measurement Suite */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Card: Vitals Entry */}
          <div className="card" style={{ borderRadius: 18, border: '1px solid #E2E8F0', overflow: 'hidden' }}>
            <div style={{
              padding: '14px 20px', borderBottom: '1px solid #E2E8F0', background: '#F8FAFC',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 14, color: '#0F172A' }}>
                <Activity size={17} color="#059669" /> Physiological Vitals Entry
              </div>
              <span style={{ fontSize: 11, color: '#64748B' }}>* Indicates mandatory clinical parameter</span>
            </div>

            <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Row 1: Height, Weight & Calculated BMI */}
              <div className="nursing-vitals-grid-3">
                <div>
                  <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Ruler size={13} color="#64748B" /> Height (cm)
                  </label>
                  <input
                    type="number"
                    className="form-input"
                    value={height}
                    onChange={e => setHeight(e.target.value)}
                    placeholder="165"
                    disabled={isChartLocked}
                  />
                </div>

                <div>
                  <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Scale size={13} color="#64748B" /> Weight (kg)
                  </label>
                  <input
                    type="number"
                    className="form-input"
                    value={weight}
                    onChange={e => setWeight(e.target.value)}
                    placeholder="68"
                    disabled={isChartLocked}
                  />
                </div>

                {/* BMI Engine Output */}
                <div>
                  <label className="form-label">Auto-Calculated BMI</label>
                  <div style={{
                    padding: '8px 12px', background: '#F8FAFC', border: '1px solid #E2E8F0',
                    borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 38
                  }}>
                    <span style={{ fontWeight: 900, fontSize: 15, color: bmiCalculation.color }}>
                      {bmiCalculation.bmi ?? '—'}
                    </span>
                    <span style={{
                      fontSize: 10, fontWeight: 800, textTransform: 'uppercase',
                      padding: '2px 6px', borderRadius: 4, background: `${bmiCalculation.color}15`, color: bmiCalculation.color
                    }}>
                      {bmiCalculation.category}
                    </span>
                  </div>
                </div>
              </div>

              {/* Row 2: Temperature, Pulse, Blood Pressure */}
              <div className="nursing-vitals-grid-bp">
                <div>
                  <label className="form-label required" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Thermometer size={13} color="#059669" /> Temp (°F) *
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    className="form-input"
                    style={{ borderColor: isHighFever ? '#EF4444' : isFever ? '#F59E0B' : undefined }}
                    placeholder="98.6"
                    value={temperature}
                    onChange={e => setTemperature(e.target.value)}
                    disabled={isChartLocked}
                  />
                  {isHighFever ? (
                    <span style={{ fontSize: 10, color: '#DC2626', fontWeight: 800, marginTop: 2, display: 'block' }}>
                      ⚠ High Fever ({tempVal}°F)
                    </span>
                  ) : isFever ? (
                    <span style={{ fontSize: 10, color: '#D97706', fontWeight: 700, marginTop: 2, display: 'block' }}>
                      ⚠ Mild Fever
                    </span>
                  ) : null}
                </div>

                <div>
                  <label className="form-label required" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <HeartPulse size={13} color="#059669" /> Pulse (bpm) *
                  </label>
                  <input
                    type="number"
                    className="form-input"
                    style={{ borderColor: isPulseAbnormal ? '#EF4444' : undefined }}
                    placeholder="72"
                    value={pulse}
                    onChange={e => setPulse(e.target.value)}
                    disabled={isChartLocked}
                  />
                  {isPulseAbnormal && (
                    <span style={{ fontSize: 10, color: '#DC2626', fontWeight: 800, marginTop: 2, display: 'block' }}>
                      ⚠ {pulseVal > 100 ? 'Tachycardia' : 'Bradycardia'}
                    </span>
                  )}
                </div>

                <div>
                  <label className="form-label required">Blood Pressure (mmHg) *</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="number"
                      className="form-input"
                      style={{ textAlign: 'center', borderColor: isHypertensiveCrisis ? '#EF4444' : undefined }}
                      placeholder="120"
                      value={bpSystolic}
                      onChange={e => setBpSystolic(e.target.value)}
                      disabled={isChartLocked}
                    />
                    <span style={{ fontWeight: 800, color: '#64748B' }}>/</span>
                    <input
                      type="number"
                      className="form-input"
                      style={{ textAlign: 'center', borderColor: isHypertensiveCrisis ? '#EF4444' : undefined }}
                      placeholder="80"
                      value={bpDiastolic}
                      onChange={e => setBpDiastolic(e.target.value)}
                      disabled={isChartLocked}
                    />
                  </div>
                  {isHypertensiveCrisis ? (
                    <span style={{ fontSize: 10, color: '#DC2626', fontWeight: 900, marginTop: 2, display: 'block' }}>
                      🚨 Hypertensive Crisis Alert!
                    </span>
                  ) : isHypertension ? (
                    <span style={{ fontSize: 10, color: '#D97706', fontWeight: 700, marginTop: 2, display: 'block' }}>
                      ⚠ Elevated BP ({sysVal}/{diaVal})
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Row 3: Oxygen SpO2 */}
              <div className="nursing-vitals-grid-2">
                <div>
                  <label className="form-label required" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Droplets size={13} color="#059669" /> Blood Oxygen SpO2 (%) *
                  </label>
                  <input
                    type="number"
                    className="form-input"
                    style={{ borderColor: isCriticalHypoxia ? '#EF4444' : isHypoxia ? '#F59E0B' : undefined }}
                    placeholder="98"
                    value={spo2}
                    onChange={e => setSpo2(e.target.value)}
                    disabled={isChartLocked}
                  />
                  {isCriticalHypoxia ? (
                    <span style={{ fontSize: 10, color: '#DC2626', fontWeight: 900, marginTop: 2, display: 'block' }}>
                      🚨 Critical Hypoxia Alert ({spo2Val}%)! Administer O2.
                    </span>
                  ) : isHypoxia ? (
                    <span style={{ fontSize: 10, color: '#D97706', fontWeight: 700, marginTop: 2, display: 'block' }}>
                      ⚠ Low Oxygen Saturation
                    </span>
                  ) : null}
                </div>

                <div>
                  <label className="form-label">Triage Readiness Badge</label>
                  <div style={{
                    padding: '8px 12px', background: '#ecfdf5', border: '1px solid #a7f3d0',
                    borderRadius: 8, display: 'flex', alignItems: 'center', gap: 6, height: 38
                  }}>
                    <CheckCircle2 size={16} color="#059669" />
                    <span style={{ fontSize: 12, fontWeight: 800, color: '#059669' }}>
                      Physiological Parameters Complete
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4.5 Historical Vitals Audit Table */}
          <div className="card" style={{ borderRadius: 18, border: '1px solid #E2E8F0', overflow: 'hidden' }}>
            <div style={{
              padding: '12px 18px', borderBottom: '1px solid #E2E8F0', background: '#F8FAFC',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center'
            }}>
              <span style={{ fontWeight: 800, fontSize: 13, color: '#0F172A' }}>
                Historical Vitals Log (Last {historicalVitals.length} Recorded Visits)
              </span>
              <span style={{ fontSize: 11, color: '#64748B' }}>Audit Ledger</span>
            </div>

            <div className="table-responsive">
              <table className="table" style={{ margin: 0, fontSize: 12 }}>
                <thead>
                  <tr style={{ background: '#FFFFFF' }}>
                    <th style={{ padding: '8px 12px' }}>Date & Time</th>
                    <th>Height/Weight</th>
                    <th>BMI</th>
                    <th>Temp</th>
                    <th>Pulse</th>
                    <th>BP</th>
                    <th>SpO2</th>
                    <th>Nurse</th>
                  </tr>
                </thead>
                <tbody>
                  {historicalVitals.map(v => (
                    <tr key={v.id}>
                      <td style={{ padding: '8px 12px', fontWeight: 700, color: '#334155' }}>{v.date}</td>
                      <td>{v.height}cm / {v.weight}kg</td>
                      <td><span style={{ fontWeight: 800, color: '#059669' }}>{v.bmi}</span></td>
                      <td>{v.temp}°F</td>
                      <td>{v.pulse} bpm</td>
                      <td><strong>{v.bp}</strong></td>
                      <td>{v.spo2}%</td>
                      <td style={{ color: '#64748B' }}>{v.by}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column: 4.4 Clinical History & Complaints Form */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="card" style={{ borderRadius: 18, border: '1px solid #E2E8F0', overflow: 'hidden' }}>
            <div style={{
              padding: '14px 20px', borderBottom: '1px solid #E2E8F0', background: '#F8FAFC',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 14, color: '#0F172A' }}>
                <FileText size={17} color="#059669" /> Chief Complaints & History
              </div>
              <span className="badge badge-success" style={{ fontSize: 10 }}>Intake Ready</span>
            </div>

            <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Present Complaint */}
              <div className="form-group">
                <label className="form-label required">Presenting Chief Complaint</label>
                <textarea
                  rows={2}
                  className="form-textarea"
                  value={presentComplaint}
                  onChange={e => setPresentComplaint(e.target.value)}
                  disabled={isChartLocked}
                />
              </div>

              {/* Duration Triad & Severity */}
              <div className="nursing-complaints-duration-grid">
                <div>
                  <label className="form-label">Duration</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="number"
                      className="form-input"
                      style={{ width: 55, minWidth: 45 }}
                      value={durationValue}
                      onChange={e => setDurationValue(e.target.value)}
                      disabled={isChartLocked}
                    />
                    <select
                      className="form-select"
                      style={{ flex: 1, minWidth: 0 }}
                      value={durationUnit}
                      onChange={e => setDurationUnit(e.target.value as any)}
                      disabled={isChartLocked}
                    >
                      <option value="Days">Days</option>
                      <option value="Months">Months</option>
                      <option value="Years">Years</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="form-label">Severity Level</label>
                  <select
                    className="form-select"
                    value={severity}
                    onChange={e => setSeverity(e.target.value as any)}
                    disabled={isChartLocked}
                  >
                    <option value="Mild">Mild</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Severe">Severe</option>
                  </select>
                </div>
              </div>

              {/* Onset, Aggravating & Relieving Factors */}
              <div className="nursing-complaints-onset-grid">
                <div>
                  <label className="form-label">Onset</label>
                  <select
                    className="form-select"
                    value={onset}
                    onChange={e => setOnset(e.target.value as any)}
                    disabled={isChartLocked}
                  >
                    <option value="Gradual">Gradual</option>
                    <option value="Sudden">Sudden</option>
                    <option value="Insidious">Insidious</option>
                  </select>
                </div>

                <div>
                  <label className="form-label">Aggravating Factors</label>
                  <input
                    type="text"
                    className="form-input"
                    value={aggravatingFactors}
                    onChange={e => setAggravatingFactors(e.target.value)}
                    disabled={isChartLocked}
                  />
                </div>
              </div>

              {/* Past History & Current Medications */}
              <div className="form-group">
                <label className="form-label">Past Medical & Surgical History</label>
                <input
                  type="text"
                  className="form-input"
                  value={pastMedical}
                  onChange={e => setPastMedical(e.target.value)}
                  disabled={isChartLocked}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Current Outside Medications</label>
                <input
                  type="text"
                  className="form-input"
                  value={currentMedications}
                  onChange={e => setCurrentMedications(e.target.value)}
                  disabled={isChartLocked}
                />
              </div>

              {/* Critical Allergies */}
              <div className="form-group">
                <label className="form-label" style={{ color: '#DC2626', fontWeight: 800 }}>
                  Drug & Food Allergies (High Alert)
                </label>
                <input
                  type="text"
                  className="form-input"
                  style={{ borderColor: '#FCA5A5', background: '#FFF1F2' }}
                  value={allergies}
                  onChange={e => setAllergies(e.target.value)}
                  disabled={isChartLocked}
                />
              </div>

              {/* Internal Nursing Notes */}
              <div className="form-group">
                <label className="form-label">Internal Nursing Observations / Triage Notes</label>
                <textarea
                  rows={2}
                  className="form-textarea"
                  placeholder="Record patient demeanor, tremors, emergency signs..."
                  value={nursingNotes}
                  onChange={e => setNursingNotes(e.target.value)}
                  disabled={isChartLocked}
                />
              </div>

              {/* Submit Button */}
              <div style={{ paddingTop: 10 }}>
                <button
                  type="button"
                  onClick={handleSaveVitals}
                  className="btn btn-primary btn-lg"
                  style={{
                    width: '100%', justifyContent: 'center', padding: '14px',
                    background: '#059669',
                    borderColor: '#059669',
                    fontSize: 14, fontWeight: 800, borderRadius: 10,
                    cursor: 'pointer'
                  }}
                >
                  <Save size={16} /> Save Vitals & Handshake to Doctor Cabin →
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function NursingVitalsPage() {
  return (
    <Suspense fallback={<div className="page-container" style={{ padding: 40, textAlign: 'center' }}>Loading Triage Suite...</div>}>
      <VitalsContent />
    </Suspense>
  );
}
