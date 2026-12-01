'use client';
import { useState, useEffect, useMemo, use } from 'react';
import Link from 'next/link';
import {
  Activity, ArrowLeft, Printer, Search, AlertCircle, X
} from 'lucide-react';
import { usePatientStore, useClinicalStore, useConsultationStore } from '@/store';
import { consultationApi } from '@/services/apiClient';

interface VisitHistoryRecord {
  id: string;
  caseId?: string;
  patientId: string;
  date: string;
  timestamp: number;
  doctorName: string;
  department: string;
  chiefComplaint: string;
  diagnosis: string;
  vitals: { bp: string; pulse: string; temp: string; weight: string; spo2: string };
  prescription: { medicine: string; dosage: string; duration: string; instructions: string }[];
  followUpDate?: string;
  visitNumber: number;
}

export default function DoctorPatientClinicalHistoryPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const patientId = resolvedParams.id;

  const { patients } = usePatientStore();
  const { records } = useClinicalStore();
  const { sessions } = useConsultationStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [backendVisits, setBackendVisits] = useState<any[]>([]);

  const patient = patients.find(p => p.id === patientId || p.mrdNumber === patientId);

  useEffect(() => {
    const pid = patient?.id || patientId;
    if (!pid) return;
    let active = true;
    consultationApi.getByPatientId(pid)
      .then((res: any) => {
        if (active && res?.success && Array.isArray(res.data)) {
          setBackendVisits(res.data);
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [patient?.id, patientId]);

  const visitHistory = useMemo<VisitHistoryRecord[]>(() => {
    const pid = patient?.id || patientId;
    const mrd = patient?.mrdNumber;
    const byKey = new Map<string, Omit<VisitHistoryRecord, 'visitNumber'>>();

    // 1. Completed visits from Backend / PostgreSQL
    (backendVisits || []).forEach((c: any) => {
      if (c.status !== 'COMPLETED' && c.status !== 'LOCKED') return;
      const dateRaw = c.completed_at || c.updated_at || c.created_at || new Date().toISOString();
      const dateStr = typeof dateRaw === 'string' && dateRaw.includes('T') ? dateRaw.split('T')[0] : String(dateRaw);
      const complaintsText = Array.isArray(c.chief_complaints)
        ? c.chief_complaints.map((x: any) => (typeof x === 'string' ? x : x.complaint || '')).filter(Boolean).join('; ')
        : (typeof c.chief_complaints === 'string' ? c.chief_complaints : '');
      const v = c.vitals || {};
      const bp = v.bp || (v.bp_systolic || v.bpSystolic ? `${v.bp_systolic || v.bpSystolic}/${v.bp_diastolic || v.bpDiastolic || '80'}` : '120/80');
      const rxList = Array.isArray(c.prescriptions)
        ? c.prescriptions.map((p: any) => ({
            medicine: p.drug_name || p.drugName || p.medicine || 'Medicine',
            dosage: p.dosage || '',
            duration: p.duration || (p.duration_days || p.durationDays ? `${p.duration_days || p.durationDays} Days` : ''),
            instructions: p.instructions || '',
          }))
        : [];
      const key = c.case_id || c.id;
      byKey.set(key, {
        id: c.id || key,
        caseId: c.case_id,
        patientId: c.patient_id || pid,
        date: dateStr,
        timestamp: new Date(dateRaw).getTime() || 0,
        doctorName: c.doctor_name || 'Dr. Arvind Shah',
        department: c.department || 'Dermatology',
        chiefComplaint: complaintsText || c.hpi || 'OPD Consultation',
        diagnosis: c.final_diagnosis || c.provisional_diagnosis || 'Clinical Consultation',
        vitals: {
          bp,
          pulse: String(v.pulse_rate ?? v.pulse ?? '76'),
          temp: String(v.temperature_f ?? v.temperature ?? v.temp ?? '98.6').replace(/°F/gi, '').trim(),
          weight: String(v.weight_kg ?? v.weight ?? '68').replace(/kg/gi, '').trim(),
          spo2: String(v.spo2_percent ?? v.spo2 ?? '99').replace(/%/g, '').trim(),
        },
        prescription: rxList,
        followUpDate: c.return_date || undefined,
      });
    });

    // 2. Finalized sessions from Zustand Consultation Store
    Object.values(sessions || {}).forEach((s: any) => {
      if (!s || !s.isFinalized) return;
      if (s.patientId !== pid && (!mrd || s.mrdNumber !== mrd)) return;
      if (byKey.has(s.caseId)) return;
      const dateStr = new Date().toISOString().split('T')[0];
      byKey.set(s.caseId, {
        id: `sess-${s.caseId}`,
        caseId: s.caseId,
        patientId: pid,
        date: dateStr,
        timestamp: Date.now(),
        doctorName: s.doctorName || 'Dr. Arvind Shah',
        department: 'OPD Consultation',
        chiefComplaint: s.complaints?.presentComplaint || 'Clinical Consultation',
        diagnosis: s.diagnosis?.finalDiagnosis || s.diagnosis?.provisional || 'OPD Evaluation',
        vitals: {
          bp: `${s.vitals?.bpSystolic || '120'}/${s.vitals?.bpDiastolic || '80'}`,
          pulse: String(s.vitals?.pulse || '76'),
          temp: String(s.vitals?.temperature || '98.6').replace(/°F/gi, '').trim(),
          weight: String(s.vitals?.weight || '68').replace(/kg/gi, '').trim(),
          spo2: String(s.vitals?.spo2 || '99').replace(/%/g, '').trim(),
        },
        prescription: (s.prescriptions || []).map((rx: any) => ({
          medicine: rx.drugName || 'Medicine',
          dosage: rx.dosage || '',
          duration: rx.durationDays ? `${rx.durationDays} Days` : '',
          instructions: rx.instructions || '',
        })),
        followUpDate: s.diagnosis?.followUpDate,
      });
    });

    // 3. Records from Clinical Store
    (records || [])
      .filter(r => r.patientId === pid || (mrd && r.patientId === mrd))
      .forEach((r: any) => {
        const key = r.caseId || r.id;
        if (byKey.has(key)) return;
        byKey.set(key, {
          id: r.id,
          caseId: r.caseId,
          patientId: r.patientId,
          date: r.date,
          timestamp: new Date(r.date).getTime() || 0,
          doctorName: r.doctorName || 'Dr. Arvind Shah',
          department: r.department || 'Dermatology',
          chiefComplaint: r.chiefComplaint || 'OPD Consultation',
          diagnosis: r.diagnosis || 'Clinical Consultation',
          vitals: {
            bp: r.vitals?.bp || '120/80',
            pulse: String(r.vitals?.pulse || '76'),
            temp: String(r.vitals?.temp || '98.6').replace(/°F/gi, '').trim(),
            weight: String(r.vitals?.weight || '68').replace(/kg/gi, '').trim(),
            spo2: String(r.vitals?.spo2 || '99').replace(/%/g, '').trim(),
          },
          prescription: r.prescription || [],
          followUpDate: r.followUpDate,
        });
      });

    // Chronologically number Visit #1, Visit #2, ... then display newest-first
    const chronological = Array.from(byKey.values()).sort((a, b) => a.timestamp - b.timestamp);
    return chronological
      .map((entry, idx) => ({ ...entry, visitNumber: idx + 1 }))
      .reverse();
  }, [backendVisits, records, sessions, patient, patientId]);

  const filteredVisits = useMemo(() => {
    if (!searchQuery.trim()) return visitHistory;
    const q = searchQuery.toLowerCase();
    return visitHistory.filter(rec =>
      rec.date.toLowerCase().includes(q) ||
      rec.department.toLowerCase().includes(q) ||
      rec.doctorName.toLowerCase().includes(q) ||
      rec.diagnosis.toLowerCase().includes(q) ||
      rec.chiefComplaint.toLowerCase().includes(q) ||
      rec.prescription?.some(p => p.medicine.toLowerCase().includes(q))
    );
  }, [visitHistory, searchQuery]);

  if (!patient) {
    return (
      <div className="page-container">
        <div className="card" style={{ textAlign: 'center', padding: '40px 20px' }}>
          <AlertCircle size={40} color="var(--danger)" style={{ margin: '0 auto 14px' }} />
          <h2>Patient Record Not Found</h2>
          <Link href="/doctor/patients/list" style={{ marginTop: 16, display: 'inline-block' }}>
            <button className="btn btn-primary">Return to Directory</button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      {/* Top Back Navigation */}
      <div style={{ marginBottom: 12 }}>
        <Link href="/doctor/patients/list" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#036d92', fontWeight: 600 }}>
          <ArrowLeft size={14} /> Back to Patient Directory
        </Link>
      </div>

      {/* Read-Only Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">
            Visit History — {patient.firstName} {patient.lastName}
          </h1>
          <p className="page-subtitle">
            <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#036d92' }}>{patient.mrdNumber}</span> • {patient.age} Yrs ({patient.gender === 'M' ? 'Male' : 'Female'}){patient.bloodGroup ? ` • ${patient.bloodGroup}` : ''} • <strong>{visitHistory.length} {visitHistory.length === 1 ? 'Visit' : 'Visits'} Completed</strong>
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ position: 'relative', width: 220 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: 9, color: '#94A3B8' }} />
            <input
              type="text"
              placeholder="Filter visits..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '6px 26px 6px 30px',
                fontSize: 12,
                borderRadius: 6,
                border: '1px solid #CBD5E1',
                outline: 'none',
                background: '#FFFFFF'
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                style={{ position: 'absolute', right: 8, top: 7, border: 'none', background: 'none', cursor: 'pointer', color: '#94A3B8' }}
              >
                <X size={12} />
              </button>
            )}
          </div>
          <button onClick={() => window.print()} className="btn btn-outline btn-sm">
            <Printer size={14} /> Print
          </button>
        </div>
      </div>

      {/* Read-Only Visit Timeline */}
      <div className="card">
        <div className="card-header">
          <span className="card-title">
            <Activity size={16} color="#036d92" />
            Completed Visits ({filteredVisits.length})
          </span>
        </div>

        <div className="card-body">
          {filteredVisits.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
              No completed visits recorded for this patient yet.
            </div>
          ) : (
            <div style={{ position: 'relative', paddingLeft: 24, borderLeft: '2px solid #E2E8F0' }}>
              {filteredVisits.map(rec => (
                <div key={rec.id} style={{ marginBottom: 20, position: 'relative' }}>
                  <div style={{
                    position: 'absolute', left: -31, top: 4,
                    width: 12, height: 12, borderRadius: '50%', background: '#036d92',
                    border: '3px solid white', boxShadow: '0 0 0 2px #036d92'
                  }} />

                  <div style={{ background: '#F8FAFC', padding: 16, borderRadius: 8, border: '1px solid #E2E8F0' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                      <div style={{ fontWeight: 800, fontSize: 14, color: '#0F172A' }}>
                        <span style={{ color: '#036d92' }}>Visit #{rec.visitNumber}</span> — {rec.department} ({rec.doctorName})
                      </div>
                      <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 12.5, color: '#036d92' }}>
                        {rec.date}{rec.caseId ? ` • ${rec.caseId}` : ''}
                      </span>
                    </div>

                    <div style={{ fontSize: 13, marginBottom: 8 }}>
                      <strong>Diagnosis:</strong> <span style={{ color: '#0369A1', fontWeight: 700 }}>{rec.diagnosis}</span>
                    </div>

                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 10 }}>
                      <strong>Chief Complaint:</strong> {rec.chiefComplaint}
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 12, background: '#FFFFFF', padding: '8px 12px', borderRadius: 6, border: '1px solid #E2E8F0', marginBottom: rec.prescription && rec.prescription.length > 0 ? 10 : 0 }}>
                      <span><strong>BP:</strong> {rec.vitals.bp} mmHg</span>
                      <span><strong>Pulse:</strong> {rec.vitals.pulse} bpm</span>
                      <span><strong>Temp:</strong> {rec.vitals.temp} °F</span>
                      <span><strong>Weight:</strong> {rec.vitals.weight} kg</span>
                      <span><strong>SpO2:</strong> {rec.vitals.spo2}%</span>
                    </div>

                    {rec.prescription && rec.prescription.length > 0 && (
                      <div style={{ fontSize: 12 }}>
                        <strong>Prescriptions:</strong>
                        <ul style={{ marginTop: 4, marginBottom: 0, paddingLeft: 18 }}>
                          {rec.prescription.map((rx, idx) => (
                            <li key={idx} style={{ marginBottom: 2 }}>
                              <strong>{rx.medicine}</strong> ({rx.dosage}{rx.duration ? `, ${rx.duration}` : ''}) — {rx.instructions}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {rec.followUpDate && (
                      <div style={{ marginTop: 8, fontSize: 11.5, color: '#64748B' }}>
                        Follow-up Date: <strong style={{ color: '#0F172A' }}>{rec.followUpDate}</strong>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
